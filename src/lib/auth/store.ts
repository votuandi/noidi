import type { Db } from "../db/pool";
import { SESSION_TTL_SECONDS } from "./cookie";
import { generateCode, hmacHex, randomToken, safeEqualHex, sha256Hex } from "./tokens";

/**
 * Lưu trữ đăng nhập trong schema `auth` (chỉ owner). Mọi hàm nhận `db` từ `system()` (một transaction).
 * Không import "server-only" để test tích hợp gọi được; chỉ server dùng.
 */

/** Gia hạn phiên tối đa mỗi ngày một lần để không ghi DB ở mọi request. */
const SESSION_TOUCH_SECONDS = 24 * 3600;
export const EMAIL_TOKEN_TTL_SECONDS = 3600;
export const MAX_CODE_ATTEMPTS = 5;
export const MAX_EMAILS_PER_HOUR = 5;
export const DEFAULT_MAX_EMAILS_PER_IP_PER_HOUR = 15;

export function emailCooldownSeconds(): number {
  const value = Number(process.env.AUTH_EMAIL_COOLDOWN_SECONDS);
  return Number.isFinite(value) && value >= 0 ? value : 60;
}

export function maxEmailsPerIpPerHour(): number {
  const value = Number(process.env.AUTH_EMAIL_IP_MAX_PER_HOUR);
  return Number.isInteger(value) && value >= 1 ? value : DEFAULT_MAX_EMAILS_PER_IP_PER_HOUR;
}

export type AuthUser = { id: string; email: string };
export type SessionUser = AuthUser & { isAdmin: boolean };

const codeHash = (email: string, code: string) => hmacHex("email-code", `${email}:${code}`);
const linkHash = (token: string) => hmacHex("email-link", token);
const ipHash = (ip: string) => hmacHex("email-ip", ip);

/** Khóa theo IP trước khi khóa theo email để đảm bảo thứ tự khóa nhất quán, tránh deadlock. */
async function lockIp(db: Db, hashedIp: string): Promise<void> {
  await db.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`auth-ip:${hashedIp}`]);
}

/** Một email chỉ một luồng gửi/xác minh cùng lúc (khóa theo transaction). */
async function lockEmail(db: Db, email: string): Promise<void> {
  await db.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`auth-email:${email}`]);
}

export async function issueEmailToken(
  db: Db,
  email: string,
  requestIp: string | null = null,
): Promise<{ kind: "ok"; id: string; code: string; linkToken: string } | { kind: "rate-limited" }> {
  const trimmedIp = requestIp?.trim() || null;
  const hashedIp = trimmedIp ? ipHash(trimmedIp) : null;
  if (hashedIp) await lockIp(db, hashedIp);
  await lockEmail(db, email);

  if (hashedIp) {
    const recentIp = await db.one<{ count: number }>(
      `select count(*)::int as count from auth.email_tokens
       where request_ip_hash = $1 and created_at > now() - interval '1 hour'`,
      [hashedIp],
    );
    if (recentIp && recentIp.count >= maxEmailsPerIpPerHour()) {
      return { kind: "rate-limited" };
    }
  }

  const recent = await db.one<{ count: number; last_seconds: number | null }>(
    `select count(*)::int as count, extract(epoch from now() - max(created_at))::float8 as last_seconds
     from auth.email_tokens where email = $1 and created_at > now() - interval '1 hour'`, [email]);
  if (recent && (recent.count >= MAX_EMAILS_PER_HOUR || (recent.last_seconds !== null && recent.last_seconds < emailCooldownSeconds()))) {
    return { kind: "rate-limited" };
  }
  // Thư mới thay thư cũ: mã/link trước đó hết hiệu lực.
  await db.query("update auth.email_tokens set consumed_at = now() where email = $1 and consumed_at is null", [email]);
  await db.query("delete from auth.email_tokens where created_at < now() - interval '1 day'");
  const code = generateCode(), linkToken = randomToken();
  const row = await db.one<{ id: string }>(
    `insert into auth.email_tokens (email, code_hash, link_hash, expires_at, request_ip_hash)
     values ($1, $2, $3, now() + make_interval(secs => $4), $5) returning id`,
    [email, codeHash(email, code), linkHash(linkToken), EMAIL_TOKEN_TTL_SECONDS, hashedIp]);
  return { kind: "ok", id: row!.id, code, linkToken };
}

/** Gửi thư lỗi: bỏ token vừa tạo để người dùng thử lại ngay không bị tính giới hạn. */
export async function discardEmailToken(db: Db, id: string): Promise<void> {
  await db.query("delete from auth.email_tokens where id = $1", [id]);
}

