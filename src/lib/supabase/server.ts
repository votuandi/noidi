import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicEnv, SESSION_COOKIE_OPTIONS, type AppSupabaseClient } from "./client";
import type { Database } from "./database.types";

export async function createServerSupabaseClient(): Promise<AppSupabaseClient> {
  const env = getSupabasePublicEnv();
  if (!env) throw new Error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (xem .env.example)");
  const cookieStore = await cookies();
  return createServerClient<Database>(env.url, env.key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components cannot write cookies; the proxy refreshes the session.
        }
      },
    },
  });
}
