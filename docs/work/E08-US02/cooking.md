---
id: E08-US02
status: implemented
implementer: codex
updated: 2026-12-27
pr: https://github.com/votuandi/noidi/pull/56
---

# Cooking · E08-US02 · Triển khai production và quay về bản trước

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Thêm endpoint `GET /api/health` (`src/app/api/health/route.ts`) kiểm tra kết nối Postgres (`SELECT 1`), trả `200`/`503` kèm `{ ok, db, env, release }` (`Cache-Control: no-store`), không lộ chi tiết lỗi hay bí mật + unit test.
- Thêm bộ kiểm tra biến môi trường production `src/lib/ops/prod-env.mjs` (+ `src/lib/ops/prod-env.d.ts`), CLI `scripts/ops/prod-env-check.mjs` (`npm run ops:check-env`), và unit test `src/lib/ops/prod-env.test.ts`.
- Mở rộng `db/scripts/lib.mjs` thêm `listMigrationStatus(client)` (chỉ đọc, không tạo schema/bảng) và `db/scripts/migrate.mjs` hỗ trợ `--status` / `--dry-run` (`npm run db:migrate:status`), kèm unit test `src/lib/ops/migrate-status.test.ts`.
- Cập nhật `README.md` (mục **Môi trường production** đầy đủ 6 phần: biến môi trường, sao lưu/khôi phục DB, quy trình migration, Instant Rollback, đưa bài lên production, đánh giá gói beta) và `docs/context/architecture.md`.

**Không làm:**
- Không thêm gói npm/pip mới.
- Không thêm bảng DB hay migration mới.
- Không sửa `.github/workflows/ci.yml` để chạy migration production hay lưu token Vercel.
- Không sửa các file không liên quan trong working tree (ví dụ `.agents/plugins/noidi/scripts/*`, `.claude/settings.json`).

## 2. Chuẩn bị (điều phối viên làm trước)

Không có gói npm/pip mới và không thêm biến môi trường mới vào `.env.example` (mọi biến cần thiết đã có sẵn trong `.env.example`).

### Sự thật đã kiểm

- `vitest.config.mts`: Vitest chỉ chạy `["src/**/*.test.{ts,tsx}", "packages/**/*.test.{ts,tsx}"]`.
- `next.config.ts`: bật `cacheComponents: true` và gắn sẵn `NEXT_PUBLIC_APP_RELEASE` (`<version>+<sha>`) và `NEXT_PUBLIC_APP_ENV`. Route GET không muốn bị dựng tĩnh lúc build cần đọc `request.headers` trước khi return (xem mẫu `src/app/api/cron/cleanup-recordings/route.ts`).
- `src/lib/db/index.ts`: export `getPool` (`import { getPool } from "@/lib/db"`).
- `vercel.json`: có cron `/api/cron/send-reminders` (`*/5 * * * *`) và `/api/cron/cleanup-recordings` (`0 19 * * *`).
- `db/scripts/lib.mjs`: đã có `connect`, `databaseUrl`, `listMigrations`, `main`, `migrate`, `redact`.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/app/api/health/route.ts` | tạo | Endpoint `GET /api/health` kiểm tra DB và trả `env`/`release` | 1 |
| `src/app/api/health/route.test.ts` | tạo | Unit test `/api/health` (200, 503, không lộ lỗi/bí mật, header `no-store`) | 1 |
| `src/lib/ops/prod-env.mjs` | tạo | Hàm thuần `validateProductionEnv` kiểm tra biến production (dùng chung cho CLI & test) | 2 |
| `src/lib/ops/prod-env.d.ts` | tạo | Khai báo kiểu TypeScript strict cho `prod-env.mjs` | 2 |
| `src/lib/ops/prod-env.test.ts` | tạo | Unit test toàn bộ ca fail-closed và cảnh báo của `validateProductionEnv` | 2 |
| `scripts/ops/prod-env-check.mjs` | tạo | CLI chạy `validateProductionEnv(process.env)` không in giá trị bí mật | 2 |
| `db/scripts/lib.mjs` | sửa | Thêm `listMigrationStatus(client)` chỉ đọc (không tạo schema/bảng) | 3 |
| `db/scripts/migrate.mjs` | sửa | Hỗ trợ `--status` / `--dry-run` in mục tiêu (redacted), đã áp và chờ áp | 3 |
| `src/lib/ops/migrate-status.test.ts` | tạo | Unit test `listMigrationStatus` (DB trống chưa có `meta`, DB đã áp 1 phần, DB mới nhất) | 3 |
| `package.json` | sửa | Thêm `"db:migrate:status"` và `"ops:check-env"` | 2, 3 |
| `README.md` | sửa | Bổ sung mục **Môi trường production** và cập nhật bảng lệnh/mục CI | 4 |
| `docs/context/architecture.md` | sửa | Cập nhật trạng thái production (E08-US02), `/api/health`, `db:migrate:status`, `ops:check-env` | 4 |

## 4. Dữ liệu

Không có thay đổi schema hay migration mới.

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/health` | `GET` | Công khai (developer, uptime probe, xác minh deploy/rollback) | Không yêu cầu body/auth | `200`: `{ ok: true, db: "ok", env: string \| null, release: string \| null }`, header `Cache-Control: no-store` | `503`: `{ ok: false, db: "error", env: string \| null, release: string \| null }`, header `Cache-Control: no-store` (không lộ `error.message` hay chuỗi kết nối) |

