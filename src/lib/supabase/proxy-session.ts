import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicEnv } from "./client";
import type { Database } from "./database.types";

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const env = getSupabasePublicEnv();
  if (!env) return NextResponse.redirect(new URL("/login?error=config", request.url));
  let response = NextResponse.next({ request });
  const refreshHeaders = new Headers();
  const supabase = createServerClient<Database>(env.url, env.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) {
          response.headers.set(name, value);
          refreshHeaders.set(name, value);
        }
      },
    },
  });
  let hasSession = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    hasSession = !error && !!data?.claims?.sub;
  } catch {
    // A failed claims check is treated as signed out.
  }
  if (hasSession) return response;
  const next = encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search);
  const redirect = NextResponse.redirect(new URL(`/login?next=${next}`, request.url));
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  refreshHeaders.forEach((value, name) => redirect.headers.set(name, value));
  return redirect;
}
