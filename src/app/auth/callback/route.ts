import { NextResponse, type NextRequest } from "next/server";
import { system } from "@/lib/db";
import { OAUTH_COOKIE, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/cookie";
import { fetchGoogleProfile, googleConfig, type OAuthState } from "@/lib/auth/google";
import { safeNextPath } from "@/lib/auth/next-path";
import { resolveAppOrigin } from "@/lib/auth/origin";
import { createSession, upsertGoogleUser } from "@/lib/auth/store";
import { safeEqualHex, sha256Hex, verifyPayload } from "@/lib/auth/tokens";

// Google chuyển về đây sau khi người dùng đồng ý: kiểm state (chống CSRF), đổi code bằng PKCE, tạo phiên.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const failure = () => {
    const response = NextResponse.redirect(new URL("/login?error=google", request.url));
    response.cookies.delete({ name: OAUTH_COOKIE, path: "/auth/callback" });
    return response;
  };
  const code = params.get("code"), returnedState = params.get("state");
  const config = googleConfig();
  const origin = resolveAppOrigin(request.nextUrl.origin);
  if (!code || !returnedState || params.has("error") || !config || !origin) return failure();
  let saved: OAuthState | null = null;
  try {
    saved = verifyPayload<OAuthState>("oauth", request.cookies.get(OAUTH_COOKIE)?.value);
  } catch {
    return failure();
  }
  if (!saved || typeof saved.state !== "string" || typeof saved.verifier !== "string" || typeof saved.exp !== "number" ||
    saved.exp < Date.now() / 1000 || !safeEqualHex(sha256Hex(saved.state), sha256Hex(returnedState))) return failure();
  const profile = await fetchGoogleProfile(config, code, saved.verifier, `${origin}/auth/callback`);
  if (!profile) return failure();
  let token: string;
  try {
    token = await system(async (db) => {
      const user = await upsertGoogleUser(db, profile);
      if (!user) throw new Error("email chưa xác minh");
      return createSession(db, user.id, request.headers.get("user-agent"));
    });
  } catch {
    return failure();
  }
  const response = NextResponse.redirect(new URL(safeNextPath(saved.next), request.url));
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  response.cookies.delete({ name: OAUTH_COOKIE, path: "/auth/callback" });
  return response;
}