## 6. UI spec

Không có màn hình UI mới.

## 7. Các bước thực hiện

### Bước 1 — Endpoint `GET /api/health` và unit test

- [x] Xong
- **File:** `src/app/api/health/route.ts` (tạo), `src/app/api/health/route.test.ts` (tạo)
- **Dùng:** `getPool` từ `@/lib/db` · **Tạo ra:** `export async function GET(request: Request): Promise<Response>`
- **Làm gì:**
  - Trong `src/app/api/health/route.ts`:
    - Đọc `request.headers.get("x-health-probe")` ngay đầu hàm (bỏ qua giá trị, chỉ để Next.js 16.4 `cacheComponents` không prerender route lúc build).
    - Chuẩn bị `env = process.env.NEXT_PUBLIC_APP_ENV?.trim() || null` và `release = process.env.NEXT_PUBLIC_APP_RELEASE?.trim() || null`.
    - Gọi `await getPool().query("select 1")`. Thành công → `Response.json({ ok: true, db: "ok", env, release }, { status: 200, headers: { "Cache-Control": "no-store" } })`.
    - Bắt mọi lỗi (`catch`) → trả `Response.json({ ok: false, db: "error", env, release }, { status: 503, headers: { "Cache-Control": "no-store" } })`. Không ghi/trả `error.message`, không trả stack trace.
  - Trong `src/app/api/health/route.test.ts`:
    - Mock `@/lib/db` (`vi.mock("@/lib/db", ...)`).
    - Test 1: DB `select 1` thành công → status `200`, `Cache-Control: no-store`, body `{ ok: true, db: "ok", env: "production", release: "0.1.0+abc1234" }`.
    - Test 2: DB ném lỗi chứa chuỗi nhạy cảm `password authentication failed for postgres://user:supersecret@prod.db/noidi` → status `503`, `Cache-Control: no-store`, body `{ ok: false, db: "error", env: ..., release: ... }`, và JSON body **không chứa** `"supersecret"`, `"password"`, `"prod.db"`.
    - Test 3: Khi `NEXT_PUBLIC_APP_ENV` và `NEXT_PUBLIC_APP_RELEASE` rỗng → `env: null, release: null`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/api/health/route.test.ts` → 3 test đạt.
- **AC:** 1, 4 (và Trọng tâm review #1, #4).

### Bước 2 — Bộ kiểm tra biến môi trường production (`ops:check-env`)

- [x] Xong
- **File:** `src/lib/ops/prod-env.mjs` (tạo), `src/lib/ops/prod-env.d.ts` (tạo), `src/lib/ops/prod-env.test.ts` (tạo), `scripts/ops/prod-env-check.mjs` (tạo), `package.json` (sửa)
- **Dùng:** Node built-in `URL` · **Tạo ra:** `export function validateProductionEnv(env): { ok: boolean; errors: string[]; warnings: string[] }`
- **Làm gì:**
  - Trong `src/lib/ops/prod-env.mjs`, implement `validateProductionEnv(env = {})`:
    - `errors: string[]`, `warnings: string[]`. **Không bao giờ** chèn giá trị thực của biến môi trường vào thông báo lỗi/cảnh báo (chỉ nêu tên biến và lý do).
    - Kiểm tra bắt buộc (fail-closed):
      1. `DATABASE_URL`: phải parse được bằng `new URL()`, protocol là `postgres:` hoặc `postgresql:`, hostname không thuộc `["localhost", "127.0.0.1", "::1"]`, và cả `hostname` lẫn `pathname` (chữ thường) không chứa `"staging"`.
      2. `STORAGE_DRIVER`: phải đúng `"s3"`.
      3. `S3_ENDPOINT`: phải parse được `new URL()`, protocol là `https:`, hostname không phải localhost/loopback.
      4. `S3_BUCKET`: không rỗng (sau `.trim()`), chữ thường không chứa `"staging"` và không chứa `"local"`.
      5. `S3_ACCESS_KEY_ID` và `S3_SECRET_ACCESS_KEY`: không rỗng và không bằng `"xxx"`.
      6. `APP_URL`: phải parse được `new URL()`, protocol là `https:`, không có `username`/`password`/`search`/`hash`, `pathname` là `"/"` hoặc `""`, hostname không phải `localhost`/`127.0.0.1`/`::1` và không kết thúc bằng `".vercel.app"` (phải là tên miền production).
      7. `AUTH_SECRET`: dài ≥ 32 ký tự (sau `.trim()`) và không bắt đầu bằng `"thay-bang-chuoi"`.
      8. `CRON_SECRET`: dài ≥ 16 ký tự (sau `.trim()`) và không bắt đầu bằng `"thay-bang-chuoi"`.
      9. `SMTP_URL`: parse được `new URL()`, protocol là `smtp:` hoặc `smtps:`, hostname không phải `localhost`/`127.0.0.1`/`::1`. Nếu protocol là `smtp:` (không TLS ngầm) → thêm 1 dòng vào `warnings`.
      10. `EMAIL_FROM`: không rỗng, chứa `"@"`, chữ thường không chứa `".local"`.
      11. Cấm cờ dev/fake/pipeline bật (`=== "1"`): duyệt danh sách `["NOIDI_ADMIN_PIPELINE", "NOIDI_LLM_FAKE", "NOIDI_TTS_FAKE", "NOIDI_SPEECH_FAKE", "NOIDI_ASR_FAKE", "NOIDI_LOOKUP_FAKE", "NOIDI_PUSH_FAKE"]`; bất kỳ biến nào có `env[name]?.trim() === "1"` → thêm lỗi `"<name> không được bật (1) trên production"`.
    - Cảnh báo (không làm `ok = false`):
      - Thiếu `NEXT_PUBLIC_SENTRY_DSN` → warning.
      - Thiếu `NEXT_PUBLIC_POSTHOG_KEY` → warning.
    - Trả `{ ok: errors.length === 0, errors, warnings }`.
  - Tạo `src/lib/ops/prod-env.d.ts` khai báo kiểu `ProdEnvCheckResult` và `export function validateProductionEnv(env?: Record<string, string | undefined>): ProdEnvCheckResult;`.
  - Tạo `scripts/ops/prod-env-check.mjs`: import `validateProductionEnv` từ `../../src/lib/ops/prod-env.mjs`, chạy với `process.env`; in từng lỗi (`LỖI  ...`) ra `stderr`, từng cảnh báo (`CẢNH BÁO  ...`) ra `stdout`; nếu `ok` in `ĐẠT  biến môi trường production hợp lệ` và `process.exit(0)`, ngược lại `process.exit(1)`.
  - Thêm `"ops:check-env": "node scripts/ops/prod-env-check.mjs"` vào `scripts` trong `package.json`. (Không dùng `--env-file-if-exists=.env.local` để tránh nhầm biến local thành production.)
  - Viết `src/lib/ops/prod-env.test.ts`:
    - Cấu hình production hợp lệ đầy đủ → `ok: true, errors: [], warnings: []`.
    - Thiếu từng nhóm biến bắt buộc (hoặc truyền `{}`) → `ok: false`, đủ lỗi.
    - `APP_URL` dùng `http://`, `localhost`, hoặc `https://noidi.vercel.app` → `ok: false`.
    - `DATABASE_URL` trỏ `127.0.0.1` hoặc chứa `staging`, `S3_BUCKET` chứa `staging` → `ok: false`.
    - Từng cờ trong 7 cờ `NOIDI_ADMIN_PIPELINE` / `NOIDI_*_FAKE` đặt `"1"` → `ok: false`.
    - `AUTH_SECRET` < 32 ký tự hoặc giá trị mẫu, `CRON_SECRET` < 16 ký tự → `ok: false`.
    - Output lỗi/cảnh báo **không bao giờ** chứa giá trị bí mật truyền vào (`DATABASE_URL`, `AUTH_SECRET`, `CRON_SECRET`, `S3_SECRET_ACCESS_KEY`, `SMTP_URL`).
    - Thiếu `NEXT_PUBLIC_SENTRY_DSN` / `NEXT_PUBLIC_POSTHOG_KEY` hoặc dùng `smtp://` → `ok: true` nhưng có `warnings`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/ops/prod-env.test.ts` → mọi test đạt.
- **AC:** 1 (và Trọng tâm review #2, #5).

### Bước 3 — Dry-run trạng thái migration (`db:migrate:status`)

- [x] Xong
- **File:** `db/scripts/lib.mjs` (sửa), `db/scripts/migrate.mjs` (sửa), `package.json` (sửa), `src/lib/ops/migrate-status.test.ts` (tạo)
- **Dùng:** `listMigrations`, `connect`, `databaseUrl`, `main`, `migrate`, `redact` trong `db/scripts/lib.mjs` · **Tạo ra:** `export async function listMigrationStatus(client, files = listMigrations())`
- **Code hiện tại liên quan:** `db/scripts/migrate.mjs` hiện chỉ gọi `migrate(client)` trực tiếp; `db/scripts/lib.mjs` có `listMigrations()` và `migrate(client)` ở dòng 40–65.
- **Làm gì:**
  - Trong `db/scripts/lib.mjs`, thêm `export async function listMigrationStatus(client, files = listMigrations())`:
    - Chỉ đọc — **không** gọi `create schema` hay `create table`.
    - Kiểm tra bảng `meta.schema_migration` có tồn tại không bằng `select to_regclass('meta.schema_migration') as reg`.
    - Nếu `rows[0]?.reg` là `null` → trả `{ applied: [], pending: [...files] }`.
    - Ngược lại truy vấn `select version from meta.schema_migration order by version`, đưa vào `Set`, lọc `applied = files.filter((f) => set.has(f.slice(0, 14)))` và `pending = files.filter((f) => !set.has(f.slice(0, 14)))`, trả `{ applied, pending }`.
  - Trong `db/scripts/migrate.mjs`:
    - Kiểm tra `const dryRun = process.argv.includes("--status") || process.argv.includes("--dry-run");`.
    - In mục tiêu đã che mật khẩu: `console.log(\`Mục tiêu: ${redact(databaseUrl())}\`);` khi ở chế độ `dryRun` (hoặc luôn in 1 dòng gọn).
    - Nếu `dryRun`: gọi `listMigrationStatus(client)`, in `Đã áp: ${applied.length} · Chờ áp: ${pending.length}`; nếu `pending.length > 0` in từng tên file `  - <file>`, nếu không in `ĐẠT  DB đã ở migration mới nhất`. Không gọi `migrate(client)`.
    - Nếu không phải `dryRun`: giữ nguyên hành vi gọi `migrate(client)`.
  - Trong `package.json`: thêm `"db:migrate:status": "node --env-file-if-exists=.env.local db/scripts/migrate.mjs --status"`.
  - Trong `src/lib/ops/migrate-status.test.ts`:
    - Test 1: DB trống (`to_regclass` trả `null`) → chỉ gọi đúng 1 query `to_regclass`, không chạy DDL (`create`), trả `applied: []` và `pending: files`.
    - Test 2: DB đã áp 1/2 migration → trả đúng `applied` (1 file) và `pending` (1 file còn lại).
    - Test 3: DB đã áp đủ → `pending: []`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/ops/migrate-status.test.ts` → 3 test đạt.
- **AC:** 3 (và Trọng tâm review #3, #5).

### Bước 4 — Tài liệu vận hành production & đánh giá gói beta

- [x] Xong
- **File:** `README.md` (sửa), `docs/context/architecture.md` (sửa)
- **Làm gì:**
  - Trong `README.md`:
    1. Bảng lệnh ở mục **Chạy local**: thêm 2 dòng `npm run db:migrate:status` và `npm run ops:check-env`.
    2. Mục **CI**: cập nhật dòng cuối bỏ ghi chú "là E08-US02 ở S6", trỏ sang mục **Môi trường production** bên dưới.
    3. Thêm mục `## Môi trường production` (sau mục `## Môi trường staging (Vercel Preview)`) gồm đúng 6 tiểu mục rõ ràng, có lệnh copy-paste được:
       - **1. Kiến trúc tách biệt và biến môi trường Vercel (scope Production):** nhấn mạnh `main` tự triển khai production qua Vercel Git integration; DB Postgres 17 production, bucket S3 production (`noidi-prod`) và SMTP production hoàn toàn tách biệt staging; bảng đầy đủ các biến Production (`DATABASE_URL`, `STORAGE_DRIVER=s3`, `S3_*`, `APP_URL=https://<domain-prod>`, `AUTH_SECRET`, `CRON_SECRET`, `SMTP_URL`, `EMAIL_FROM`, `AUTH_EMAIL_COOLDOWN_SECONDS`, `AUTH_EMAIL_IP_MAX_PER_HOUR`, tùy chọn `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` với redirect URI `https://<domain-prod>/auth/callback`, `NEXT_PUBLIC_POSTHOG_*`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_*`, `AZURE_SPEECH_*`, `ANTHROPIC_API_KEY`/`OPENAI_API_KEY`/`GEMINI_API_KEY`, `VAPID_*`); danh sách biến **cấm đặt = 1** (`NOIDI_ADMIN_PIPELINE`, `NOIDI_*_FAKE`); lệnh kiểm tra trước khi triển khai (`npm run ops:check-env`) và kiểm tra sau deploy (`curl -s https://<domain-prod>/api/health`).
       - **2. Sao lưu tự động DB và diễn tập khôi phục vào DB tạm:**
         - Tự động: bật **Neon PITR** (7 ngày trên gói Launch) + tùy chọn lịch `pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" -f "noidi-$(date +%F).dump"` hằng ngày lưu ngoài DB.
         - Quy trình diễn tập khôi phục vào DB tạm (tạo Neon branch từ thời điểm quá khứ hoặc `pg_restore --clean --if-exists --no-owner --no-acl -d "$TEMP_DATABASE_URL" noidi-YYYY-MM-DD.dump`), kèm truy vấn xác minh (`select count(*) from meta.schema_migration;`, `select count(*) from public.lesson;`, `select rolname from pg_roles where rolname = 'noidi_app';`) và xóa DB tạm sau khi đạt.
       - **3. Quy trình áp migration lên production:**
         - Ai chạy: developer chạy thủ công từ máy local với `DATABASE_URL` production; **không bao giờ** chạy tự động từ nhánh story hay GitHub Actions.
         - Thứ tự so với deploy code (**expand-and-contract**): migration tương thích ngược (thêm bảng/cột nullable/index) áp **trước** khi merge PR vào `main` để code đang chạy không lỗi và Instant Rollback vẫn an toàn; xóa cột/bảng cũ chỉ làm ở PR sau khi code đã ngừng đọc.
         - 4 bước kiểm tra & thực thi: (a) thử trước trên staging, (b) kiểm tra điểm khôi phục PITR hoặc chụp `pg_dump`, (c) `DATABASE_URL="<prod-url>" npm run db:migrate:status`, (d) `DATABASE_URL="<prod-url>" npm run db:migrate` rồi xác minh lại bằng `db:migrate:status` và `GET /api/health`.
       - **4. Quay về bản trước (Instant Rollback < 1 phút):**
         - Ghi lại release hiện tại (`curl -s https://<domain-prod>/api/health`).
         - Trên Vercel Dashboard → Project → **Deployments** → chọn bản Production ổn định ngay trước đó → `...` → **Instant Rollback** → xác nhận (hiệu lực dưới 1 phút, không cần build lại).
         - Xác minh ngay: `curl -s https://<domain-prod>/api/health` thấy `release` quay về SHA cũ và `ok: true`.
         - Lưu ý DB: nhờ expand-and-contract nên không cần rollback DB; sửa lỗi ở nhánh mới → mở PR → CI xanh → merge `main` để promote bản sửa lên production.
       - **5. Đưa gói bài từ máy local lên production và xuất bản:**
         - Chạy pipeline sinh/duyệt bài ở máy local như bình thường.
         - Đẩy gói bài dạng nháp lên production bằng một lệnh (dùng `DATABASE_URL` và `S3_*` của production, không sửa `.env.local`):
           `DATABASE_URL="<prod-url>" STORAGE_DRIVER=s3 S3_ENDPOINT="..." S3_REGION=auto S3_BUCKET="noidi-prod" S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..." npm run lesson -- publish <slug> --draft`
         - Đăng nhập `/admin/lessons` trên production (tài khoản cấp quyền bằng `DATABASE_URL="<prod-url>" npm run admin:grant -- <email>`) → kiểm tra xem trước → bấm **Xuất bản**.
       - **6. Đánh giá gói dịch vụ cho giai đoạn beta:** bảng 4 dịch vụ (Vercel, Neon Postgres 17, Cloudflare R2, Resend SMTP) nêu rõ gói đề xuất, lý do kỹ thuật/pháp lý (**Vercel Hobby chỉ cho dự án phi thương mại và chỉ hỗ trợ cron tối đa 1 lần/ngày**, trong khi `vercel.json` có `/api/cron/send-reminders` chạy `*/5 * * * *` → cần **Vercel Pro**; Neon Launch cho PITR 7 ngày; R2 miễn phí egress; Resend Free 3.000 thư/tháng cho beta đầu, nâng Pro khi vượt).
  - Trong `docs/context/architecture.md`:
    - Cập nhật dòng Staging/Production trong mục **Hiện trạng repo**: ghi nhận Production (E08-US02) với `GET /api/health`, `npm run ops:check-env`, `npm run db:migrate:status` và runbook vận hành trong `README.md`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → đạt.
- **AC:** 1, 2, 3, 4, 5.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1, AC 4, Trọng tâm #1, #4 | unit | `src/app/api/health/route.test.ts` | 200 ok + env/release + `Cache-Control: no-store`; 503 khi DB lỗi không lộ mật khẩu/message; env/release rỗng trả `null` |
| AC 1, Trọng tâm #2, #5 | unit | `src/lib/ops/prod-env.test.ts` | Hợp lệ đầy đủ; thiếu từng biến bắt buộc; `APP_URL` http/localhost/vercel.app; `DATABASE_URL`/`S3_BUCKET` chứa staging/localhost; 7 cờ fake/pipeline = `1`; secret ngắn/mẫu; output không chứa giá trị secret; warnings khi thiếu Sentry/PostHog hoặc dùng `smtp://` |
| AC 3, Trọng tâm #3, #5 | unit | `src/lib/ops/migrate-status.test.ts` | DB trống chưa có `meta.schema_migration` không chạy DDL và liệt kê đủ pending; DB áp 1 phần; DB mới nhất |
| Trọng tâm #4 (`cacheComponents`) | build | `npm run build` | Build production thành công không cần DB chạy |
| AC 2, 3, 4, 5 | rà soát tài liệu + tay | `README.md`, `docs/context/architecture.md` | Đủ 6 tiểu mục production, lệnh copy-paste, đánh giá gói beta; developer tự diễn tập restore DB tạm và Instant Rollback thật trên Vercel |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs lint types test schema seed skills pipeline build
```

Ngoài sandbox (điều phối viên): kiểm tra `node scripts/agents/verify.mjs db` nếu Docker Postgres đang chạy.

## 10. Không được làm

- Không thêm thư viện npm/pip mới.
- Không sửa `.github/workflows/ci.yml` để thêm bước deploy/migrate production.
- Không commit hay chỉnh sửa `.env*` thật, `.agents/plugins/noidi/scripts/*`, `.claude/settings.json`.
- Không in giá trị bí mật ra stdout/stderr hay response HTTP.

## 11. Câu hỏi còn mở

(không có)
