"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "../supabase/server";
import { isGoogleSignInEnabled } from "./google";
import { mapSendError, normalizeCode, normalizeEmail, type LoginState } from "./login-state";
import { safeNextPath } from "./next-path";

async function requestOrigin(): Promise<string | null> {
  const origin = (await headers()).get("origin");
  if (!origin) return null;
  try {
    const url = new URL(origin);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

export async function sendEmailLink(prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalizeEmail(formData.get("email"));
  if (!email) return { ...prev, step: "email", error: "invalid-email", resent: false };
  let client;
  try {
    client = await createServerSupabaseClient();
  } catch {
    return { ...prev, email, error: "config", resent: false };
  }
  const origin = await requestOrigin();
  const emailRedirectTo = origin ? new URL(safeNextPath(formData.get("next")), origin).toString() : undefined;
  try {
    const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo } });
    if (error) return { step: prev.step, email, error: mapSendError(error), resent: false };
  } catch {
    return { step: prev.step, email, error: "send-failed", resent: false };
  }
  return { step: "code", email, error: null, resent: prev.step === "code" };
}

export async function verifyEmailCode(prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalizeEmail(formData.get("email"));
  const token = normalizeCode(formData.get("code"));
  const invalid: LoginState = { ...prev, step: "code", error: "invalid-code", resent: false };
  if (!email || !token) return invalid;
  let client;
  try {
    client = await createServerSupabaseClient();
  } catch {
    return { ...invalid, error: "config" };
  }
  try {
    const { error } = await client.auth.verifyOtp({ email, token, type: "email" });
    if (error) return invalid;
  } catch {
    return invalid;
  }
  redirect(safeNextPath(formData.get("next")));
}

export async function signInWithGoogle(prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!(await isGoogleSignInEnabled())) return { ...prev, error: "google-unavailable", resent: false };
  const origin = await requestOrigin();
  if (!origin) return { ...prev, error: "config", resent: false };
  let client;
  try {
    client = await createServerSupabaseClient();
  } catch {
    return { ...prev, error: "config", resent: false };
  }
  let target: string;
  try {
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNextPath(formData.get("next")))}` },
    });
    if (error || !data.url) return { ...prev, error: "google", resent: false };
    target = data.url;
  } catch {
    return { ...prev, error: "google", resent: false };
  }
  redirect(target);
}

export async function confirmEmailLink(formData: FormData): Promise<void> {
  const token_hash = formData.get("token_hash");
  const type = formData.get("type");
  if (typeof token_hash !== "string" || !token_hash || (type !== "email" && type !== "magiclink" && type !== "signup")) {
    redirect("/login?error=link");
  }
  let verified = false;
  try {
    const client = await createServerSupabaseClient();
    const { error } = await client.auth.verifyOtp({ token_hash, type });
    verified = !error;
  } catch {
    // Invalid links and unavailable auth configuration share the same retry path.
  }
  redirect(verified ? safeNextPath(formData.get("next")) : "/login?error=link");
}

export async function signOut(): Promise<void> {
  try {
    const client = await createServerSupabaseClient();
    await client.auth.signOut({ scope: "local" });
  } catch {
    // Signing out remains safe to retry when the auth service is unavailable.
  }
  redirect("/login");
}
