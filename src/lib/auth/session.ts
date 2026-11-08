import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { system } from "../db";
import { SESSION_COOKIE } from "./cookie";
import { adminGateRedirect, loadCurrentUser, type CurrentUser } from "./current-user";
import { readSession } from "./store";

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Phiên phụ thuộc thời điểm request (hết hạn, gia hạn); Cache Components cần đánh dấu request time trước.
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return loadCurrentUser(token, (value) => system((db) => readSession(db, value)));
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
