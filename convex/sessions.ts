import { ConvexError, v } from "convex/values";
import { env, internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { sessionStatusValidator, waterAssessmentValidator } from "./schema";
import { requireOperator, requireUser } from "./lib/authHelpers";
import {
  COMMAND_TIMEOUT_MS,
  DEVICE_OFFLINE_THRESHOLD_MS,
  generateCommandId,
  generateShortCode,
} from "./lib/constants";
import { computeSessionSummary } from "./lib/summary";

export const startSession = mutation({
  args: {
    locationId: v.id("locations"),
    deviceId: v.id("devices"),
    clientCommandId: v.optional(v.string()),
  },
  handler: async (ctx, { locationId, deviceId, clientCommandId }) => {
    const auth = await requireOperator(ctx);
    const now = Date.now();

    // Idempotent check by clientCommandId (AT-04)
    if (clientCommandId) {
      const existingCmd = await ctx.db
        .query("deviceCommands")
        .withIndex("by_commandId", (q) => q.eq("commandId", clientCommandId))
        .unique();
      if (existingCmd && existingCmd.sessionId) {
        const existingSession = await ctx.db.get(existingCmd.sessionId);
        if (existingSession) {
          return {
            sessionId: existingSession._id,
            sessionCode: existingSession.sessionCode,
            commandId: existingCmd.commandId,
            deduplicated: true,
          };
        }
      }
    }

    const location = await ctx.db.get(locationId);
    if (!location) {
      throw new ConvexError({
        code: "LOCATION_NOT_FOUND",
        message: "Lokasi sampel tidak ditemukan.",
      });
    }
    if (location.archived) {
      throw new ConvexError({
        code: "LOCATION_ARCHIVED",
        message:
          "Lokasi sudah diarsipkan dan tidak dapat dipakai untuk sesi baru.",
      });
    }

    const device = await ctx.db.get(deviceId);
    if (!device) {
      throw new ConvexError({
        code: "DEVICE_NOT_FOUND",
        message: "Perangkat tidak ditemukan.",
      });
    }

    const isOnline =
      device.connectionStatus === "online" &&
      device.lastSeenAt !== undefined &&
      now - device.lastSeenAt <= DEVICE_OFFLINE_THRESHOLD_MS + 2_000;

    if (!isOnline) {
      throw new ConvexError({
        code: "DEVICE_OFFLINE",
        message:
          "Perangkat sedang offline. Pastikan perangkat terhubung sebelum memulai sesi.",
      });
    }

    if (device.needsSync) {
      throw new ConvexError({
        code: "DEVICE_NEEDS_SYNC",
        message:
          "Perangkat baru saja terputus. Jalankan sinkronisasi status sebelum memulai sesi baru.",
      });
    }

    if (device.actuatorState === "busy") {
      throw new ConvexError({
        code: "ACTUATOR_BUSY",
        message:
          "Tunggu siklus aktuator selesai sebelum memulai pengukuran baru.",
      });
    }

    // Atomic lock check (AT-03, AT-04, U-05)
    if (device.activeSessionId) {
      const existingSession = await ctx.db.get(device.activeSessionId);
      if (
        existingSession &&
        (existingSession.status === "pending" ||
          existingSession.status === "active" ||
          existingSession.status === "finishing" ||
          existingSession.status === "disconnected")
      ) {
        // Double-click tolerance: same operator, same location, still pending within timeout window
        if (
          existingSession.status === "pending" &&
          existingSession.operatorId === auth.user._id &&
          existingSession.locationId === locationId &&
          now - existingSession.startedAt < COMMAND_TIMEOUT_MS
        ) {
          const cmds = await ctx.db
            .query("deviceCommands")
            .withIndex("by_session", (q) =>
              q.eq("sessionId", existingSession._id),
            )
            .collect();
          const startCmd = cmds.find((c) => c.action === "START");
          return {
            sessionId: existingSession._id,
            sessionCode: existingSession.sessionCode,
            commandId: startCmd?.commandId ?? generateCommandId("START"),
            deduplicated: true,
          };
        }
        throw new ConvexError({
          code: "DEVICE_BUSY",
          message: `Perangkat ${device.deviceCode} sedang dipakai pada sesi ${existingSession.sessionCode} (${existingSession.locationSnapshot.name}).`,
        });
      }
    }

    const sessionCode = generateShortCode("S");
    const sessionId = await ctx.db.insert("samplingSessions", {
      sessionCode,
      deviceId: device._id,
      deviceCode: device.deviceCode,
      locationId: location._id,
      locationSnapshot: {
        name: location.name,
        latitude: location.latitude,
        longitude: location.longitude,
      },
      operatorId: auth.user._id,
      operatorName: auth.displayName,
      isSimulated: device.isSimulated,
      status: "pending",
      finishAckDelayed: false,
      startedAt: now,
      isStabilized: false,
    });

    // Reserve device atomically
    await ctx.db.patch(device._id, {
      activeSessionId: sessionId,
    });

    const commandId = clientCommandId?.trim() || generateCommandId("START");
    const commandDocId = await ctx.db.insert("deviceCommands", {
      commandId,
      deviceId: device._id,
      sessionId,
      action: "START",
      createdBy: auth.user._id,
      createdAt: now,
      expiresAt: now + COMMAND_TIMEOUT_MS,
      deliveryStatus: "queued",
    });

    await ctx.scheduler.runAfter(
      COMMAND_TIMEOUT_MS + 200,
      internal.commands.expireCommandIfUnacked,
      { commandDocId },
    );

    return {
      sessionId,
      sessionCode,
      commandId,
      deduplicated: false,
    };
  },
});

export const requestFinishSession = mutation({
  args: {
    sessionId: v.id("samplingSessions"),
    clientCommandId: v.optional(v.string()),
  },
  handler: async (ctx, { sessionId, clientCommandId }) => {
    const auth = await requireOperator(ctx);
    const now = Date.now();

    const session = await ctx.db.get(sessionId);
    if (!session) {
      throw new ConvexError({
        code: "SESSION_NOT_FOUND",
        message: "Sesi tidak ditemukan.",
      });
    }

    if (session.status === "completed") {
      return {
        sessionId: session._id,
        commandId: null,
        alreadyCompleted: true,
      };
    }

    if (session.status !== "active" && session.status !== "finishing") {
      throw new ConvexError({
        code: "INVALID_STATE",
        message: `Sesi dengan status "${session.status}" tidak dapat diakhiri dengan perintah normal.`,
      });
    }

    const device = await ctx.db.get(session.deviceId);
    if (!device) {
      throw new ConvexError({
        code: "DEVICE_NOT_FOUND",
        message: "Perangkat tidak ditemukan.",
      });
    }

    const isOnline =
      device.connectionStatus === "online" &&
      device.lastSeenAt !== undefined &&
      now - device.lastSeenAt <= DEVICE_OFFLINE_THRESHOLD_MS + 2_000;

    if (!isOnline) {
      throw new ConvexError({
        code: "DEVICE_OFFLINE",
        message:
          "Perangkat sedang offline. Tunggu koneksi pulih atau tutup sesi secara lokal bila perangkat tidak dapat dijangkau.",
      });
    }

    // Check for an existing non-expired FINISH command (idempotent double click)
    const sessionCommands = await ctx.db
      .query("deviceCommands")
      .withIndex("by_session", (q) => q.eq("sessionId", session._id))
      .collect();
    const activeFinishCmd = sessionCommands.find(
      (c) =>
        c.action === "FINISH" &&
        (c.deliveryStatus === "queued" || c.deliveryStatus === "sent") &&
        c.expiresAt > now,
    );

    if (activeFinishCmd) {
      return {
        sessionId: session._id,
        commandId: activeFinishCmd.commandId,
        alreadyCompleted: false,
        deduplicated: true,
      };
    }

    await ctx.db.patch(session._id, {
      status: "finishing",
      finishAckDelayed: false,
    });

    const commandId = clientCommandId?.trim() || generateCommandId("FINISH");
    const commandDocId = await ctx.db.insert("deviceCommands", {
      commandId,
      deviceId: device._id,
      sessionId: session._id,
      action: "FINISH",
      createdBy: auth.user._id,
      createdAt: now,
      expiresAt: now + COMMAND_TIMEOUT_MS,
      deliveryStatus: "queued",
    });

    await ctx.scheduler.runAfter(
      COMMAND_TIMEOUT_MS + 200,
      internal.commands.expireCommandIfUnacked,
      { commandDocId },
    );

    return {
      sessionId: session._id,
      commandId,
      alreadyCompleted: false,
      deduplicated: false,
    };
  },
});

export const forceCloseSession = mutation({
  args: {
    sessionId: v.id("samplingSessions"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { sessionId, reason }) => {
    await requireOperator(ctx);
    const session = await ctx.db.get(sessionId);
    if (!session) {
      throw new ConvexError({
        code: "SESSION_NOT_FOUND",
        message: "Sesi tidak ditemukan.",
      });
    }
    if (session.status === "completed" || session.status === "failed") {
      return { success: true };
    }

    const now = Date.now();
    const readings = await ctx.db
      .query("readings")
      .withIndex("by_session_measuredAt", (q) => q.eq("sessionId", session._id))
      .collect();
    const summary = computeSessionSummary(readings);

    const nextNotes = reason?.trim()
      ? [session.notes, `[Ditutup paksa: ${reason.trim()}]`]
          .filter(Boolean)
          .join("\n")
      : session.notes;

    await ctx.db.patch(session._id, {
      status: readings.length > 0 ? "completed" : "failed",
      endedAt: now,
      finishAckDelayed: false,
      failureReason:
        readings.length === 0
          ? reason?.trim() || "Sesi ditutup paksa tanpa pembacaan."
          : undefined,
      notes: nextNotes,
      summary,
    });

    const device = await ctx.db.get(session.deviceId);
    if (device && device.activeSessionId === session._id) {
      await ctx.db.patch(device._id, {
        activeSessionId: undefined,
        needsSync: true,
      });
    }

    return { success: true };
  },
});

export const updateSessionNotes = mutation({
  args: {
    sessionId: v.id("samplingSessions"),
    notes: v.string(),
    isStabilized: v.boolean(),
  },
  handler: async (ctx, { sessionId, notes, isStabilized }) => {
    await requireOperator(ctx);
    const session = await ctx.db.get(sessionId);
    if (!session) {
      throw new ConvexError({
        code: "SESSION_NOT_FOUND",
        message: "Sesi tidak ditemukan.",
      });
    }
    await ctx.db.patch(session._id, {
      notes: notes.trim() || undefined,
      isStabilized,
    });
    return { success: true };
  },
});

const MAX_SESSION_PHOTOS = 6;
const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024;

export const generatePhotoUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireOperator(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const attachSessionPhoto = mutation({
  args: {
    sessionId: v.id("samplingSessions"),
    storageId: v.id("_storage"),
    caption: v.optional(v.string()),
  },
  handler: async (ctx, { sessionId, storageId, caption }) => {
    const auth = await requireOperator(ctx);
    const session = await ctx.db.get(sessionId);
    if (!session) {
      await ctx.storage.delete(storageId);
      throw new ConvexError({
        code: "SESSION_NOT_FOUND",
        message: "Sesi tidak ditemukan.",
      });
    }

    const existingPhotos = session.photos ?? [];
    if (existingPhotos.length >= MAX_SESSION_PHOTOS) {
      await ctx.storage.delete(storageId);
      throw new ConvexError({
        code: "PHOTO_LIMIT_REACHED",
        message: `Maksimal ${MAX_SESSION_PHOTOS} foto bukti per sesi.`,
      });
    }

    const metadata = await ctx.db.system.get(storageId);
    if (!metadata) {
      throw new ConvexError({
        code: "PHOTO_NOT_FOUND",
        message: "File foto tidak ditemukan di penyimpanan.",
      });
    }

    const contentType = metadata.contentType ?? "";
    if (!contentType.startsWith("image/")) {
      await ctx.storage.delete(storageId);
      throw new ConvexError({
        code: "INVALID_FILE_TYPE",
        message: "Hanya file gambar (JPG, PNG, WebP) yang diperbolehkan.",
      });
    }

    if (metadata.size > MAX_PHOTO_SIZE_BYTES) {
      await ctx.storage.delete(storageId);
      throw new ConvexError({
        code: "FILE_TOO_LARGE",
        message: "Ukuran foto melebihi batas maksimal 10 MB.",
      });
    }

    const trimmedCaption = caption?.trim().slice(0, 160) || undefined;
    const photoEntry = {
      storageId,
      caption: trimmedCaption,
      contentType,
      sizeBytes: metadata.size,
      uploadedAt: Date.now(),
      uploadedBy: auth.user._id,
      uploadedByName: auth.displayName,
    };

    await ctx.db.patch(session._id, {
      photos: [...existingPhotos, photoEntry],
    });

    const url = await ctx.storage.getUrl(storageId);
    return { ...photoEntry, url };
  },
});

export const removeSessionPhoto = mutation({
  args: {
    sessionId: v.id("samplingSessions"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, { sessionId, storageId }) => {
    await requireOperator(ctx);
    const session = await ctx.db.get(sessionId);
    if (!session) {
      throw new ConvexError({
        code: "SESSION_NOT_FOUND",
        message: "Sesi tidak ditemukan.",
      });
    }

    const existingPhotos = session.photos ?? [];
    const targetExists = existingPhotos.some((p) => p.storageId === storageId);
    if (!targetExists) {
      throw new ConvexError({
        code: "PHOTO_NOT_FOUND",
        message: "Foto tidak ditemukan pada sesi ini.",
      });
    }

    await ctx.db.patch(session._id, {
      photos: existingPhotos.filter((p) => p.storageId !== storageId),
    });
    await ctx.storage.delete(storageId);
    return { success: true };
  },
});

export const getDashboardSummary = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    const now = Date.now();

    const [locations, devices, recentSessions] = await Promise.all([
      ctx.db
        .query("locations")
        .withIndex("by_archived", (q) => q.eq("archived", false))
        .collect(),
      ctx.db.query("devices").collect(),
      ctx.db
        .query("samplingSessions")
        .withIndex("by_startedAt")
        .order("desc")
        .take(25),
    ]);

    const enrichedDevices = devices.map((d) => {
      const isOnline =
        d.connectionStatus === "online" &&
        d.lastSeenAt !== undefined &&
        now - d.lastSeenAt <= DEVICE_OFFLINE_THRESHOLD_MS + 2_000;
      return { ...d, isOnline };
    });

    const activeSessions = recentSessions.filter(
      (s) =>
        s.status === "pending" ||
        s.status === "active" ||
        s.status === "finishing" ||
        s.status === "disconnected",
    );

    const lastUpdatedAt = devices.reduce<number | null>((acc, d) => {
      if (!d.lastSeenAt) return acc;
      return acc === null || d.lastSeenAt > acc ? d.lastSeenAt : acc;
    }, null);

    return {
      locationCount: locations.length,
      deviceTotal: enrichedDevices.length,
      deviceOnlineCount: enrichedDevices.filter((d) => d.isOnline).length,
      simulatedDeviceCount: enrichedDevices.filter((d) => d.isSimulated).length,
      activeSessions,
      recentSessions: recentSessions.slice(0, 10),
      lastUpdatedAt,
      devices: enrichedDevices,
    };
  },
});

export const getSessionDetail = query({
  args: { sessionId: v.id("samplingSessions") },
  handler: async (ctx, { sessionId }) => {
    await requireUser(ctx);
    const session = await ctx.db.get(sessionId);
    if (!session) return null;

    const [device, location, readings, commands] = await Promise.all([
      ctx.db.get(session.deviceId),
      ctx.db.get(session.locationId),
      ctx.db
        .query("readings")
        .withIndex("by_session_measuredAt", (q) =>
          q.eq("sessionId", session._id),
        )
        .order("asc")
        .collect(),
      ctx.db
        .query("deviceCommands")
        .withIndex("by_session", (q) => q.eq("sessionId", session._id))
        .collect(),
    ]);

    const sortedReadings = readings.sort((a, b) =>
      a.measuredAt !== b.measuredAt ? a.measuredAt - b.measuredAt : a.seq - b.seq,
    );

    const liveSummary =
      session.summary ?? computeSessionSummary(sortedReadings);

    const resolvedPhotos = await Promise.all(
      (session.photos ?? []).map(async (photo) => {
        const url = await ctx.storage.getUrl(photo.storageId);
        return url ? { ...photo, url } : null;
      }),
    );
    const sessionPhotos = resolvedPhotos.filter(
      (p): p is NonNullable<typeof p> => p !== null,
    );

    const now = Date.now();
    const deviceOnline = device
      ? device.connectionStatus === "online" &&
        device.lastSeenAt !== undefined &&
        now - device.lastSeenAt <= DEVICE_OFFLINE_THRESHOLD_MS + 2_000
      : false;

    return {
      session,
      device: device ? { ...device, isOnline: deviceOnline } : null,
      location,
      readings: sortedReadings,
      liveSummary,
      sessionPhotos,
      aiEnabled: Boolean(env.ARILO_API_KEY?.trim()),
      commands: commands.sort((a, b) => b.createdAt - a.createdAt),
    };
  },
});

export const reserveAiSummary = internalMutation({
  args: { sessionId: v.id("samplingSessions") },
  returns: v.union(v.number(), v.null()),
  handler: async (ctx, { sessionId }) => {
    await requireOperator(ctx);
    const session = await ctx.db.get(sessionId);
    if (session?.status !== "completed") {
      throw new ConvexError("Sesi ini belum selesai.");
    }
    if (session.aiSummary?.assessment) return null;

    const requestedAt = Date.now();
    if (session.aiSummary && requestedAt - session.aiSummary.requestedAt < 60_000) {
      throw new ConvexError("Permintaan sebelumnya masih baru. Coba lagi dalam satu menit.");
    }

    await ctx.db.patch(sessionId, { aiSummary: { ...session.aiSummary, requestedAt } });
    return requestedAt;
  },
});

export const storeAiSummary = internalMutation({
  args: {
    sessionId: v.id("samplingSessions"),
    requestedAt: v.number(),
    assessment: waterAssessmentValidator,
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, requestedAt, assessment }) => {
    const session = await ctx.db.get(sessionId);
    if (session?.status === "completed" && session.aiSummary?.requestedAt === requestedAt && !session.aiSummary.assessment) {
      await ctx.db.patch(sessionId, { aiSummary: { requestedAt, assessment } });
    }
    return null;
  },
});

