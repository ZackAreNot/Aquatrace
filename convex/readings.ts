import { ConvexError, v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { readingQualityValidator } from "./schema";
import { requireUser } from "./lib/authHelpers";
import { DEVICE_OFFLINE_THRESHOLD_MS } from "./lib/constants";
import { evaluateReadingParameter } from "./lib/summary";

export const ingestReadingInternal = internalMutation({
  args: {
    deviceCode: v.string(),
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
    isSimulated: v.optional(v.boolean()),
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
        message: `Perangkat ${args.deviceCode} tidak terdaftar.`,
      });
    }

    const session = await ctx.db
      .query("samplingSessions")
      .withIndex("by_sessionCode", (q) =>
        q.eq("sessionCode", args.sessionCode.trim()),
      )
      .unique();

    if (!session) {
      return {
        status: "rejected" as const,
        reason: "SESSION_NOT_FOUND",
      };
    }

    // Strict session & device binding check (PRD §5, U-03)
    if (
      session.deviceId !== device._id ||
      device.activeSessionId !== session._id
    ) {
      return {
        status: "rejected" as const,
        reason: "SESSION_DEVICE_MISMATCH",
      };
    }

    if (session.status !== "active" && session.status !== "finishing") {
      return {
        status: "rejected" as const,
        reason: `SESSION_NOT_ACTIVE_${session.status.toUpperCase()}`,
      };
    }

    if (!Number.isInteger(args.seq) || args.seq < 0) {
      throw new ConvexError({
        code: "INVALID_SEQ",
        message: "Nomor urut (seq) harus berupa bilangan bulat non-negatif.",
      });
    }

    const now = Date.now();

    // Update device heartbeat/lastSeenAt even if packet turns out to be a duplicate
    await ctx.db.patch(device._id, {
      connectionStatus: "online",
      lastSeenAt: now,
    });
    await ctx.scheduler.runAfter(
      DEVICE_OFFLINE_THRESHOLD_MS + 500,
      internal.devices.checkStaleConnection,
      { deviceId: device._id, expectedLastSeenAt: now },
    );

    // Atomic deduplication on (sessionId, seq) within the same transaction (AT-05, U-03)
    const duplicate = await ctx.db
      .query("readings")
      .withIndex("by_session_seq", (q) =>
        q.eq("sessionId", session._id).eq("seq", args.seq),
      )
      .unique();

    if (duplicate) {
      return {
        status: "duplicate" as const,
        readingId: duplicate._id,
        seq: duplicate.seq,
      };
    }

    const phEval = evaluateReadingParameter("ph", args.ph, args.quality?.ph);
    const tdsEval = evaluateReadingParameter(
      "tds",
      args.tdsPpm,
      args.quality?.tds,
    );
    const tempEval = evaluateReadingParameter(
      "temperature",
      args.temperatureC,
      args.quality?.temperature,
    );

    // Determine timestamp & timeSource (PRD §9: mark fallback if ESP32 RTC unsynced)
    const hasValidMeasuredAt =
      args.measuredAt !== undefined &&
      Number.isFinite(args.measuredAt) &&
      args.measuredAt > 946_684_800_000; // > year 2000
    const measuredAt = hasValidMeasuredAt ? args.measuredAt! : now;
    const timeSource = hasValidMeasuredAt ? "device_rtc" : "server_fallback";

    const readingId = await ctx.db.insert("readings", {
      sessionId: session._id,
      deviceId: device._id,
      seq: args.seq,
      measuredAt,
      receivedAt: now,
      timeSource,
      ph: phEval.quality === "valid" || phEval.quality === "out_of_sensor_range" ? phEval.value : null,
      tdsPpm: tdsEval.quality === "valid" || tdsEval.quality === "out_of_sensor_range" ? tdsEval.value : null,
      temperatureC:
        tempEval.quality === "valid" || tempEval.quality === "out_of_sensor_range"
          ? tempEval.value
          : null,
      quality: {
        ph: phEval.quality,
        tds: tdsEval.quality,
        temperature: tempEval.quality,
      },
      isSimulated: args.isSimulated ?? (device.isSimulated || session.isSimulated),
    });

    await ctx.db.patch(session._id, {
      lastReadingAt: now,
    });

    await ctx.db.patch(device._id, {
      sensorStatus: {
        ph: phEval.quality === "fault" ? "fault" : "ok",
        tds: tdsEval.quality === "fault" ? "fault" : "ok",
        temperature: tempEval.quality === "fault" ? "fault" : "ok",
      },
    });

    return {
      status: "inserted" as const,
      readingId,
      seq: args.seq,
    };
  },
});

export const listBySession = query({
  args: { sessionId: v.id("samplingSessions") },
  handler: async (ctx, { sessionId }) => {
    await requireUser(ctx);
    const rows = await ctx.db
      .query("readings")
      .withIndex("by_session_measuredAt", (q) => q.eq("sessionId", sessionId))
      .order("asc")
      .collect();
    return rows.sort((a, b) =>
      a.measuredAt !== b.measuredAt ? a.measuredAt - b.measuredAt : a.seq - b.seq,
    );
  },
});
