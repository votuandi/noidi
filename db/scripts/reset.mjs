// Dựng lại DB local từ đầu: xóa schema, áp migration, nạp db/seed.sql, chép media seed vào kho local.
// Chỉ chạy với Postgres trên máy này; DB khác phải thêm --allow-remote (cẩn thận: mất hết dữ liệu).
import fs from "node:fs";
import { connect, databaseUrl, dropAppSchemas, main, migrate, redact, SEED_SQL } from "./lib.mjs";
import { seedStorage } from "./seed-storage.mjs";

await main(async () => {
  const url = databaseUrl();
  const host = new URL(url).hostname;
  if (!["127.0.0.1", "localhost", "::1"].includes(host) && !process.argv.includes("--allow-remote")) {
    throw new Error(`từ chối xóa DB không ở máy này (${redact(url)}); thêm --allow-remote nếu thật sự muốn`);
  }
  const client = await connect(url);
  try {
    await dropAppSchemas(client);
    await migrate(client);
    await client.query(fs.readFileSync(SEED_SQL, "utf8"));
    console.log("ĐẠT  nạp db/seed.sql");
  } finally {
    await client.end();
  }
  await seedStorage();
});
