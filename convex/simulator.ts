import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { readingQualityValidator, sensorHealthValidator } from "./schema";
import { requireOperator } from "./lib/authHelpers";
import { computeSessionSummary } from "./lib/summary";
import { DEVICE_OFFLINE_THRESHOLD_MS } from "./lib/constants";

export const getSimulatorState = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireOperator(ctx);
    void auth;
    const devices = await ctx.db
      .query("devices")
      .withIndex("by_isSimulated", (q) => q.eq("isSimulated", true))
      .collect();

    const now = Date.now();
    return await Promise.all(
      devices.map(async (device) => {
        const activeSession = device.activeSessionId
          ? await ctx.db.get(device.activeSessionId)
          : null;

        const commands = await ctx.db
          .query("deviceCommands")
          .withIndex("by_device_createdAt", (q) => q.eq("deviceId", device._id))
          .order("desc")
          .take(10);

        const pendingCommands = commands.filter(
          (c) =>
            (c.deliveryStatus === "queued" || c.deliveryStatus === "sent") &&
            c.expiresAt > now,
        );

        let lastSeq = 0;
        if (activeSession) {
          const readings = await ctx.db
            .query("readings")
            .withIndex("by_session_seq", (q) =>
              q.eq("sessionId", activeSession._id),
            )
            .order("desc")
            .take(1);
          lastSeq = readings[0]?.seq ?? 0;
        }

        const isOnline =
          device.connectionStatus === "online" &&
          device.lastSeenAt !== undefined &&
          now - device.lastSeenAt <= DEVICE_OFFLINE_THRESHOLD_MS + 2_000;

        return {
          device: { ...device, isOnline },
          activeSession,
          pendingCommands,
          recentCommands: commands,
          lastSeq,
        };
      }),
    );
  },
});

export const ensureDemoSeed = mutation({
  args: {},
  handler: async (ctx) => {
    const auth = await requireOperator(ctx);
    const now = Date.now();

    const existingLocations = await ctx.db.query("locations").collect();
    let createdLocations = 0;

    if (existingLocations.length === 0) {
      const defaults = [
        {
          name: "Danau Kampus",
          latitude: -7.282356,
          longitude: 112.794925,
          description: "Titik pemantauan utama permukaan air danau area kampus.",
          monitoringRanges: {
            phMin: 6.5,
            phMax: 8.5,
            tdsMin: 50,
            tdsMax: 500,
            tempMin: 22,
            tempMax: 32,
          },
        },
        {
          name: "Kolam Riset Biologi",
          latitude: -7.28412,
          longitude: 112.79641,
          description: "Kolam budidaya dan pengamatan kualitas air tawar.",
          monitoringRanges: {
            phMin: 6.8,
            phMax: 8.2,
            tdsMin: 100,
            tdsMax: 450,
            tempMin: 24,
            tempMax: 30,
          },
        },
        {
          name: "Saluran Drainase Timur",
          latitude: -7.28089,
          longitude: 112.79812,
          description: "Saluran aliran buangan air hujan sisi timur gedung lab.",
          monitoringRanges: {
            phMin: 6.0,
            phMax: 9.0,
            tdsMin: 0,
            tdsMax: 750,
            tempMin: 20,
            tempMax: 35,
          },
        },
      ];

      for (const loc of defaults) {
        await ctx.db.insert("locations", {
          ...loc,
          archived: false,
          createdBy: auth.user._id,
          createdAt: now,
          updatedAt: now,
        });
        createdLocations += 1;
      }
    }

    const existingSim = await ctx.db
      .query("devices")
      .withIndex("by_deviceCode", (q) => q.eq("deviceCode", "AQ-SIM-01"))
      .unique();

    let createdDevice = false;
    if (!existingSim) {
      const deviceId = await ctx.db.insert("devices", {
        deviceCode: "AQ-SIM-01",
        label: "ESP32 Virtual Simulator #1",
        isSimulated: true,
        firmwareVersion: "sim-v1.0.0",
        connectionStatus: "online",
        lastSeenAt: now,
        needsSync: false,
        sensorStatus: { ph: "ok", tds: "ok", temperature: "ok" },
        calibrations: {
          ph: {
            calibratedAt: now - 86_400_000,
            reference: "Buffer pH 4.01 & 6.86",
            deviationNote: "±0.05 pH",
            notes: "Kalibrasi awal data simulasi.",
            calibratedByName: auth.displayName,
          },
          tds: {
            calibratedAt: now - 86_400_000,
            reference: "Larutan standar 342 ppm",
            deviationNote: "±8 ppm",
            notes: "Kompensasi suhu DS18B20 aktif.",
            calibratedByName: auth.displayName,
          },
          temperature: {
            calibratedAt: now - 86_400_000,
            reference: "Termometer lab digital",
            deviationNote: "±0.2 °C",
            calibratedByName: auth.displayName,
          },
        },
        actuatorType: "drain_servo",
        actuatorState: "idle",
        createdAt: now,
      });

      await ctx.scheduler.runAfter(
        DEVICE_OFFLINE_THRESHOLD_MS + 500,
        internal.devices.checkStaleConnection,
        { deviceId, expectedLastSeenAt: now },
      );
      createdDevice = true;
    }

    return { createdLocations, createdDevice };
  },
});