export const listSessions = query({
  args: {
    locationId: v.optional(v.id("locations")),
    deviceId: v.optional(v.id("devices")),
    status: v.optional(sessionStatusValidator),
    dataSource: v.optional(
      v.union(v.literal("all"), v.literal("physical"), v.literal("simulated")),
    ),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const all = await ctx.db
      .query("samplingSessions")
      .withIndex("by_startedAt")
      .order("desc")
      .collect();

    const filtered = all.filter((s) => {
      if (args.locationId && s.locationId !== args.locationId) return false;
      if (args.deviceId && s.deviceId !== args.deviceId) return false;
      if (args.status && s.status !== args.status) return false;
      if (args.dataSource === "physical" && s.isSimulated) return false;
      if (args.dataSource === "simulated" && !s.isSimulated) return false;
      if (args.startDate !== undefined && s.startedAt < args.startDate)
        return false;
      if (args.endDate !== undefined && s.startedAt > args.endDate)
        return false;
      return true;
    });

    const sliced = filtered.slice(0, args.limit ?? 100);

    return await Promise.all(
      sliced.map(async (session) => {
        const rawPhotos = session.photos ?? [];
        if (rawPhotos.length === 0) {
          return { ...session, sessionPhotos: [] };
        }
        const resolved = await Promise.all(
          rawPhotos.map(async (photo) => {
            const url = await ctx.storage.getUrl(photo.storageId);
            return url ? { ...photo, url } : null;
          }),
        );
        return {
          ...session,
          sessionPhotos: resolved.filter(
            (p): p is NonNullable<typeof p> => p !== null,
          ),
        };
      }),
    );
  },
});

