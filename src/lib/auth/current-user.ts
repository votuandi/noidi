import type { AppSupabaseClient } from "../supabase/client";

export type CurrentUser = { id: string; email: string; isAdmin: boolean };

export async function loadCurrentUser(client: AppSupabaseClient): Promise<CurrentUser | null> {
  try {
    const { data, error } = await client.auth.getClaims();
    if (error || typeof data?.claims?.sub !== "string" || !data.claims.sub) return null;
    let isAdmin = false;
    try {
      const result = await client.rpc("is_admin");
      isAdmin = !result.error && result.data === true;
    } catch {
      // An unavailable role check must never grant admin access.
    }
    return { id: data.claims.sub, email: typeof data.claims.email === "string" ? data.claims.email : "", isAdmin };
  } catch {
    return null;
  }
}

export function adminGateRedirect(user: CurrentUser | null, nextPath: string): string | null {
  if (!user) return `/login?next=${encodeURIComponent(nextPath)}`;
  return user.isAdmin ? null : "/library?notice=no-admin";
}
