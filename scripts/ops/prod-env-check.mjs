// Kiểm tra biến môi trường production trước khi triển khai. Chỉ đọc process.env, không nạp .env.local, không in giá trị.
import { validateProductionEnv } from "../../src/lib/ops/prod-env.mjs";

const { ok, errors, warnings } = validateProductionEnv(process.env);
for (const error of errors) console.error(`LỖI  ${error}`);
for (const warning of warnings) console.log(`CẢNH BÁO  ${warning}`);
if (ok) console.log("ĐẠT  biến môi trường production hợp lệ");
process.exit(ok ? 0 : 1);
