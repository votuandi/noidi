import { getSupabasePublicEnv } from "../supabase/client";

export async function isGoogleSignInEnabled(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const env = getSupabasePublicEnv();
  if (!env) return false;
  try {
    const response = await fetchImpl(`${env.url}/auth/v1/settings`, { headers: { apikey: env.key }, cache: "no-store" });
    if (!response.ok) return false;
    const settings = await response.json();
    return settings?.external?.google === true;
  } catch {
    return false;
  }
}
