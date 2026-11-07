import pg from "pg";

// Truy cập DB cho e2e bằng DATABASE_URL (owner, bỏ qua RLS) — chỉ để chuẩn bị/kiểm dữ liệu test.
export async function withDb<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL || "postgres://noidi:noidi@127.0.0.1:55432/noidi" });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export async function userIdByEmail(email: string): Promise<string> {
  const row = await withDb(async (client) => (await client.query<{ id: string }>("select id from auth.users where email = $1", [email.toLowerCase()])).rows[0]);
  if (!row) throw new Error(`Không có người dùng ${email}`);
  return row.id;
}
