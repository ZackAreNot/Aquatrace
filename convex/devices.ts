import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { sensorHealthValidator } from "./schema";
import { requireOperator, requireUser } from "./lib/authHelpers";
import {
  COMMAND_TIMEOUT_MS,
  DEVICE_OFFLINE_THRESHOLD_MS,
  generateCommandId,
} from "./lib/constants";
import { computeSessionSummary } from "./lib/summary";

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    const devices = await ctx.db.query("devices").order("asc").collect();
    const now = Date.now();

    return await Promise.all(
      devices.map(async (device) => {
        const isOnline =
          device.connectionStatus === "online" &&
          device.lastSeenAt !== undefined &&
          now - device.lastSeenAt <= DEVICE_OFFLINE_THRESHOLD_MS + 2_000;

        const activeSession = device.activeSessionId
          ? await ctx.db.get(device.activeSessionId)
          : null;

        const pendingCommands = await ctx.db
          .query("deviceCommands")
          .withIndex("by_device_deliveryStatus", (q) =>
            q.eq("deviceId", device._id).eq("deliveryStatus", "queued"),
          )
          .collect();

        const sentCommands = await ctx.db
          .query("deviceCommands")
          .withIndex("by_device_deliveryStatus", (q) =>
            q.eq("deviceId", device._id).eq("deliveryStatus", "sent"),
          )
          .collect();

        return {
          ...device,
          isOnline,
          activeSession: activeSession
            ? {
                _id: activeSession._id,
                sessionCode: activeSession.sessionCode,
                status: activeSession.status,
                locationName: activeSession.locationSnapshot.name,
                operatorName: activeSession.operatorName,
                startedAt: activeSession.startedAt,
                finishAckDelayed: activeSession.finishAckDelayed,
              }
            : null,
          pendingCommandCount: pendingCommands.length + sentCommands.length,
        };
      }),
    );
  },
});

export const get = query({
  args: { deviceId: v.id("devices") },
  handler: async (ctx, { deviceId }) => {
    await requireUser(ctx);
    const device = await ctx.db.get(deviceId);
    if (!device) return null;
    const now = Date.now();
    const isOnline =
      device.connectionStatus === "online" &&
      device.lastSeenAt !== undefined &&
      now - device.lastSeenAt <= DEVICE_OFFLINE_THRESHOLD_MS + 2_000;

    const activeSession = device.activeSessionId
      ? await ctx.db.get(device.activeSessionId)
      : null;

    const latestSession =
      activeSession ??
      (await ctx.db
        .query("samplingSessions")
        .withIndex("by_device_status", (q) =>
          q.eq("deviceId", device._id).eq("status", "completed"),
        )
        .order("desc")
        .first());

    const recentReadingsDesc = latestSession
      ? await ctx.db
          .query("readings")
          .withIndex("by_session_measuredAt", (q) =>
            q.eq("sessionId", latestSession._id),
          )
          .order("desc")
          .take(24)
      : [];

    const recentReadings = [...recentReadingsDesc].sort((a, b) =>
      a.measuredAt !== b.measuredAt ? a.measuredAt - b.measuredAt : a.seq - b.seq,
    );

    const latestReading =
      recentReadings.length > 0
        ? recentReadings[recentReadings.length - 1]
        : null;

    const latestSummary =
      latestSession?.summary ??
      (recentReadings.length > 0
        ? computeSessionSummary(
            recentReadings,
            latestSession?.monitoringRangeSnapshot,
          )
        : null);

    const monitoringRanges = latestSession?.monitoringRangeSnapshot ?? null;

    const recentCommands = await ctx.db
      .query("deviceCommands")
      .withIndex("by_device_createdAt", (q) => q.eq("deviceId", device._id))
      .order("desc")
      .take(12);

    const pendingCommandCount = recentCommands.filter(
      (c) => c.deliveryStatus === "queued" || c.deliveryStatus === "sent",
    ).length;

    return {
      ...device,
      isOnline,
      activeSession,
      latestSession,
      recentReadings,
      latestReading,
      latestSummary,
      monitoringRanges,
      recentCommands,
      pendingCommandCount,
    };
  },
});

