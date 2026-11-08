import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** Khóa bí mật của auth (HMAC mã/link, ký cookie OAuth, ký URL kho file). Tối thiểu 32 ký tự. */
export function authSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Thiếu AUTH_SECRET (≥ 32 ký tự, xem .env.example)");
  return secret;
}

/** Token ngẫu nhiên 256 bit, base64url (cookie phiên, link đăng nhập, state OAuth). */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hmacHex(purpose: string, value: string, secret = authSecret()): string {
  return createHmac("sha256", secret).update(`${purpose}\0${value}`).digest("hex");
}

/** Mã 6 số, phân bố đều (000000–999999). */
export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function safeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]*$/.test(a) || !/^[0-9a-f]*$/.test(b) || a.length !== b.length || a.length % 2) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** PKCE S256: code_challenge từ code_verifier. */
export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** Gói dữ liệu nhỏ có chữ ký (cookie OAuth tạm): base64url(json).hmac */
export function signPayload(purpose: string, payload: unknown, secret = authSecret()): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${hmacHex(purpose, body, secret)}`;
}

export function verifyPayload<T>(purpose: string, value: string | undefined, secret = authSecret()): T | null {
  if (!value) return null;
  const [body, mac, ...rest] = value.split(".");
  if (!body || !mac || rest.length || !safeEqualHex(mac, hmacHex(purpose, body, secret))) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}
