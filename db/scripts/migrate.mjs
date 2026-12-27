// Áp migration còn thiếu trong db/migrations lên DATABASE_URL (mặc định Postgres local của compose.yaml).
// --status (hoặc --dry-run): chỉ liệt kê migration đã áp/chờ áp, không ghi gì vào DB.
import { connect, databaseUrl, listMigrationStatus, main, migrate, redact } from "./lib.mjs";

const dryRun = process.argv.includes("--status") || process.argv.includes("--dry-run");

await main(async () => {
  console.log(`Mục tiêu: ${redact(databaseUrl())}`);
  const client = await connect();
  try {
    if (dryRun) {
      const { applied, pending, unknown } = await listMigrationStatus(client);
      console.log(`Đã áp: ${applied.length} · Chờ áp: ${pending.length}`);
      if (pending.length) for (const name of pending) console.log(`  - ${name}`);
      if (unknown.length) {
        console.log(`CẢNH BÁO  DB có ${unknown.length} migration không có trong nhánh hiện tại: ${unknown.join(", ")}`);
      }
      if (!pending.length && !unknown.length) console.log("ĐẠT  DB đã ở migration mới nhất");
      return;
    }
    const count = await migrate(client);
    console.log(count ? `ĐẠT  đã áp ${count} migration` : "ĐẠT  DB đã ở migration mới nhất");
  } finally {
    await client.end();
  }
});