export const getComparisonData = query({
  args: {
    locationIds: v.array(v.id("locations")),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
    dataSource: v.optional(
      v.union(v.literal("all"), v.literal("physical"), v.literal("simulated")),
    ),
  },
  handler: async (ctx, { locationIds, startDate, endDate, dataSource }) => {
    await requireUser(ctx);
    const uniqueIds = Array.from(new Set(locationIds));

    const results = await Promise.all(
      uniqueIds.map(async (locationId) => {
        const location = await ctx.db.get(locationId);
        if (!location) return null;

        const sessions = await ctx.db
          .query("samplingSessions")
          .withIndex("by_location_startedAt", (q) =>
            q.eq("locationId", locationId),
          )
          .order("asc")
          .collect();

        const filtered = sessions.filter((s) => {
          if (s.status !== "completed") return false;
          if (dataSource === "physical" && s.isSimulated) return false;
          if (dataSource === "simulated" && !s.isSimulated) return false;
          if (startDate !== undefined && s.startedAt < startDate) return false;
          if (endDate !== undefined && s.startedAt > endDate) return false;
          return true;
        });

        return {
          locationId: location._id,
          locationName: location.name,
          archived: location.archived,
          sessionCount: filtered.length,
          sessions: filtered.map((s) => ({
            _id: s._id,
            sessionCode: s.sessionCode,
            startedAt: s.startedAt,
            endedAt: s.endedAt ?? null,
            deviceCode: s.deviceCode,
            isSimulated: s.isSimulated,
            summary: s.summary ?? null,
          })),
        };
      }),
    );

    return results.filter((r): r is NonNullable<typeof r> => r !== null);
  },
});
