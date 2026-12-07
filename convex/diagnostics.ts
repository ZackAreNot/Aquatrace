import { ConvexError, v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { internal as internalApi } from "./_generated/api";
import { DEVICE_OFFLINE_THRESHOLD_MS } from "./lib/constants";

/**
 * Raw sensor diagnostics snapshot (pre-session, unvalidated).
 *
 * Written by the bridge via POST /api/iot/diag whenever a device publishes
 * to aquatrace/<deviceCode>/diag. Overwrites the previous snapshot on the
 * device row — it is a "live bench view" for calibration, never history,
 * and never touches the readings table.
 */
export const ingestDiagnosticsInternal = internalMutation({
  args: {
    deviceCode: v.string(),
    phMv: v.optional(v.number()),
    tdsMv: v.optional(v.number()),
    temperatureC: v.optional(v.number()),
    computedPh: v.optional(v.number()),
    computedTdsPpm: v.optional(v.number()),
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

    const now = Date.now();
    await ctx.db.patch(device._id, {
      rawDiagnostics: {
        receivedAt: now,
        phMv: args.phMv,
        tdsMv: args.tdsMv,
        temperatureC: args.temperatureC,
        computedPh: args.computedPh,
        computedTdsPpm: args.computedTdsPpm,
      },
      connectionStatus: "online",
      lastSeenAt: now,
    });
    await ctx.scheduler.runAfter(
      DEVICE_OFFLINE_THRESHOLD_MS + 500,
      internalApi.devices.checkStaleConnection,
      { deviceId: device._id, expectedLastSeenAt: now },
    );
    return { status: "ok" as const, receivedAt: now };
  },
});
