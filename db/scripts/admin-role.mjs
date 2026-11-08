// Cấp/thu quyền admin theo email: npm run admin:grant -- <email> [--note <chữ>] · npm run admin:revoke -- <email>
import { connect } from "./lib.mjs";

const [action, rawEmail, ...rest] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();
if ((action !== "grant" && action !== "revoke") || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (rest.length !== 0 && (rest.length !== 2 || rest[0] !== "--note"))) {
  console.error("Cách dùng: node db/scripts/admin-role.mjs <grant|revoke> <email> [--note <chữ>]");
  process.exit(2);
}

let client;
try {
  client = await connect();
  const user = (await client.query("select id from auth.users where email = $1", [email])).rows[0];
  if (!user) {
    console.error(`Chưa có tài khoản ${email}. Đăng nhập một lần ở /login rồi chạy lại.`);
    process.exitCode = 1;
  } else if (action === "grant") {
    await client.query(
      "insert into public.admin_user (user_id, note) values ($1, $2) on conflict (user_id) do update set note = excluded.note",
      [user.id, rest[1] ?? null]);
    console.log(`Đã cấp quyền admin cho ${email}.`);
  } else {
    const { rowCount } = await client.query("delete from public.admin_user where user_id = $1", [user.id]);
    console.log(rowCount ? `Đã thu quyền admin của ${email}.` : `${email} vốn không phải admin.`);
  }
} catch (error) {
  console.error(error?.message ?? String(error));
  process.exitCode = 1;
} finally {
  await client?.end();
}
