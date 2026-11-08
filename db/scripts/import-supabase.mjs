// Chuyển dữ liệu từ Supabase (local) sang Postgres tự quản lý — chạy một lần khi đổi nền tảng (ADR 0003).
//
//   node --env-file-if-exists=.env.local db/scripts/import-supabase.mjs [--replace] [--skip-storage]
//
// Nguồn: SUPABASE_DB_URL (mặc định Postgres của `supabase start`: postgres://postgres:postgres@127.0.0.1:54322/postgres)
//        SUPABASE_URL (mặc định http://127.0.0.1:54321) để tải file Storage; bucket riêng tư cần SUPABASE_SECRET_KEY.
// Đích:  DATABASE_URL (đã áp migration); file vào STORAGE_DIR (mặc định .storage/).
//
// Thời gian đọc dạng text để giữ đủ micro giây. Giữ nguyên mọi id (user, bài, lượt làm…). Không chuyển phiên đăng nhập: người dùng đăng nhập lại một lần.
// Đích đã có dữ liệu thì phải thêm --replace (xóa sạch tài khoản và dữ liệu app ở đích rồi chép lại).
import { connect, main, migrate, putLocalObject, redact } from "./lib.mjs";

const SOURCE_URL = process.env.SUPABASE_DB_URL || "postgres://postgres:postgres@127.0.0.1:54322/postgres";
const STORAGE_URL = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321").replace(/\/$/, "");

// Thứ tự theo khóa ngoại.
const TABLES = [
  "lesson", "lesson_content", "profile", "admin_user", "lesson_progress", "test_attempt", "summary_attempt",
  "speech_attempt", "phoneme_stat", "vocab_item", "daily_activity", "vn_error_rule", "score_report",
  "lesson_review", "lesson_status_event",
];

async function count(client, table) {
  return (await client.query(`select count(*)::int as n from ${table}`)).rows[0].n;
}

await main(async () => {
  const replace = process.argv.includes("--replace");
  const source = await connect(SOURCE_URL);
  const target = await connect();
  const report = [];
  try {
    await migrate(target, { log: () => {} });
    const existing = await count(target, "auth.users");
    if (existing && !replace) throw new Error(`đích đã có ${existing} tài khoản — thêm --replace để xóa và chép lại`);

    const users = (await source.query(`
      select id, lower(email) as email, email_confirmed_at::text, last_sign_in_at::text, created_at::text, coalesce(updated_at, created_at)::text as updated_at
      from auth.users where deleted_at is null order by created_at`)).rows;
    const missing = users.filter((user) => !user.email);
    if (missing.length) throw new Error(`${missing.length} tài khoản không có email (${missing.map((u) => u.id).join(", ")}) — chưa hỗ trợ`);
    const identities = (await source.query(`
      select user_id, provider, provider_id, lower(coalesce(email, identity_data ->> 'email')) as email, created_at::text, last_sign_in_at::text
      from auth.identities`)).rows;
    const unsupported = identities.filter((identity) => !["email", "google"].includes(identity.provider));
    if (unsupported.length) throw new Error(`danh tính chưa hỗ trợ: ${[...new Set(unsupported.map((i) => i.provider))].join(", ")}`);

    await target.query("begin");
    try {
      await target.query("truncate auth.users, auth.sessions, auth.email_tokens, public.lesson, public.vn_error_rule cascade");
      // Profile chép nguyên từ nguồn, nên tắt trigger tự tạo profile trong lúc chép (DDL nằm trong transaction).
      await target.query("alter table auth.users disable trigger on_auth_user_created");
      await target.query(`insert into auth.users (id, email, email_confirmed_at, last_sign_in_at, created_at, updated_at)
        select id, email, email_confirmed_at, last_sign_in_at, created_at, updated_at
        from json_populate_recordset(null::auth.users, $1)`, [JSON.stringify(users)]);
      await target.query(`insert into auth.identities (user_id, provider, provider_user_id, email, created_at, last_sign_in_at)
        select (r ->> 'user_id')::uuid, r ->> 'provider', r ->> 'provider_id', r ->> 'email',
          coalesce((r ->> 'created_at')::timestamptz, now()), (r ->> 'last_sign_in_at')::timestamptz
        from json_array_elements($1::json) r`, [JSON.stringify(identities)]);
      report.push(["auth.users", users.length, await count(target, "auth.users")]);
      report.push(["auth.identities", identities.length, await count(target, "auth.identities")]);
      for (const table of TABLES) {
        const rows = (await source.query(`select row_to_json(t) as r from public.${table} t`)).rows.map((row) => row.r);
        const overriding = table === "lesson_status_event" ? "overriding system value" : "";
        if (rows.length) {
          await target.query(`insert into public.${table} ${overriding} select * from json_populate_recordset(null::public.${table}, $1)`, [JSON.stringify(rows)]);
        }
        report.push([`public.${table}`, rows.length, await count(target, `public.${table}`)]);
      }
      await target.query(`select setval(pg_get_serial_sequence('public.lesson_status_event', 'id'), coalesce(max(id), 1), max(id) is not null)
        from public.lesson_status_event`);
      await target.query("alter table auth.users enable trigger on_auth_user_created");
      const mismatched = report.filter(([, from, to]) => from !== to);
      if (mismatched.length) throw new Error(`số dòng lệch: ${mismatched.map(([name]) => name).join(", ")}`);
      await target.query("commit");
    } catch (error) {
      await target.query("rollback").catch(() => {});
      throw error;
    }

    let objects = [];
    if (!process.argv.includes("--skip-storage")) {
      objects = (await source.query(`select o.bucket_id, o.name, (o.metadata ->> 'size')::bigint as size, b.public
        from storage.objects o join storage.buckets b on b.id = o.bucket_id order by o.bucket_id, o.name`)).rows;
      for (const object of objects) {
        if (!["lessons", "recordings"].includes(object.bucket_id)) throw new Error(`bucket lạ: ${object.bucket_id}`);
        const encoded = object.name.split("/").map(encodeURIComponent).join("/");
        const secret = process.env.SUPABASE_SECRET_KEY;
        if (!object.public && !secret) throw new Error(`cần SUPABASE_SECRET_KEY để tải ${object.bucket_id}/${object.name}`);
        const response = await fetch(object.public
          ? `${STORAGE_URL}/storage/v1/object/public/${object.bucket_id}/${encoded}`
          : `${STORAGE_URL}/storage/v1/object/${object.bucket_id}/${encoded}`,
        object.public ? {} : { headers: { apikey: secret, Authorization: `Bearer ${secret}` } });
        if (!response.ok) throw new Error(`${object.bucket_id}/${object.name}: HTTP ${response.status}`);
        const data = Buffer.from(await response.arrayBuffer());
        if (object.size !== null && Number(object.size) !== data.length) throw new Error(`${object.bucket_id}/${object.name}: kích thước lệch`);
        putLocalObject(object.bucket_id, object.name, data);
      }
    }

    console.log(`Nguồn: ${redact(SOURCE_URL)}`);
    console.log("Bảng                         nguồn  đích");
    for (const [name, from, to] of report) console.log(`${name.padEnd(28)} ${String(from).padStart(5)} ${String(to).padStart(5)}`);
    console.log(`ĐẠT  chép ${report.length} bảng, ${objects.length} file Storage. Phiên đăng nhập cũ không chuyển: người dùng đăng nhập lại.`);
  } finally {
    await source.end();
    await target.end();
  }
});
