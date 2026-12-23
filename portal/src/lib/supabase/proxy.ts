import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { roleFromClaims, type Role } from "@/lib/auth-shared";

/**
 * Refreshes the Supabase session cookies for this request and returns the
 * verified role (null if signed out). Callers must return `response` (or copy
 * its cookies onto any redirect) so refreshed tokens reach the browser.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims().
  // getClaims() verifies the JWT signature (and refreshes it if expired).
  const { data } = await supabase.auth.getClaims();
  const role: Role | null = data?.claims ? roleFromClaims(data.claims) : null;

  return { response, role };
}
