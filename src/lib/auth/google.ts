import { pkceChallenge } from "./tokens";

/** Đăng nhập Google (OAuth 2.0 authorization code + PKCE, OpenID Connect userinfo). */

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

export function googleConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID, clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export async function isGoogleSignInEnabled(): Promise<boolean> {
  return googleConfig() !== null;
}

export function googleAuthorizeUrl(clientId: string, redirectUri: string, state: string, verifier: string): string {
  const params = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: "openid email profile",
    state, code_challenge: pkceChallenge(verifier), code_challenge_method: "S256", prompt: "select_account",
  });
  return `${AUTHORIZE_URL}?${params}`;
}

/** Nội dung cookie OAUTH_COOKIE (ký HMAC) giữa lúc chuyển sang Google và lúc quay về /auth/callback. */
export type OAuthState = { state: string; verifier: string; next: string; exp: number };

export type GoogleProfile = { sub: string; email: string; emailVerified: boolean };

/** Đổi code lấy access token rồi đọc userinfo. Lỗi bất kỳ → null. */
export async function fetchGoogleProfile(
  config: { clientId: string; clientSecret: string }, code: string, verifier: string, redirectUri: string, fetchImpl: typeof fetch = fetch,
): Promise<GoogleProfile | null> {
  try {
    const tokenResponse = await fetchImpl(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId, client_secret: config.clientSecret, code, code_verifier: verifier,
        grant_type: "authorization_code", redirect_uri: redirectUri,
      }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) return null;
    const { access_token: accessToken } = await tokenResponse.json() as { access_token?: unknown };
    if (typeof accessToken !== "string" || !accessToken) return null;
    const infoResponse = await fetchImpl(USERINFO_URL, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
    if (!infoResponse.ok) return null;
    const info = await infoResponse.json() as { sub?: unknown; email?: unknown; email_verified?: unknown };
    if (typeof info.sub !== "string" || !info.sub || typeof info.email !== "string") return null;
    const email = info.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return null;
    return { sub: info.sub, email, emailVerified: info.email_verified === true };
  } catch {
    return null;
  }
}