export const sendHeartbeat = mutation({
  args: {
    deviceId: v.id("devices"),
    sensorStatus: v.optional(
      v.object({
        ph: sensorHealthValidator,
        tds: sensorHealthValidator,
        temperature: sensorHealthValidator,
      }),
    ),
    reconcile: v.optional(v.boolean()),
    keepActiveSession: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    deviceId: string;
    connectionStatus: "online" | "offline";
    lastSeenAt?: number;
  }> => {
    await requireOperator(ctx);
    const device = await ctx.db.get(args.deviceId);
    if (!device || !device.isSimulated) {
      throw new ConvexError({
        code: "NOT_SIMULATED_DEVICE",
        message: "Simulator hanya dapat mengendalikan perangkat simulasi.",
      });
    }

    let activeSessionCode: string | null = null;
    if (args.reconcile && device.activeSessionId) {
      const s = await ctx.db.get(device.activeSessionId);
      activeSessionCode =
        args.keepActiveSession !== false && s ? s.sessionCode : null;
    }

    const res: {
      deviceId: string;
      connectionStatus: "online" | "offline";
      lastSeenAt?: number;
    } = await ctx.runMutation(internal.devices.processDeviceStatusInternal, {
      deviceCode: device.deviceCode,
      connectionStatus: "online",
      activeSessionCode,
      sensorStatus: args.sensorStatus,
      reconcile: args.reconcile,
    });
    return res;
  },
});

