import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { components } from "./_generated/api";
import { userRoleValidator } from "./schema";
import {
  getOptionalUser,
  requireAdmin,
  requireUser,
} from "./lib/authHelpers";

export const createUserFromAuth = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => {
    const existingAny = await ctx.db.query("users").first();
    const role = existingAny === null ? "admin" : "reviewer";
    return await ctx.db.insert("users", {
      role,
      createdAt: Date.now(),
    });
  },
});

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const auth = await getOptionalUser(ctx);
    if (!auth) return null;
    return {
      _id: auth.user._id,
      name: auth.user.name ?? null,
      username: auth.username,
      displayName: auth.displayName,
      role: auth.user.role,
      canOperate: auth.user.role === "operator" || auth.user.role === "admin",
      isAdmin: auth.user.role === "admin",
      createdAt: auth.user.createdAt,
    };
  },
});

export const updateMyName = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const auth = await requireUser(ctx);
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      throw new ConvexError({
        code: "INVALID_INPUT",
        message: "Nama tampilan harus antara 2 hingga 80 karakter.",
      });
    }
    await ctx.db.patch(auth.user._id, { name: trimmed });
    return { success: true };
  },
});

export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").order("asc").collect();
    const enriched = await Promise.all(
      users.map(async (u) => {
        const username = await ctx.runQuery(
          components.authUsername.public.getUsername,
          { userId: u._id },
        );
        return {
          _id: u._id,
          name: u.name ?? null,
          username: username ?? "(tanpa username)",
          displayName: u.name?.trim() || username || "Pengguna",
          role: u.role,
          createdAt: u.createdAt,
        };
      }),
    );
    return enriched;
  },
});

export const setUserRole = mutation({
  args: {
    targetUserId: v.id("users"),
    role: userRoleValidator,
  },
  handler: async (ctx, { targetUserId, role }) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(targetUserId);
    if (!target) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Akun pengguna tidak ditemukan.",
      });
    }

    if (target.role === "admin" && role !== "admin") {
      const allUsers = await ctx.db.query("users").collect();
      const adminCount = allUsers.filter((u) => u.role === "admin").length;
      if (adminCount <= 1) {
        throw new ConvexError({
          code: "LAST_ADMIN",
          message: "Tidak dapat menurunkan peran satu-satunya Admin.",
        });
      }
    }

    await ctx.db.patch(targetUserId, { role });
    return { success: true };
  },
});
