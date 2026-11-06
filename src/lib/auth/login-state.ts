export type LoginError = "invalid-email" | "send-failed" | "rate-limited" | "invalid-code" | "link" | "google" | "google-unavailable" | "config";
export type LoginState = { step: "email" | "code"; email: string; error: LoginError | null; resent: boolean };
export const initialLoginState: LoginState = { step: "email", email: "", error: null, resent: false };

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.replace(/\s/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

export function mapSendError(error: { status?: number; code?: string }): LoginError {
  return error.status === 429 || error.code === "over_email_send_rate_limit" ? "rate-limited" : "send-failed";
}

export function loginErrorFromParam(raw: unknown): LoginError | null {
  return raw === "link" || raw === "google" || raw === "google-unavailable" || raw === "config" ? raw : null;
}