export const ackCommand = mutation({
  args: {
    deviceId: v.id("devices"),
    commandId: v.string(),
    result: v.union(
      v.literal("accepted"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    reason: v.optional(v.string()),
    keepActiveSessionOnSync: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    ignored: boolean;
    reason?: string;
    deliveryStatus?: "accepted" | "completed" | "failed";
  }> => {
    await requireOperator(ctx);
    const device = await ctx.db.get(args.deviceId);
    if (!device || !device.isSimulated) {
      throw new ConvexError({
        code: "NOT_SIMULATED_DEVICE",
        message: "Simulator hanya dapat mengendalikan perangkat simulasi.",
      });
    }

    let activeSessionCode: string | null | undefined = undefined;
    if (device.activeSessionId && args.keepActiveSessionOnSync !== undefined) {
      const s = await ctx.db.get(device.activeSessionId);
      activeSessionCode =
        args.keepActiveSessionOnSync && s ? s.sessionCode : null;
    }

    const res: {
      ignored: boolean;
      reason?: string;
      deliveryStatus?: "accepted" | "completed" | "failed";
    } = await ctx.runMutation(internal.commands.processCommandAckInternal, {
      deviceCode: device.deviceCode,
      commandId: args.commandId,
      result: args.result,
      reason: args.reason,
      activeSessionCode,
    });
    return res;
  },
});

export const sendTelemetry = mutation({
  args: {
    deviceId: v.id("devices"),
    sessionCode: v.string(),
    seq: v.number(),
    measuredAt: v.optional(v.number()),
    ph: v.union(v.number(), v.null()),
    tdsPpm: v.union(v.number(), v.null()),
    temperatureC: v.union(v.number(), v.null()),
    quality: v.optional(
      v.object({
        ph: readingQualityValidator,
        tds: readingQualityValidator,
        temperature: readingQualityValidator,
      }),
    ),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    status: "inserted" | "duplicate" | "rejected";
    readingId?: string;
    seq?: number;
    reason?: string;
  }> => {
    await requireOperator(ctx);
    const device = await ctx.db.get(args.deviceId);
    if (!device || !device.isSimulated) {
      throw new ConvexError({
        code: "NOT_SIMULATED_DEVICE",
        message: "Simulator hanya dapat mengirim data untuk perangkat simulasi.",
      });
    }

    const res: {
      status: "inserted" | "duplicate" | "rejected";
      readingId?: string;
      seq?: number;
      reason?: string;
    } = await ctx.runMutation(internal.readings.ingestReadingInternal, {
      deviceCode: device.deviceCode,
      sessionCode: args.sessionCode,
      seq: args.seq,
      measuredAt: args.measuredAt,
      ph: args.ph,
      tdsPpm: args.tdsPpm,
      temperatureC: args.temperatureC,
      quality: args.quality,
      isSimulated: true,
    });
    return res;
  },
});

export const sendDuplicateBatch = mutation({
  args: {
    deviceId: v.id("devices"),
    sessionCode: v.string(),
    seq: v.number(),
    count: v.optional(v.number()),
  },
  handler: async (ctx, { deviceId, sessionCode, seq, count = 10 }) => {
    await requireOperator(ctx);
    const device = await ctx.db.get(deviceId);
    if (!device || !device.isSimulated) {
      throw new ConvexError({
        code: "NOT_SIMULATED_DEVICE",
        message: "Simulator hanya dapat mengendalikan perangkat simulasi.",
      });
    }

    let inserted = 0;
    let duplicates = 0;
    let rejected = 0;
    const measuredAt = Date.now();

    for (let i = 0; i < Math.min(Math.max(count, 1), 20); i++) {
      const res = await ctx.runMutation(
        internal.readings.ingestReadingInternal,
        {
          deviceCode: device.deviceCode,
          sessionCode,
          seq,
          measuredAt,
          ph: 7.12,
          tdsPpm: 285,
          temperatureC: 27.6,
          quality: { ph: "valid", tds: "valid", temperature: "valid" },
          isSimulated: true,
        },
      );
      if (res.status === "inserted") inserted += 1;
      else if (res.status === "duplicate") duplicates += 1;
      else rejected += 1;
    }

    return { attempted: count, inserted, duplicates, rejected, seq };
  },
});

export const simulateDisconnect = mutation({
  args: { deviceId: v.id("devices") },
  handler: async (
    ctx,
    { deviceId },
  ): Promise<{
    deviceId: string;
    connectionStatus: "online" | "offline";
    lastSeenAt?: number;
  }> => {
    await requireOperator(ctx);
    const device = await ctx.db.get(deviceId);
    if (!device || !device.isSimulated) {
      throw new ConvexError({
        code: "NOT_SIMULATED_DEVICE",
        message: "Simulator hanya dapat mengendalikan perangkat simulasi.",
      });
    }

    const res: {
      deviceId: string;
      connectionStatus: "online" | "offline";
      lastSeenAt?: number;
    } = await ctx.runMutation(internal.devices.processDeviceStatusInternal, {
      deviceCode: device.deviceCode,
      connectionStatus: "offline",
    });
    return res;
  },
});

export const simulateLocalStopButton = mutation({
  args: { deviceId: v.id("devices") },
  handler: async (ctx, { deviceId }) => {
    await requireOperator(ctx);
    const device = await ctx.db.get(deviceId);
    if (!device || !device.isSimulated) {
      throw new ConvexError({
        code: "NOT_SIMULATED_DEVICE",
        message: "Simulator hanya dapat mengendalikan perangkat simulasi.",
      });
    }

    if (!device.activeSessionId) {
      return { stopped: false, reason: "NO_ACTIVE_SESSION" };
    }

    const session = await ctx.db.get(device.activeSessionId);
    if (!session) {
      await ctx.db.patch(device._id, { activeSessionId: undefined });
      return { stopped: false, reason: "SESSION_MISSING" };
    }

    const now = Date.now();
    const readings = await ctx.db
      .query("readings")
      .withIndex("by_session_measuredAt", (q) => q.eq("sessionId", session._id))
      .collect();
    const summary = computeSessionSummary(
      readings,
      session.monitoringRangeSnapshot,
    );

    const stopNote = "[Dihentikan melalui tombol fisik STOP perangkat]";
    await ctx.db.patch(session._id, {
      status: "completed",
      endedAt: now,
      finishAckDelayed: false,
      notes: session.notes ? `${session.notes}\n${stopNote}` : stopNote,
      summary,
    });

    await ctx.db.patch(device._id, {
      activeSessionId: undefined,
      needsSync: false,
      lastSeenAt: now,
      connectionStatus: "online",
    });

    return { stopped: true, sessionCode: session.sessionCode };
  },
});
