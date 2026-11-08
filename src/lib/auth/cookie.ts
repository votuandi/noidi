/** Cookie phiên: token ngẫu nhiên, DB chỉ giữ SHA-256 (auth.sessions). Không import thư viện server để proxy dùng được. */
export const SESSION_COOKIE = "noidi_session";
/** Cookie tạm (10 phút) giữ state/PKCE của lượt đăng nhập Google, có chữ ký HMAC. */
export const OAUTH_COOKIE = "noidi_oauth";
export const SESSION_TTL_SECONDS = 60 * 24 * 3600;
export const OAUTH_TTL_SECONDS = 600;

export function sessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge };
}

export const isSessionToken = (value: string | undefined): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