export const register = mutation({
  args: {
    deviceCode: v.string(),
    label: v.string(),
    isSimulated: v.boolean(),
    firmwareVersion: v.optional(v.string()),
    actuatorType: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireOperator(ctx);
    const deviceCode = args.deviceCode.trim().toUpperCase();
    const label = args.label.trim();

    if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(deviceCode)) {
      throw new ConvexError({
        code: "INVALID_DEVICE_CODE",
        message:
          "ID perangkat harus 3–32 karakter (huruf kapital, angka, tanda hubung, atau garis bawah).",
      });
    }
    if (label.length < 2 || label.length > 80) {
      throw new ConvexError({
        code: "INVALID_LABEL",
        message: "Label perangkat harus antara 2 sampai 80 karakter.",
      });
    }

    const existing = await ctx.db
      .query("devices")
      .withIndex("by_deviceCode", (q) => q.eq("deviceCode", deviceCode))
      .unique();
    if (existing) {
      throw new ConvexError({
        code: "DUPLICATE_DEVICE",
        message: `Perangkat dengan ID ${deviceCode} sudah terdaftar.`,
      });
    }

    const now = Date.now();
    const deviceId = await ctx.db.insert("devices", {
      deviceCode,
      label,
      isSimulated: args.isSimulated,
      firmwareVersion:
        args.firmwareVersion?.trim() ||
        (args.isSimulated ? "sim-v1.0.0" : undefined),
      connectionStatus: args.isSimulated ? "online" : "offline",
      lastSeenAt: args.isSimulated ? now : undefined,
      needsSync: false,
      sensorStatus: {
        ph: args.isSimulated ? "ok" : "unknown",
        tds: args.isSimulated ? "ok" : "unknown",
        temperature: args.isSimulated ? "ok" : "unknown",
      },
      calibrations: {},
      actuatorType: args.actuatorType?.trim() || "drain_servo",
      actuatorState: "idle",
      createdAt: now,
    });

    if (args.isSimulated) {
      await ctx.scheduler.runAfter(
        DEVICE_OFFLINE_THRESHOLD_MS + 500,
        internal.devices.checkStaleConnection,
        { deviceId, expectedLastSeenAt: now },
      );
    }

    return { deviceId };
  },
});

export const updateCalibration = mutation({
  args: {
    deviceId: v.id("devices"),
    sensor: v.union(
      v.literal("ph"),
      v.literal("tds"),
      v.literal("temperature"),
    ),
    calibratedAt: v.number(),
    reference: v.string(),
    deviationNote: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const auth = await requireOperator(ctx);
    const device = await ctx.db.get(args.deviceId);
    if (!device) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Perangkat tidak ditemukan.",
      });
    }

    const reference = args.reference.trim();
    const deviationNote = args.deviationNote.trim();
    if (!reference || !deviationNote) {
      throw new ConvexError({
        code: "INVALID_INPUT",
        message: "Acuan kalibrasi dan selisih hasil wajib diisi.",
      });
    }

    const updatedCalibrations = {
      ...device.calibrations,
      [args.sensor]: {
        calibratedAt: args.calibratedAt,
        reference,
        deviationNote,
        notes: args.notes?.trim() || undefined,
        calibratedByName: auth.displayName,
      },
    };

    await ctx.db.patch(args.deviceId, { calibrations: updatedCalibrations });
    return { success: true };
  },
});

export const updateDeviceInfo = mutation({
  args: {
    deviceId: v.id("devices"),
    label: v.string(),
    firmwareVersion: v.optional(v.string()),
    actuatorType: v.string(),
  },
  handler: async (ctx, args) => {
    await requireOperator(ctx);
    const device = await ctx.db.get(args.deviceId);
    if (!device) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Perangkat tidak ditemukan.",
      });
    }
    const label = args.label.trim();
    if (label.length < 2 || label.length > 80) {
      throw new ConvexError({
        code: "INVALID_INPUT",
        message: "Label perangkat harus antara 2 sampai 80 karakter.",
      });
    }
    await ctx.db.patch(args.deviceId, {
      label,
      firmwareVersion: args.firmwareVersion?.trim() || undefined,
      actuatorType: args.actuatorType.trim() || "drain_servo",
    });
    return { success: true };
  },
});

export const requestSync = mutation({
  args: {
    deviceId: v.id("devices"),
  },
  handler: async (ctx, { deviceId }) => {
    const auth = await requireOperator(ctx);
    const device = await ctx.db.get(deviceId);
    if (!device) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Perangkat tidak ditemukan.",
      });
    }
    const now = Date.now();
    const commandId = generateCommandId("SYNC");
    const cmdDocId = await ctx.db.insert("deviceCommands", {
      commandId,
      deviceId: device._id,
      sessionId: device.activeSessionId,
      action: "SYNC",
      createdBy: auth.user._id,
      createdAt: now,
      expiresAt: now + COMMAND_TIMEOUT_MS,
      deliveryStatus: "queued",
    });

    await ctx.scheduler.runAfter(
      COMMAND_TIMEOUT_MS + 200,
      internal.commands.expireCommandIfUnacked,
      { commandDocId: cmdDocId },
    );

    return { commandId, commandDocId: cmdDocId };
  },
});

