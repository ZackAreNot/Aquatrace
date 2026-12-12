import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireOperator, requireUser } from "./lib/authHelpers";

function validateLocationInput(args: {
  name: string;
  latitude: number;
  longitude: number;
}) {
  const name = args.name.trim();
  if (name.length < 2 || name.length > 100) {
    throw new ConvexError({
      code: "INVALID_INPUT",
      message: "Nama lokasi harus diisi antara 2 sampai 100 karakter.",
    });
  }
  if (
    !Number.isFinite(args.latitude) ||
    args.latitude < -90 ||
    args.latitude > 90
  ) {
    throw new ConvexError({
      code: "INVALID_COORDINATES",
      message: "Lintang (latitude) harus berada di antara -90 dan 90.",
    });
  }
  if (
    !Number.isFinite(args.longitude) ||
    args.longitude < -180 ||
    args.longitude > 180
  ) {
    throw new ConvexError({
      code: "INVALID_COORDINATES",
      message: "Bujur (longitude) harus berada di antara -180 dan 180.",
    });
  }

  return name;
}

export const list = query({
  args: {
    includeArchived: v.optional(v.boolean()),
  },
  handler: async (ctx, { includeArchived = false }) => {
    await requireUser(ctx);
    const locations = includeArchived
      ? await ctx.db.query("locations").collect()
      : await ctx.db
          .query("locations")
          .withIndex("by_archived", (q) => q.eq("archived", false))
          .collect();

    const enriched = await Promise.all(
      locations.map(async (loc) => {
        const sessions = await ctx.db
          .query("samplingSessions")
          .withIndex("by_location_startedAt", (q) =>
            q.eq("locationId", loc._id),
          )
          .order("desc")
          .collect();

        const completedSessions = sessions.filter(
          (s) => s.status === "completed",
        );
        const latestCompleted = completedSessions[0] ?? null;
        const activeSession =
          sessions.find(
            (s) =>
              s.status === "pending" ||
              s.status === "active" ||
              s.status === "finishing" ||
              s.status === "disconnected",
          ) ?? null;

        return {
          ...loc,
          sessionCount: sessions.length,
          completedSessionCount: completedSessions.length,
          activeSessionId: activeSession?._id ?? null,
          latestCompletedSession: latestCompleted
            ? {
                _id: latestCompleted._id,
                sessionCode: latestCompleted.sessionCode,
                startedAt: latestCompleted.startedAt,
                endedAt: latestCompleted.endedAt ?? null,
                deviceCode: latestCompleted.deviceCode,
                isSimulated: latestCompleted.isSimulated,
                summary: latestCompleted.summary ?? null,
              }
            : null,
        };
      }),
    );

    return enriched.sort((a, b) => a.name.localeCompare(b.name, "id"));
  },
});

export const get = query({
  args: { locationId: v.id("locations") },
  handler: async (ctx, { locationId }) => {
    await requireUser(ctx);
    const loc = await ctx.db.get(locationId);
    if (!loc) return null;
    const sessions = await ctx.db
      .query("samplingSessions")
      .withIndex("by_location_startedAt", (q) => q.eq("locationId", loc._id))
      .order("desc")
      .take(10);
    return { ...loc, recentSessions: sessions };
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    latitude: v.number(),
    longitude: v.number(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const auth = await requireOperator(ctx);
    const name = validateLocationInput({
      name: args.name,
      latitude: args.latitude,
      longitude: args.longitude,
    });

    const now = Date.now();
    const id = await ctx.db.insert("locations", {
      name,
      latitude: Number(args.latitude.toFixed(6)),
      longitude: Number(args.longitude.toFixed(6)),
      description: args.description?.trim() || undefined,
      archived: false,
      createdBy: auth.user._id,
      createdAt: now,
      updatedAt: now,
    });
    return { locationId: id };
  },
});

export const update = mutation({
  args: {
    locationId: v.id("locations"),
    name: v.string(),
    latitude: v.number(),
    longitude: v.number(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireOperator(ctx);
    const existing = await ctx.db.get(args.locationId);
    if (!existing) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Lokasi tidak ditemukan.",
      });
    }

    const name = validateLocationInput({
      name: args.name,
      latitude: args.latitude,
      longitude: args.longitude,
    });

    await ctx.db.patch(args.locationId, {
      name,
      latitude: Number(args.latitude.toFixed(6)),
      longitude: Number(args.longitude.toFixed(6)),
      description: args.description?.trim() || undefined,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const setArchived = mutation({
  args: {
    locationId: v.id("locations"),
    archived: v.boolean(),
  },
  handler: async (ctx, { locationId, archived }) => {
    await requireOperator(ctx);
    const existing = await ctx.db.get(locationId);
    if (!existing) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Lokasi tidak ditemukan.",
      });
    }

    if (archived) {
      const sessions = await ctx.db
        .query("samplingSessions")
        .withIndex("by_location_startedAt", (q) =>
          q.eq("locationId", locationId),
        )
        .collect();
      const hasRunning = sessions.some(
        (s) =>
          s.status === "pending" ||
          s.status === "active" ||
          s.status === "finishing",
      );
      if (hasRunning) {
        throw new ConvexError({
          code: "LOCATION_IN_USE",
          message:
            "Lokasi sedang digunakan dalam sesi aktif. Akhiri sesi terlebih dahulu sebelum mengarsipkan.",
        });
      }
    }

    await ctx.db.patch(locationId, {
      archived,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});
