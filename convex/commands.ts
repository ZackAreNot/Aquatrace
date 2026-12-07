import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { requireOperator, requireUser } from "./lib/authHelpers";
import {
  COMMAND_TIMEOUT_MS,
  DEVICE_OFFLINE_THRESHOLD_MS,
  generateCommandId,
} from "./lib/constants";
import { computeSessionSummary } from "./lib/summary";

export const listByDevice = query({
  args: { deviceId: v.id("devices"), limit: v.optional(v.number()) },
  handler: async (ctx, { deviceId, limit = 20 }) => {
    await requireUser(ctx);
    return await ctx.db
      .query("deviceCommands")
      .withIndex("by_device_createdAt", (q) => q.eq("deviceId", deviceId))
      .order("desc")
      .take(limit);
  },
});

export const listBySession = query({
  args: { sessionId: v.id("samplingSessions") },
  handler: async (ctx, { sessionId }) => {
    await requireUser(ctx);
    const cmds = await ctx.db
      .query("deviceCommands")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();
    return cmds.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const triggerActuator = mutation({
  args: {
    deviceId: v.id("devices"),
    clientCommandId: v.optional(v.string()),
  },
  handler: async (ctx, { deviceId, clientCommandId }) => {
    const auth = await requireOperator(ctx);
    const now = Date.now();

    // Idempotency check (AT-10): re-sending the exact same commandId never triggers a second movement
    if (clientCommandId) {
      const existing = await ctx.db
        .query("deviceCommands")
        .withIndex("by_commandId", (q) => q.eq("commandId", clientCommandId))
        .unique();
      if (existing) {
        return {
          commandId: existing.commandId,
          commandDocId: existing._id,
          deduplicated: true,
          deliveryStatus: existing.deliveryStatus,
        };
      }
    }

    const device = await ctx.db.get(deviceId);
    if (!device) {
      throw new ConvexError({
        code: "NOT_FOUND",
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
          "Perangkat sedang offline. Perintah aktuator tidak dapat dikirim.",
      });
    }

    if (device.needsSync) {
      throw new ConvexError({
        code: "NEEDS_SYNC",
        message:
          "Perangkat memerlukan sinkronisasi status sebelum menjalankan aktuator.",
      });
    }

    if (device.activeSessionId) {
      const activeSession = await ctx.db.get(device.activeSessionId);
      if (
        activeSession &&
        (activeSession.status === "pending" ||
          activeSession.status === "active" ||
          activeSession.status === "finishing" ||
          activeSession.status === "disconnected")
      ) {
        throw new ConvexError({
          code: "SESSION_ACTIVE",
          message:
            "Perintah Buang Sampel dinonaktifkan selama sesi pengukuran masih berjalan.",
        });
      }
    }

    if (device.actuatorState === "busy") {
      throw new ConvexError({
        code: "ACTUATOR_BUSY",
        message: "Siklus aktuator masih berlangsung pada perangkat ini.",
      });
    }

    // Check if there's an existing unexpired queued/sent actuator command
    const queuedCmds = await ctx.db
      .query("deviceCommands")
      .withIndex("by_device_deliveryStatus", (q) =>
        q.eq("deviceId", device._id).eq("deliveryStatus", "queued"),
      )
      .collect();
    const activeActuatorCmd = queuedCmds.find(
      (c) => c.action === "ACTUATOR_DRAIN" && c.expiresAt > now,
    );
    if (activeActuatorCmd) {
      return {
        commandId: activeActuatorCmd.commandId,
        commandDocId: activeActuatorCmd._id,
        deduplicated: true,
        deliveryStatus: activeActuatorCmd.deliveryStatus,
      };
    }

    const commandId =
      clientCommandId?.trim() || generateCommandId("ACTUATOR_DRAIN");
    const commandDocId = await ctx.db.insert("deviceCommands", {
      commandId,
      deviceId: device._id,
      action: "ACTUATOR_DRAIN",
      createdBy: auth.user._id,
      createdAt: now,
      expiresAt: now + COMMAND_TIMEOUT_MS,
      deliveryStatus: "queued",
    });

    await ctx.db.patch(device._id, {
      actuatorState: "busy",
    });

    await ctx.scheduler.runAfter(
      COMMAND_TIMEOUT_MS + 200,
      internal.commands.expireCommandIfUnacked,
      { commandDocId },
    );

    return {
      commandId,
      commandDocId,
      deduplicated: false,
      deliveryStatus: "queued" as const,
    };
  },
});

export const processCommandAckInternal = internalMutation({
  args: {
    deviceCode: v.string(),
    commandId: v.string(),
    result: v.union(
      v.literal("accepted"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    reason: v.optional(v.string()),
    activeSessionCode: v.optional(v.union(v.string(), v.null())),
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
        message: `Perangkat ${args.deviceCode} tidak ditemukan.`,
      });
    }

    const cmd = await ctx.db
      .query("deviceCommands")
      .withIndex("by_commandId", (q) => q.eq("commandId", args.commandId))
      .unique();
    if (!cmd) {
      return { ignored: true, reason: "UNKNOWN_COMMAND" };
    }
    if (cmd.deviceId !== device._id) {
      return { ignored: true, reason: "DEVICE_MISMATCH" };
    }

    const now = Date.now();

    // Update heartbeat since device just talked to us
    await ctx.db.patch(device._id, {
      connectionStatus: "online",
      lastSeenAt: now,
    });
    await ctx.scheduler.runAfter(
      DEVICE_OFFLINE_THRESHOLD_MS + 500,
      internal.devices.checkStaleConnection,
      { deviceId: device._id, expectedLastSeenAt: now },
    );

    // Ignore already finalized commands (idempotent!)
    if (
      cmd.deliveryStatus === "completed" ||
      cmd.deliveryStatus === "failed" ||
      cmd.deliveryStatus === "expired"
    ) {
      return {
        ignored: true,
        reason: `ALREADY_${cmd.deliveryStatus.toUpperCase()}`,
      };
    }

    // Reject expired START commands (PRD §5: Mulai yang kedaluwarsa ditolak perangkat)
    if (cmd.action === "START" && now > cmd.expiresAt) {
      await ctx.db.patch(cmd._id, {
        deliveryStatus: "expired",
        errorReason: "Perintah START kedaluwarsa sebelum dikonfirmasi.",
      });
      if (cmd.sessionId) {
        const session = await ctx.db.get(cmd.sessionId);
        if (session && session.status === "pending") {
          await ctx.db.patch(session._id, {
            status: "failed",
            endedAt: now,
            failureReason: "Konfirmasi Mulai melebihi batas waktu 15 detik.",
          });
          if (device.activeSessionId === session._id) {
            await ctx.db.patch(device._id, { activeSessionId: undefined });
          }
        }
      }
      return { ignored: true, reason: "EXPIRED" };
    }

    await ctx.db.patch(cmd._id, {
      deliveryStatus: args.result,
      ackAt: now,
      errorReason: args.result === "failed" ? args.reason : undefined,
    });

    if (cmd.action === "START" && cmd.sessionId) {
      const session = await ctx.db.get(cmd.sessionId);
      if (session) {
        if (args.result === "accepted" || args.result === "completed") {
          if (session.status === "pending") {
            await ctx.db.patch(session._id, {
              status: "active",
              confirmedAt: now,
            });
          }
        } else if (args.result === "failed") {
          await ctx.db.patch(session._id, {
            status: "failed",
            endedAt: now,
            failureReason:
              args.reason || "Perangkat menolak perintah Mulai sesi.",
          });
          if (device.activeSessionId === session._id) {
            await ctx.db.patch(device._id, { activeSessionId: undefined });
          }
        }
      }
    } else if (cmd.action === "FINISH" && cmd.sessionId) {
      const session = await ctx.db.get(cmd.sessionId);
      if (session) {
        if (args.result === "accepted" || args.result === "completed") {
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
          if (device.activeSessionId === session._id) {
            await ctx.db.patch(device._id, {
              activeSessionId: undefined,
              needsSync: false,
            });
          }
        } else if (args.result === "failed") {
          await ctx.db.patch(session._id, {
            finishAckDelayed: true,
            failureReason:
              args.reason || "Perangkat gagal mengakhiri sesi.",
          });
        }
      }
    } else if (cmd.action === "ACTUATOR_DRAIN") {
      if (args.result === "accepted") {
        await ctx.db.patch(device._id, { actuatorState: "busy" });
      } else if (args.result === "completed") {
        await ctx.db.patch(device._id, {
          actuatorState: "idle",
          lastActuatorAt: now,
        });
      } else if (args.result === "failed") {
        await ctx.db.patch(device._id, { actuatorState: "error" });
      }
    } else if (cmd.action === "SYNC") {
      if (args.result === "accepted" || args.result === "completed") {
        if (device.activeSessionId) {
          const session = await ctx.db.get(device.activeSessionId);
          if (session) {
            if (
              args.activeSessionCode &&
              args.activeSessionCode === session.sessionCode
            ) {
              await ctx.db.patch(session._id, { status: "active" });
              await ctx.db.patch(device._id, { needsSync: false });
            } else {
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
              await ctx.db.patch(device._id, {
                activeSessionId: undefined,
                needsSync: false,
              });
            }
          } else {
            await ctx.db.patch(device._id, {
              activeSessionId: undefined,
              needsSync: false,
            });
          }
        } else {
          await ctx.db.patch(device._id, { needsSync: false });
        }
      }
    }

    return { ignored: false, deliveryStatus: args.result };
  },
});

export const expireCommandIfUnacked = internalMutation({
  args: {
    commandDocId: v.id("deviceCommands"),
  },
  handler: async (ctx, { commandDocId }) => {
    const cmd = await ctx.db.get(commandDocId);
    if (!cmd) return;
    if (cmd.deliveryStatus !== "queued" && cmd.deliveryStatus !== "sent") {
      return;
    }

    const now = Date.now();
    await ctx.db.patch(cmd._id, {
      deliveryStatus: "expired",
      errorReason:
        "Batas tunggu konfirmasi perangkat (15 detik) terlampaui.",
    });

    const device = await ctx.db.get(cmd.deviceId);

    if (cmd.action === "START" && cmd.sessionId) {
      const session = await ctx.db.get(cmd.sessionId);
      if (session && session.status === "pending") {
        await ctx.db.patch(session._id, {
          status: "failed",
          endedAt: now,
          failureReason:
            "Perangkat tidak mengonfirmasi perintah Mulai dalam 15 detik.",
        });
        if (device && device.activeSessionId === session._id) {
          await ctx.db.patch(device._id, { activeSessionId: undefined });
        }
      }
    } else if (cmd.action === "FINISH" && cmd.sessionId) {
      const session = await ctx.db.get(cmd.sessionId);
      if (session && session.status === "finishing") {
        await ctx.db.patch(session._id, {
          finishAckDelayed: true,
        });
      }
    } else if (cmd.action === "ACTUATOR_DRAIN") {
      if (device && device.actuatorState === "busy") {
        await ctx.db.patch(device._id, { actuatorState: "error" });
      }
    }
  },
});

async function takeQueuedCommands(
  ctx: MutationCtx,
  deviceId: Id<"devices">,
) {
  const now = Date.now();
  const queued = await ctx.db
    .query("deviceCommands")
    .withIndex("by_device_deliveryStatus", (q) =>
      q.eq("deviceId", deviceId).eq("deliveryStatus", "queued"),
    )
    .collect();

  const validCommands = [];
  for (const cmd of queued) {
    if (cmd.expiresAt <= now) {
      await ctx.db.patch(cmd._id, {
        deliveryStatus: "expired",
        errorReason: "Kedaluwarsa sebelum dikirim ke bridge.",
      });
      continue;
    }
    await ctx.db.patch(cmd._id, { deliveryStatus: "sent" });
    let sessionCode: string | null = null;
    if (cmd.sessionId) {
      const s = await ctx.db.get(cmd.sessionId);
      sessionCode = s?.sessionCode ?? null;
    }
    validCommands.push({
      commandId: cmd.commandId,
      sessionId: sessionCode,
      action: cmd.action,
      expiresAt: new Date(cmd.expiresAt).toISOString(),
    });
  }
  return validCommands;
}

export const pullPendingCommandsInternal = internalMutation({
  args: {
    deviceCode: v.string(),
  },
  handler: async (ctx, { deviceCode }) => {
    const device = await ctx.db
      .query("devices")
      .withIndex("by_deviceCode", (q) =>
        q.eq("deviceCode", deviceCode.trim().toUpperCase()),
      )
      .unique();
    if (!device) return [];

    return takeQueuedCommands(ctx, device._id);
  },
});

export const pullAllPendingCommandsInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const devices = await ctx.db.query("devices").collect();

    const perDevice = [];
    for (const device of devices) {
      const commands = await takeQueuedCommands(ctx, device._id);
      if (commands.length > 0) {
        perDevice.push({ deviceCode: device.deviceCode, commands });
      }
    }
    return perDevice;
  },
});
