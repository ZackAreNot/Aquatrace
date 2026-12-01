import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { components } from "../_generated/api";

export type UserRole = "admin" | "operator" | "reviewer";

export interface AuthUserContext {
  user: Doc<"users">;
  username: string | null;
  displayName: string;
}

export async function getOptionalUser(
  ctx: QueryCtx | MutationCtx,
): Promise<AuthUserContext | null> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  const user = await ctx.db.get(userId);
  if (!user) return null;
  const username = await ctx.runQuery(components.authUsername.public.getUsername, {
    userId: user._id,
  });
  return {
    user,
    username,
    displayName: user.name?.trim() || username || "Pengguna",
  };
}

export async function requireUser(
  ctx: QueryCtx | MutationCtx,
): Promise<AuthUserContext> {
  const auth = await getOptionalUser(ctx);
  if (!auth) {
    throw new ConvexError({
      code: "UNAUTHENTICATED",
      message: "Anda harus masuk terlebih dahulu untuk mengakses data ini.",
    });
  }
  return auth;
}

export async function requireOperator(
  ctx: QueryCtx | MutationCtx,
): Promise<AuthUserContext> {
  const auth = await requireUser(ctx);
  if (auth.user.role !== "operator" && auth.user.role !== "admin") {
    throw new ConvexError({
      code: "FORBIDDEN",
      message:
        "Akses ditolak: akun Peninjau hanya dapat melihat data dan mengekspor CSV.",
    });
  }
  return auth;
}

export async function requireAdmin(
  ctx: QueryCtx | MutationCtx,
): Promise<AuthUserContext> {
  const auth = await requireUser(ctx);
  if (auth.user.role !== "admin") {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Akses ditolak: tindakan ini hanya untuk Admin.",
    });
  }
  return auth;
}
