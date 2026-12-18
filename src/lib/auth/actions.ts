"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { system } from "../db";
import { OAUTH_COOKIE, OAUTH_TTL_SECONDS, SESSION_COOKIE, isSessionToken, sessionCookieOptions } from "./cookie";
import { mailConfigured, sendLoginEmail } from "./email";
import { googleAuthorizeUrl, googleConfig, type OAuthState } from "./google";
import { extractClientIp } from "./ip";
import { normalizeCode, normalizeEmail, type LoginState } from "./login-state";
import { safeNextPath } from "./next-path";
import { resolveAppOrigin } from "./origin";
import { createSession, deleteSession, discardEmailToken, issueEmailToken, verifyEmailCode as verifyCode, verifyEmailLink, type AuthUser } from "./store";
import { authSecret, randomToken, signPayload } from "./tokens";

async function appOrigin(): Promise<string | null> {
  return resolveAppOrigin((await headers()).get("origin"));
}

function authConfigured(): boolean {
  try {
    authSecret();
    return Boolean(process.env.DATABASE_URL);
  } catch {
    return false;
  }
}

async function startSession(user: AuthUser): Promise<void> {
  const userAgent = (await headers()).get("user-agent");
  const token = await system((db) => createSession(db, user.id, userAgent));
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
}

export async function sendEmailLink(prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalizeEmail(formData.get("email"));
  if (!email) return { ...prev, step: "email", error: "invalid-email", resent: false };
  const origin = await appOrigin();
  if (!authConfigured() || !mailConfigured() || !origin) return { ...prev, email, error: "config", resent: false };
  const clientIp = extractClientIp(await headers());
  let issued: Awaited<ReturnType<typeof issueEmailToken>>;
  try {
    issued = await system((db) => issueEmailToken(db, email, clientIp));
  } catch {
    return { step: prev.step, email, error: "send-failed", resent: false };
  }
  if (issued.kind === "rate-limited") return { step: prev.step, email, error: "rate-limited", resent: false };
  const link = new URL("/auth/confirm", origin);
  link.searchParams.set("token", issued.linkToken);
  link.searchParams.set("next", safeNextPath(formData.get("next")));
  try {
    await sendLoginEmail(email, link.toString(), issued.code);
  } catch {
    await system((db) => discardEmailToken(db, issued.id)).catch(() => {});
    return { step: prev.step, email, error: "send-failed", resent: false };
  }
  return { step: "code", email, error: null, resent: prev.step === "code" };
}

export async function verifyEmailCode(prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalizeEmail(formData.get("email"));
  const code = normalizeCode(formData.get("code"));
  const invalid: LoginState = { ...prev, step: "code", error: "invalid-code", resent: false };
  if (!email || !code) return invalid;
  if (!authConfigured()) return { ...invalid, error: "config" };
  try {
    const user = await system((db) => verifyCode(db, email, code));
    if (!user) return invalid;
    await startSession(user);
  } catch {
    return invalid;
  }
  redirect(safeNextPath(formData.get("next")));
}

export async function signInWithGoogle(prev: LoginState, formData: FormData): Promise<LoginState> {
  const config = googleConfig();
  if (!config) return { ...prev, error: "google-unavailable", resent: false };
  const origin = await appOrigin();
  if (!origin || !authConfigured()) return { ...prev, error: "config", resent: false };
  const state: OAuthState = {
    state: randomToken(), verifier: randomToken(), next: safeNextPath(formData.get("next")),
    exp: Math.floor(Date.now() / 1000) + OAUTH_TTL_SECONDS,
  };
  (await cookies()).set(OAUTH_COOKIE, signPayload("oauth", state), { ...sessionCookieOptions(OAUTH_TTL_SECONDS), path: "/auth/callback" });
  redirect(googleAuthorizeUrl(config.clientId, `${origin}/auth/callback`, state.state, state.verifier));
}

export async function confirmEmailLink(formData: FormData): Promise<void> {
  const token = formData.get("token");
  let verified = false;
  if (typeof token === "string" && token && authConfigured()) {
    try {
      const user = await system((db) => verifyEmailLink(db, token));
      if (user) {
        await startSession(user);
        verified = true;
      }
    } catch {
      // Link hỏng và lỗi cấu hình dùng chung đường thử lại.
    }
  }
  redirect(verified ? safeNextPath(formData.get("next")) : "/login?error=link");
}

export async function signOut(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (isSessionToken(token)) {
    try {
      await system((db) => deleteSession(db, token));
    } catch {
      // Xóa cookie vẫn đăng xuất trên thiết bị này; phiên trong DB tự hết hạn.
    }
  }
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
