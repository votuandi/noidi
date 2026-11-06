import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createServerSupabaseClient } from "../supabase/server";
import { adminGateRedirect, loadCurrentUser, type CurrentUser } from "./current-user";

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // getClaims() reads Date.now() to check expiry; Cache Components requires request time first.
  await connection();
  try {
    return await loadCurrentUser(await createServerSupabaseClient());
  } catch {
    return null;
  }
});

export async function requireUser(nextPath: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

export async function requireAdmin(nextPath: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  const destination = adminGateRedirect(user, nextPath);
  if (destination) redirect(destination);
  // adminGateRedirect only returns null for an authenticated admin.
  return user!;
}
