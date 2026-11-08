// Áp migration còn thiếu trong db/migrations lên DATABASE_URL (mặc định Postgres local của compose.yaml).
import { connect, main, migrate } from "./lib.mjs";

await main(async () => {
  const client = await connect();
  try {
    const count = await migrate(client);
    console.log(count ? `ĐẠT  đã áp ${count} migration` : "ĐẠT  DB đã ở migration mới nhất");
  } finally {
    await client.end();
  }
});