/** Tạo (hoặc cập nhật) tài khoản theo email đã xác minh và ghi danh tính đăng nhập. */
export async function upsertVerifiedUser(db: Db, email: string, provider: "email" | "google", providerUserId?: string): Promise<AuthUser> {
  const user = await db.one<AuthUser>(
    `insert into auth.users (email, email_confirmed_at, last_sign_in_at) values ($1, now(), now())
     on conflict (email) do update set email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()), last_sign_in_at = now()
     returning id, email`, [email]);
  await db.query(
    `insert into auth.identities (user_id, provider, provider_user_id, email, last_sign_in_at) values ($1, $2, $3, $4, now())
     on conflict (provider, provider_user_id) do update set last_sign_in_at = now(), email = excluded.email`,
    [user!.id, provider, providerUserId ?? user!.id, email]);
  return user!;
}

export async function verifyEmailCode(db: Db, email: string, code: string): Promise<AuthUser | null> {
  await lockEmail(db, email);
  const token = await db.one<{ id: string; code_hash: string; attempts: number }>(
    `select id, code_hash, attempts from auth.email_tokens
     where email = $1 and consumed_at is null and expires_at > now() order by created_at desc limit 1`, [email]);
  if (!token || token.attempts >= MAX_CODE_ATTEMPTS) return null;
  if (!safeEqualHex(token.code_hash, codeHash(email, code))) {
    await db.query("update auth.email_tokens set attempts = attempts + 1 where id = $1", [token.id]);
    return null;
  }
  await db.query("update auth.email_tokens set consumed_at = now() where id = $1", [token.id]);
  return upsertVerifiedUser(db, email, "email");
}

export async function verifyEmailLink(db: Db, linkToken: string): Promise<AuthUser | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(linkToken)) return null;
  const token = await db.one<{ email: string }>(
    `update auth.email_tokens set consumed_at = now()
     where link_hash = $1 and consumed_at is null and expires_at > now() returning email`, [linkHash(linkToken)]);
  return token ? upsertVerifiedUser(db, token.email, "email") : null;
}

/** Google: tìm theo danh tính Google; chưa có thì gộp vào tài khoản cùng email (Google đã xác minh email). */
export async function upsertGoogleUser(db: Db, profile: { sub: string; email: string; emailVerified: boolean }): Promise<AuthUser | null> {
  const linked = await db.one<AuthUser>(
    `select u.id, u.email from auth.identities i join auth.users u on u.id = i.user_id
     where i.provider = 'google' and i.provider_user_id = $1`, [profile.sub]);
  if (linked) {
    await db.query("update auth.users set last_sign_in_at = now() where id = $1", [linked.id]);
    await db.query("update auth.identities set last_sign_in_at = now() where provider = 'google' and provider_user_id = $1", [profile.sub]);
    return linked;
  }
  if (!profile.emailVerified) return null;
  return upsertVerifiedUser(db, profile.email, "google", profile.sub);
}

export async function createSession(db: Db, userId: string, userAgent: string | null): Promise<string> {
  const token = randomToken();
  await db.query("delete from auth.sessions where expires_at < now()");
  await db.query(
    `insert into auth.sessions (user_id, token_hash, expires_at, user_agent)
     values ($1, $2, now() + make_interval(secs => $3), $4)`,
    [userId, sha256Hex(token), SESSION_TTL_SECONDS, userAgent?.slice(0, 512) ?? null]);
  return token;
}

/** Đọc phiên từ token cookie; còn hạn thì gia hạn trượt (tối đa mỗi ngày một lần). */
export async function readSession(db: Db, token: string): Promise<SessionUser | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const row = await db.one<{ id: string; session_id: string; email: string; is_admin: boolean; idle_seconds: number }>(
    `select u.id, s.id as session_id, u.email,
       exists (select 1 from public.admin_user a where a.user_id = u.id) as is_admin,
       extract(epoch from now() - s.last_seen_at)::float8 as idle_seconds
     from auth.sessions s join auth.users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`, [sha256Hex(token)]);
  if (!row) return null;
  if (row.idle_seconds > SESSION_TOUCH_SECONDS) {
    await db.query("update auth.sessions set last_seen_at = now(), expires_at = now() + make_interval(secs => $2) where id = $1",
      [row.session_id, SESSION_TTL_SECONDS]);
  }
  return { id: row.id, email: row.email, isAdmin: row.is_admin === true };
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.query("delete from auth.sessions where token_hash = $1", [sha256Hex(token)]);
}
