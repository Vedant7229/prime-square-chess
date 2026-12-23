import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { homeFor } from "@/lib/auth-shared";

// Optimistic route gating + session refresh. Pages and Server Actions must
// still authorize via requireUser()/requireAdmin() (see src/lib/auth.ts).
export async function proxy(request: NextRequest) {
  const { response, role } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string, params?: Record<string, string>) => {
    const url = new URL(path, request.url);
    Object.entries(params ?? {}).forEach(([k, v]) => url.searchParams.set(k, v));
    const res = NextResponse.redirect(url);
    // Carry refreshed auth cookies onto the redirect.
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  const isDashboard = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  if ((isDashboard || isAdmin) && !role) {
    return redirectTo("/login", { next: pathname + search });
  }
  if (isAdmin && role !== "admin") return redirectTo("/dashboard");
  if ((pathname === "/login" || pathname === "/") && role) return redirectTo(homeFor(role));
  if (pathname === "/" && !role) return redirectTo("/login");

  return response;
}

export const config = {
  matcher: [
    // Everything except static assets and image optimization.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
