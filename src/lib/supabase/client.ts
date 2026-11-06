import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type AppSupabaseClient = SupabaseClient<Database>;

export function getSupabasePublicEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

/** Cookie phiên chỉ đọc ở server (không có client Supabase ở trình duyệt), nên chặn JS đọc token. */
export const SESSION_COOKIE_OPTIONS = { httpOnly: true, secure: process.env.NODE_ENV === "production" } as const;

/** Client chỉ dùng khóa công khai (đọc bài published, gọi API theo RLS). Dùng được ở server và trình duyệt. */
export function createPublicSupabaseClient(): AppSupabaseClient {
  const env = getSupabasePublicEnv();
  if (!env) {
    throw new Error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (xem .env.example)");
  }
  return createClient<Database>(env.url, env.key);
}
