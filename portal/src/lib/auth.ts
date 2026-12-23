import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { roleFromClaims, type Role } from "@/lib/auth-shared";

export type SessionUser = { id: string; email: string | null; role: Role };

/** Verified current user for this request (deduped), or null. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  // Session checks read the clock (JWT expiry), so they must run per request.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: claims.email ?? null, role: roleFromClaims(claims) };
});

/** Data Access Layer guards — call in every page, Server Action and Route Handler. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}
