// Test tích hợp với Postgres thật (npm run db:check; cần npm run db:start). Bỏ qua khi không có NOIDI_DB_TESTS=1.
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { systemOn, typeParsers, withUserOn } from "../db/pool";
import {
  MAX_CODE_ATTEMPTS, createSession, deleteSession, discardEmailToken, issueEmailToken, readSession, upsertGoogleUser, verifyEmailCode, verifyEmailLink,
} from "./store";

const enabled = process.env.NOIDI_DB_TESTS === "1";

describe.skipIf(!enabled)("auth store (Postgres)", () => {
  let pool: Pool;
  const prefix = `dbtest-${Date.now()}`;
  const email = (tag: string) => `${prefix}-${tag}@test.local`;
  const system = <T,>(fn: Parameters<typeof systemOn<T>>[1]) => systemOn(pool, fn);

  beforeAll(() => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL || "postgres://noidi:noidi@127.0.0.1:55432/noidi", types: typeParsers });
  });
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "db-test-secret-db-test-secret-db-test");
    vi.stubEnv("AUTH_EMAIL_COOLDOWN_SECONDS", "0");
  });
  afterAll(async () => {
    await pool.query("delete from auth.users where email like $1", [`${prefix}-%`]);
    await pool.query("delete from auth.email_tokens where email like $1", [`${prefix}-%`]);
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("mã đúng tạo tài khoản + profile; đăng nhập lại giữ nguyên tài khoản", async () => {
    const address = email("code");
    const issued = await system((db) => issueEmailToken(db, address));
    if (issued.kind !== "ok") throw new Error("rate-limited");
    const user = await system((db) => verifyEmailCode(db, address, issued.code));
    expect(user).toMatchObject({ email: address });
    expect(await system((db) => verifyEmailCode(db, address, issued.code))).toBeNull();
    const profile = await pool.query("select count(*)::int as n from public.profile where user_id = $1", [user!.id]);
    expect(profile.rows[0].n).toBe(1);
    const again = await system((db) => issueEmailToken(db, address));
    if (again.kind !== "ok") throw new Error("rate-limited");
    expect(await system((db) => verifyEmailCode(db, address, again.code))).toEqual(user);
  });

  it("khóa mã sau nhiều lần sai; thư mới làm mã cũ hết hiệu lực", async () => {
    const address = email("attempts");
    const first = await system((db) => issueEmailToken(db, address));
    const second = await system((db) => issueEmailToken(db, address));
    if (first.kind !== "ok" || second.kind !== "ok") throw new Error("rate-limited");
    if (first.code !== second.code) expect(await system((db) => verifyEmailCode(db, address, first.code))).toBeNull();
    const wrong = second.code === "000000" ? "000001" : "000000";
    for (let i = 0; i < MAX_CODE_ATTEMPTS; i++) expect(await system((db) => verifyEmailCode(db, address, wrong))).toBeNull();
    expect(await system((db) => verifyEmailCode(db, address, second.code))).toBeNull();
  });

  it("giới hạn tần suất gửi thư", async () => {
    vi.stubEnv("AUTH_EMAIL_COOLDOWN_SECONDS", "60");
    const address = email("cooldown");
    expect((await system((db) => issueEmailToken(db, address))).kind).toBe("ok");
    expect((await system((db) => issueEmailToken(db, address))).kind).toBe("rate-limited");
  });

  it("giới hạn gửi thư theo IP, hoàn lại hạn mức khi discard và không lưu IP thô", async () => {
    vi.stubEnv("AUTH_EMAIL_IP_MAX_PER_HOUR", "2");
    const ipA = `203.0.113.${Date.now() % 200}`;
    const ipB = `198.51.100.${Date.now() % 200}`;
    const first = await system((db) => issueEmailToken(db, email("ip-1"), ipA));
    const second = await system((db) => issueEmailToken(db, email("ip-2"), ipA));
    expect(first.kind).toBe("ok");
    expect(second.kind).toBe("ok");
    expect((await system((db) => issueEmailToken(db, email("ip-3"), ipA))).kind).toBe("rate-limited");
    expect((await system((db) => issueEmailToken(db, email("ip-other"), ipB))).kind).toBe("ok");

    if (second.kind !== "ok") throw new Error("expected ok");
    const stored = await pool.query<{ request_ip_hash: string | null }>(
      "select request_ip_hash from auth.email_tokens where id = $1",
      [second.id],
    );
    expect(stored.rows[0]?.request_ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.rows[0]?.request_ip_hash).not.toBe(ipA);

    await system((db) => discardEmailToken(db, second.id));
    expect((await system((db) => issueEmailToken(db, email("ip-3"), ipA))).kind).toBe("ok");
  });

  it("link dùng được đúng một lần", async () => {
    const address = email("link");
    const issued = await system((db) => issueEmailToken(db, address));
    if (issued.kind !== "ok") throw new Error("rate-limited");
    expect(await system((db) => verifyEmailLink(db, issued.linkToken))).toMatchObject({ email: address });
    expect(await system((db) => verifyEmailLink(db, issued.linkToken))).toBeNull();
    expect(await system((db) => verifyEmailLink(db, "x".repeat(43)))).toBeNull();
  });

  it("phiên: tạo, đọc kèm quyền admin, hết hạn và xóa", async () => {
    const address = email("session");
    const issued = await system((db) => issueEmailToken(db, address));
    if (issued.kind !== "ok") throw new Error("rate-limited");
    const user = (await system((db) => verifyEmailCode(db, address, issued.code)))!;
    const token = await system((db) => createSession(db, user.id, "vitest"));
    expect(await system((db) => readSession(db, token))).toEqual({ id: user.id, email: address, isAdmin: false });
    await pool.query("insert into public.admin_user (user_id) values ($1)", [user.id]);
    expect(await system((db) => readSession(db, token))).toMatchObject({ isAdmin: true });
    await pool.query("update auth.sessions set expires_at = now() - interval '1 second' where user_id = $1", [user.id]);
    expect(await system((db) => readSession(db, token))).toBeNull();
    const fresh = await system((db) => createSession(db, user.id, null));
    await system((db) => deleteSession(db, fresh));
    expect(await system((db) => readSession(db, fresh))).toBeNull();
  });

  it("Google gộp vào tài khoản cùng email, từ chối email chưa xác minh", async () => {
    const address = email("google");
    expect(await system((db) => upsertGoogleUser(db, { sub: `${prefix}-g0`, email: address, emailVerified: false }))).toBeNull();
    const issued = await system((db) => issueEmailToken(db, address));
    if (issued.kind !== "ok") throw new Error("rate-limited");
    const user = (await system((db) => verifyEmailCode(db, address, issued.code)))!;
    expect(await system((db) => upsertGoogleUser(db, { sub: `${prefix}-g1`, email: address, emailVerified: true }))).toEqual(user);
    // Lần sau tìm theo danh tính Google, kể cả khi Google báo email khác.
    expect(await system((db) => upsertGoogleUser(db, { sub: `${prefix}-g1`, email: email("renamed"), emailVerified: true }))).toEqual(user);
  });

  it("withUser áp RLS: chỉ thấy dữ liệu của mình; khách không thấy gì; không đọc schema auth", async () => {
    const a = email("rls-a"), b = email("rls-b");
    const users = await pool.query<{ id: string; email: string }>(
      "insert into auth.users (email) values ($1), ($2) returning id, email", [a, b]);
    const [userA] = users.rows;
    const own = await withUserOn(pool, userA, (db) => db.query<{ user_id: string }>(
      "select user_id from public.profile where user_id = any($1::uuid[])", [users.rows.map((u) => u.id)]));
    expect(own).toEqual([{ user_id: userA.id }]);
    expect(await withUserOn(pool, null, (db) => db.query("select 1 from public.profile"))).toEqual([]);
    await expect(withUserOn(pool, userA, (db) => db.query("select 1 from auth.sessions"))).rejects.toMatchObject({ code: "42501" });
    expect(await withUserOn(pool, userA, (db) => db.one<{ admin: boolean }>("select public.is_admin() as admin"))).toEqual({ admin: false });
    // Biến phiên không rò sang transaction sau trên cùng kết nối.
    const after = await systemOn(pool, (db) => db.one<{ uid: string | null }>("select current_setting('app.user_id', true) as uid"));
    expect(after?.uid ?? "").not.toBe(userA.id);
  });
});
