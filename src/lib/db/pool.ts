import { Pool, types as pgTypes, type CustomTypesConfig, type PoolClient, type QueryResultRow } from "pg";

/**
 * Kết nối Postgres dùng chung cho server và test tích hợp (không import "server-only" để vitest dùng được).
 * Code trong app import từ "@/lib/db" (có chặn import ở client).
 */

// Giữ dạng dữ liệu giống trước (PostgREST): numeric/bigint → number, thời gian → chuỗi ISO, date → "YYYY-MM-DD".
const parseTimestamp = pgTypes.getTypeParser(pgTypes.builtins.TIMESTAMPTZ);
const OVERRIDES: Record<number, (value: string) => unknown> = {
  [pgTypes.builtins.NUMERIC]: Number,
  [pgTypes.builtins.INT8]: Number,
  [pgTypes.builtins.TIMESTAMPTZ]: (value) => (parseTimestamp(value) as Date).toISOString(),
  [pgTypes.builtins.DATE]: (value) => value,
};
export const typeParsers: CustomTypesConfig = {
  getTypeParser: ((oid: number, format?: "text" | "binary") =>
    (format !== "binary" && OVERRIDES[oid]) || pgTypes.getTypeParser(oid, format)) as CustomTypesConfig["getTypeParser"],
};

export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Thiếu DATABASE_URL (xem .env.example)");
  return url;
}

const globalForDb = globalThis as typeof globalThis & { __noidiPool?: Pool };

/** Một pool cho cả tiến trình; giữ qua HMR của `next dev` để không rò kết nối. */
export function getPool(): Pool {
  if (!globalForDb.__noidiPool) {
    const pool = new Pool({
      connectionString: databaseUrl(),
      max: Number(process.env.DATABASE_POOL_MAX) || 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      types: typeParsers,
    });
    // Lỗi kết nối rảnh (DB khởi động lại) không được làm sập tiến trình.
    pool.on("error", () => {});
    globalForDb.__noidiPool = pool;
  }
  return globalForDb.__noidiPool;
}

export type Queryable = Pick<PoolClient, "query">;
export type Db = {
  query<R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<R[]>;
  one<R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<R | null>;
};

function wrap(client: Queryable): Db {
  return {
    async query<R extends QueryResultRow>(text: string, values?: unknown[]): Promise<R[]> {
      return (await client.query<R>(text, values)).rows;
    },
    async one<R extends QueryResultRow>(text: string, values?: unknown[]): Promise<R | null> {
      const rows: R[] = (await client.query<R>(text, values)).rows;
      return rows[0] ?? null;
    },
  };
}

async function transaction<T>(pool: Pool, setup: (client: PoolClient) => Promise<void>, fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await setup(client);
    const result = await fn(wrap(client));
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export type DbUser = { id: string; email?: string | null };

/**
 * Chạy `fn` trong một transaction với role `noidi_app` (RLS bật) thay mặt `user`; null = khách chưa đăng nhập.
 * Mọi truy vấn dữ liệu của người học/admin đi qua hàm này, không dùng `system`.
 */
export function withUserOn<T>(pool: Pool, user: DbUser | null, fn: (db: Db) => Promise<T>): Promise<T> {
  return transaction(pool, async (client) => {
    await client.query("set local role noidi_app");
    await client.query("select set_config('app.user_id', $1, true), set_config('app.user_email', $2, true)", [user?.id ?? "", user?.email ?? ""]);
  }, fn);
}

/** Quyền owner (bỏ qua RLS) — chỉ cho đăng nhập/phiên, script và việc hệ thống ở server. */
export function systemOn<T>(pool: Pool, fn: (db: Db) => Promise<T>): Promise<T> {
  return transaction(pool, async () => {}, fn);
}

export const withUser = <T>(user: DbUser | null, fn: (db: Db) => Promise<T>) => withUserOn(getPool(), user, fn);
export const system = <T>(fn: (db: Db) => Promise<T>) => systemOn(getPool(), fn);

/** Lỗi Postgres có mã SQLSTATE (42501 quyền, P0001 nghiệp vụ, 23514 CHECK…). */
export function pgError(error: unknown): { code?: string; message?: string } {
  if (error && typeof error === "object") {
    const { code, message } = error as { code?: unknown; message?: unknown };
    return { code: typeof code === "string" ? code : undefined, message: typeof message === "string" ? message : undefined };
  }
  return {};
}
