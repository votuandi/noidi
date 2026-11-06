import { createClient } from "@supabase/supabase-js";

const [action, rawEmail, ...rest] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();
if ((action !== "grant" && action !== "revoke") || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (rest.length !== 0 && (rest.length !== 2 || rest[0] !== "--note"))) {
  console.error("Cách dùng: node supabase/scripts/admin-role.mjs <grant|revoke> <email> [--note <chữ>]");
  process.exit(2);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SECRET_KEY (xem .env.example)");
  process.exit(1);
}

try {
  const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  let user;
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    user = data.users.find((candidate) => candidate.email?.toLowerCase() === email);
    if (user || data.users.length < 200) break;
  }
  if (!user) {
    console.error(`Chưa có tài khoản ${email}. Đăng nhập một lần ở /login rồi chạy lại.`);
    process.exit(1);
  }
  if (action === "grant") {
    const { error } = await client.from("admin_user").upsert({ user_id: user.id, note: rest[1] ?? null });
    if (error) throw error;
    console.log(`Đã cấp quyền admin cho ${email}.`);
  } else {
    const { data, error } = await client.from("admin_user").delete().eq("user_id", user.id).select("user_id");
    if (error) throw error;
    console.log(data.length ? `Đã thu quyền admin của ${email}.` : `${email} vốn không phải admin.`);
  }
} catch (error) {
  console.error(error?.message ?? String(error));
  process.exit(1);
}
