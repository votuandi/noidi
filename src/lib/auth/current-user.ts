import { isSessionToken } from "./cookie";
import type { SessionUser } from "./store";

export type CurrentUser = { id: string; email: string; isAdmin: boolean };

/** Người dùng của token cookie; token sai dạng, phiên hết hạn hay DB lỗi đều là chưa đăng nhập (không bao giờ cấp admin). */
export async function loadCurrentUser(token: string | undefined, readSession: (token: string) => Promise<SessionUser | null>): Promise<CurrentUser | null> {
  if (!isSessionToken(token)) return null;
  try {
    const session = await readSession(token);
    if (!session || typeof session.id !== "string" || !session.id) return null;
    return { id: session.id, email: typeof session.email === "string" ? session.email : "", isAdmin: session.isAdmin === true };
  } catch {
    return null;
  }
}

export function adminGateRedirect(user: CurrentUser | null, nextPath: string): string | null {
  if (!user) return `/login?next=${encodeURIComponent(nextPath)}`;
  return user.isAdmin ? null : "/library?notice=no-admin";
}
