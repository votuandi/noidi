import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ROOT } from "./lib.mjs";

try {
  let output;
  try {
    output = execFileSync(process.execPath, [path.join(ROOT, "node_modules/supabase/dist/supabase.js"), "gen", "types", "typescript", "--local"], {
      cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024,
    });
  } catch (error) {
    const detail = String(error.stderr ?? "").trim().split("\n").slice(-5).join("\n");
    throw new Error(`không sinh được kiểu: Supabase local chưa chạy? — chạy npm run db:start${detail ? `\n${detail}` : ""}`);
  }
  const banner = "// Sinh tự động bởi `npm run db:types` (supabase gen types typescript --local) — không sửa tay.\n// CI so file này với DB dựng từ supabase/migrations; lệch thì chạy lại lệnh trên.\n";
  const expected = banner + output.replace(/\r\n/g, "\n").trimEnd() + "\n";
  const target = path.join(ROOT, "src/lib/supabase/database.types.ts");
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(target) || fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n") !== expected) {
      throw new Error("src/lib/supabase/database.types.ts lệch với migration — chạy npm run db:types");
    }
    console.log("ĐẠT  kiểu DB khớp migration");
  } else {
    fs.writeFileSync(target, expected);
    console.log("ĐẠT  đã ghi src/lib/supabase/database.types.ts");
  }
} catch (error) {
  console.error(`LỖI  ${error.message}`);
  process.exit(1);
}