export const processDeviceStatusInternal = internalMutation({
  args: {
    deviceCode: v.string(),
    connectionStatus: v.optional(v.union(v.literal("online"), v.literal("offline"))),
    activeSessionCode: v.optional(v.union(v.string(), v.null())),
    firmwareVersion: v.optional(v.string()),
    sensorStatus: v.optional(
      v.object({
        ph: sensorHealthValidator,
        tds: sensorHealthValidator,
        temperature: sensorHealthValidator,
      }),
    ),
    reconcile: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const device = await ctx.db
      .query("devices")
      .withIndex("by_deviceCode", (q) =>
        q.eq("deviceCode", args.deviceCode.trim().toUpperCase()),
      )
      .unique();

    if (!device) {
      throw new ConvexError({
        code: "DEVICE_NOT_FOUND",
        message: `Perangkat ${args.deviceCode} belum terdaftar di sistem.`,
      });
    }

    const now = Date.now();
    const nextStatus = args.connectionStatus ?? "online";

    if (nextStatus === "offline") {
      await ctx.db.patch(device._id, {
        connectionStatus: "offline",
      });
      if (device.activeSessionId) {
        const activeSession = await ctx.db.get(device.activeSessionId);
        if (activeSession && activeSession.status === "active") {
          await ctx.db.patch(activeSession._id, {
            status: "disconnected",
          });
          await ctx.db.patch(device._id, { needsSync: true });
        }
      }
      return { deviceId: device._id, connectionStatus: "offline" as const };
    }

    const patch: Record<string, unknown> = {
      connectionStatus: "online",
      lastSeenAt: now,
    };
    if (args.firmwareVersion !== undefined) {
      patch.firmwareVersion = args.firmwareVersion;
    }
    if (args.sensorStatus !== undefined) {
      patch.sensorStatus = args.sensorStatus;
    }

    // Reconcile if device was previously marked needsSync or activeSession was disconnected
    if (args.reconcile && device.activeSessionId) {
      const session = await ctx.db.get(device.activeSessionId);
      if (session) {
        if (
          args.activeSessionCode &&
          args.activeSessionCode === session.sessionCode
        ) {
          // Device confirms it is still running this exact session
          if (session.status === "disconnected") {
            await ctx.db.patch(session._id, { status: "active" });
          }
          patch.needsSync = false;
        } else if (args.activeSessionCode === null) {
          // Device reports no active session (e.g. local stop or reset)
          if (
            session.status === "active" ||
            session.status === "disconnected" ||
            session.status === "finishing"
          ) {
            const readings = await ctx.db
              .query("readings")
              .withIndex("by_session_measuredAt", (q) =>
                q.eq("sessionId", session._id),
              )
              .collect();
            const summary = computeSessionSummary(
              readings,
              session.monitoringRangeSnapshot,
            );
            await ctx.db.patch(session._id, {
              status: "completed",
              endedAt: now,
              finishAckDelayed: false,
              summary,
            });
          } else if (session.status === "pending") {
            await ctx.db.patch(session._id, {
              status: "failed",
              endedAt: now,
              failureReason:
                "Perangkat tidak memiliki sesi aktif saat rekonsiliasi.",
            });
          }
          patch.activeSessionId = undefined;
          patch.needsSync = false;
        }
      } else {
        patch.activeSessionId = undefined;
        patch.needsSync = false;
      }
    } else if (args.reconcile && !device.activeSessionId) {
      patch.needsSync = false;
    }

    await ctx.db.patch(device._id, patch);

    await ctx.scheduler.runAfter(
      DEVICE_OFFLINE_THRESHOLD_MS + 500,
      internal.devices.checkStaleConnection,
      { deviceId: device._id, expectedLastSeenAt: now },
    );

    return {
      deviceId: device._id,
      connectionStatus: "online" as const,
      lastSeenAt: now,
    };
  },
});

export const checkStaleConnection = internalMutation({
  args: {
    deviceId: v.id("devices"),
    expectedLastSeenAt: v.number(),
  },
  handler: async (ctx, { deviceId, expectedLastSeenAt }) => {
    const device = await ctx.db.get(deviceId);
    if (!device) return;
    // Another heartbeat or telemetry arrived after this check was scheduled
    if (device.lastSeenAt !== expectedLastSeenAt) return;
    if (device.connectionStatus === "offline") return;

    const patch: {
      connectionStatus: "offline";
      needsSync?: boolean;
    } = {
      connectionStatus: "offline",
    };

    if (device.activeSessionId) {
      const session = await ctx.db.get(device.activeSessionId);
      if (session && session.status === "active") {
        await ctx.db.patch(session._id, {
          status: "disconnected",
        });
        patch.needsSync = true;
      }
    }

    await ctx.db.patch(device._id, patch);
  },
});
