// Pure helpers safe to import from proxy, server and client code.

export type Role = "admin" | "student";

export const STUDENT_CODE_RE = /^PSCA-\d+$/i;

/** PSCA-101 -> psca-101@students.primesquarechess.com */
export function studentCodeToEmail(code: string, domain = "students.primesquarechess.com") {
  return `${code.trim().toLowerCase()}@${domain}`;
}

/** Admin is granted via app_metadata.role (only settable with the service role). */
export function roleFromClaims(claims: { app_metadata?: Record<string, unknown> }): Role {
  return claims.app_metadata?.role === "admin" ? "admin" : "student";
}

export function homeFor(role: Role) {
  return role === "admin" ? "/admin" : "/dashboard";
}

/** Only allow same-origin relative paths the role may visit. */
export function safeNext(next: unknown, role: Role): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return homeFor(role);
  }
  if (next.startsWith("/admin") && role !== "admin") return homeFor(role);
  if (!next.startsWith("/dashboard") && !next.startsWith("/admin")) return homeFor(role);
  return next;
}
