---
id: E08-US02
status: approved
updated: 2026-12-27
---

# Plan · E08-US02 · Triển khai production và quay về bản trước

## 1. Hiểu story

Developer cần nhánh `main` tự động triển khai lên môi trường production trên Vercel (dùng Postgres 17 production, kho object S3-compatible production và SMTP production hoàn toàn tách biệt với staging, mọi khóa bí mật chỉ lưu trong biến môi trường Vercel phạm vi Production, `APP_URL` trỏ đúng tên miền production). Khi có sự cố sau khi merge, developer có thể quay về bản trước bằng một thao tác Instant Rollback trong dưới 1 phút và xác minh ngay phiên bản đang chạy. Story đồng thời chốt quy trình sao lưu/khôi phục DB (PITR và `pg_dump`), quy trình áp migration an toàn cho production (không chạy tự động từ nhánh story), quy trình đưa bài học từ máy local lên production để admin duyệt/xuất bản, và đánh giá gói dịch vụ cho giai đoạn beta.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/lib/auth/origin.ts` | `resolveAppOrigin`: ưu tiên `APP_URL`; khi thiếu `APP_URL` ở `VERCEL_ENV=preview` dùng `VERCEL_BRANCH_URL`/`VERCEL_URL`; ở production trả `null` (fail-closed) | Đã đảm bảo production bắt buộc có `APP_URL`; giữ nguyên và kiểm tra thêm trong công cụ kiểm tra biến môi trường production |
| `src/lib/storage/s3.mjs`, `src/lib/storage/objects.ts` | Driver S3-compatible thuần Node (`STORAGE_DRIVER=s3`) dùng chung cho app và `db/scripts/` | Đã sẵn sàng cho bucket production riêng (giữ private) |
| `src/lib/db/pool.ts`, `db/scripts/lib.mjs` | Kết nối Postgres (`pg`, timeout 10s), hàm `migrate(client)` ghi vết tại `meta.schema_migration` | Cần thêm hàm xem trạng thái migration (`listMigrationStatus`) để kiểm tra trước khi áp lên production |
| `db/scripts/migrate.mjs` | Chỉ chạy áp migration thẳng lên `DATABASE_URL` | Bổ sung cờ `--status` (`npm run db:migrate:status`) in mục tiêu DB (đã che mật khẩu), số migration đã áp và danh sách migration chờ áp mà không ghi DB |
| `db/scripts/lesson-publish.mjs`, `pipeline/src/noidi_pipeline/lesson/cli.py` | `npm run lesson -- publish <slug> --draft` đẩy audio/video lên `STORAGE_DRIVER=s3` và tạo phiên bản nháp qua `ingest_lesson_draft` | Dùng trực tiếp cho luồng admin đưa gói bài từ local lên production rồi duyệt/xuất bản trong `/admin/lessons` |
| `next.config.ts`, `src/lib/analytics/release.mjs` | Gắn `NEXT_PUBLIC_APP_RELEASE` (`<version>+<sha>`) và `NEXT_PUBLIC_APP_ENV` lúc build | Dùng trong `GET /api/health` để xác minh bản build mới và xác nhận Instant Rollback đã quay đúng về release cũ |
| `vercel.json` | Khai báo 2 cron: `/api/cron/send-reminders` (`*/5 * * * *`) và `/api/cron/cleanup-recordings` (`0 19 * * *`) | Ràng buộc quan trọng khi xem xét gói Vercel: Hobby chỉ cho cron tối đa 1 lần/ngày và chỉ phi thương mại → beta cần Vercel Pro |
| `.github/workflows/ci.yml` | Chạy `web`, `pipeline`, `db` (Postgres Docker local), không chứa token Vercel hay lệnh ghi staging/production | Xác nhận CI không chạy migration tự động lên production từ nhánh story |
| `README.md`, `docs/context/architecture.md` | Đã có mục Staging (E08-US01), ghi chú Production là E08-US02 | Bổ sung mục **Môi trường production** đầy đủ (biến môi trường, sao lưu/khôi phục, migration, Instant Rollback, đưa bài lên production, đánh giá gói beta) và cập nhật `architecture.md` |

## 3. Câu hỏi và quyết định

*(Người dùng ủy quyền tự quyết định toàn bộ theo phương án khuyến nghị.)*

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Bộ dịch vụ production cho giai đoạn beta | **Vercel Pro** (bắt buộc vì `vercel.json` có cron `*/5 * * * *` và cho phép beta thương mại/thu phí), **Neon Launch** (Postgres 17, PITR 7 ngày, tách project/branch riêng khỏi staging), **Cloudflare R2** (bucket production riêng `noidi-prod`, egress miễn phí), **Resend** (Free 3.000 thư/tháng cho beta nhỏ, nâng Pro khi vượt hạn mức, gửi qua domain đã xác minh DNS SPF/DKIM/DMARC) | Đề xuất khuyến nghị (người dùng ủy quyền) |
| 2 | Cách xác minh production sau deploy và sau Instant Rollback | Thêm route công khai nhẹ `GET /api/health` (`src/app/api/health/route.ts`) kiểm tra kết nối DB (`SELECT 1`), trả `200`/`503` kèm `{ ok, db, env, release }` (`Cache-Control: no-store`), không lộ bí mật hay PII | Đề xuất khuyến nghị (người dùng ủy quyền) |
| 3 | Công cụ kiểm tra biến môi trường production trước khi triển khai | Thêm module thuần `src/lib/ops/prod-env.ts` + CLI `scripts/ops/prod-env-check.mjs` (`npm run ops:check-env`): kiểm tra đủ biến bắt buộc production, chặn mọi cờ fake/pipeline (`NOIDI_ADMIN_PIPELINE=1`, `NOIDI_*_FAKE=1`), chặn `APP_URL` không HTTPS / trỏ `localhost` / `*.vercel.app`, chặn `DATABASE_URL` / `S3_BUCKET` nhầm `localhost` hoặc `staging` | Đề xuất khuyến nghị (người dùng ủy quyền) |
| 4 | Công cụ kiểm tra trước khi chạy migration production | Bổ sung cờ `--status` vào `db/scripts/migrate.mjs` (`npm run db:migrate:status`) để liệt kê migration đã áp / đang chờ áp mà không thay đổi DB; áp dụng quy tắc **expand-and-contract** (migration tương thích ngược áp trước khi merge `main`, xóa cột/bảng ở PR sau khi code cũ không còn đọc) để Instant Rollback luôn an toàn | Đề xuất khuyến nghị (người dùng ủy quyền) |
| 5 | Phần thao tác trên hạ tầng ngoài (Vercel Production, Neon prod, R2 prod, Resend prod, thử khôi phục DB & thử Instant Rollback thật) | PR hoàn thiện toàn bộ code (`/api/health`, `prod-env-check`, `db:migrate:status`), unit/DB test và runbook từng bước trong `README.md`; developer thực hiện thiết lập dịch vụ production, diễn tập restore DB tạm và bấm Instant Rollback thật một lần theo checklist trong README (không lưu khóa/token dịch vụ ngoài trong repo) | Suy ra từ ranh giới bảo mật (tương tự E08-US01) |

## 4. Phạm vi

**Trong phạm vi:**

- Thêm endpoint `GET /api/health` (`src/app/api/health/route.ts`) + unit test `src/app/api/health/route.test.ts` (không cache, kiểm tra DB `SELECT 1`, trả `release` và `env`, không lộ bí mật/chi tiết lỗi nội bộ).
- Thêm bộ kiểm tra cấu hình biến môi trường production: `src/lib/ops/prod-env.ts` (thuần, fail-closed) + unit test `src/lib/ops/prod-env.test.ts` + CLI `scripts/ops/prod-env-check.mjs` (`npm run ops:check-env`).
- Mở rộng `db/scripts/lib.mjs` (`listMigrationStatus`) và `db/scripts/migrate.mjs` hỗ trợ `--status` (`npm run db:migrate:status`) kèm unit/DB test kiểm tra hành vi dry-run không ghi DB.
- Cập nhật `README.md` với mục **Môi trường production** đầy đủ 6 phần:
  1. Bảng biến môi trường Vercel (phạm vi Production) + kiểm tra bằng `npm run ops:check-env`.
  2. Sao lưu tự động DB (Neon PITR + `pg_dump` hằng ngày) và quy trình diễn tập khôi phục vào DB tạm.
  3. Quy trình áp migration lên production (expand-and-contract, thứ tự so với deploy code, ai chạy, kiểm tra trước/sau bằng `db:migrate:status`).
  4. Quy trình quay về bản trước (Vercel Instant Rollback < 1 phút, kiểm chứng bằng `/api/health`, xử lý khi có migration, sửa và promote lại).
  5. Quy trình đưa gói bài từ máy local lên production (`lesson publish <slug> --draft` với biến production) và duyệt/xuất bản trong admin production.
  6. Bảng đánh giá gói dịch vụ cho giai đoạn beta (Vercel Pro vs Hobby, Neon, Cloudflare R2, Resend SMTP).
- Cập nhật `docs/context/architecture.md` ghi nhận trạng thái production (E08-US02), `/api/health`, `db:migrate:status`, `ops:check-env`.

**Ngoài phạm vi:**

- Thêm thư viện npm mới.
- Lưu token Vercel, khóa DB/S3/SMTP hoặc tự động chạy migration production trong GitHub Actions.
- Thiết kế giao diện UI mới (story thuần vận hành/hạ tầng + endpoint API + CLI + tài liệu).
- Tối ưu hiệu năng Vercel (`vercel-optimize`) — theo ghi chú story, làm sau khi production chạy và có số liệu thực tế.

**Anti-goal:** Triển khai production dùng chung DB/kho file/SMTP với staging, bật nhầm cờ fake/pipeline trên production, hoặc áp migration phá vỡ tương thích ngược khiến Instant Rollback làm sập app.

## 5. Giải pháp

1. **Endpoint kiểm tra sức khỏe và phiên bản (`GET /api/health`):**
   - Trong `src/app/api/health/route.ts`, đọc `request.headers.get("x-health-probe")` (tránh Next.js 16.4 `cacheComponents` dựng tĩnh lúc build), thực hiện truy vấn nhẹ `select 1` qua `getPool().query("select 1")` với timeout sẵn có của pool.
   - Trả `200` với `{ ok: true, db: "ok", env, release }` nếu DB phản hồi; trả `503` với `{ ok: false, db: "error", env, release }` nếu DB lỗi — **tuyệt đối không** trả `error.message`, stack trace hay chuỗi kết nối DB. Header luôn đặt `Cache-Control: no-store`.
   - `env` lấy từ `process.env.NEXT_PUBLIC_APP_ENV ?? null`, `release` lấy từ `process.env.NEXT_PUBLIC_APP_RELEASE ?? null`.

2. **Kiểm tra cấu hình biến môi trường production (`src/lib/ops/prod-env.ts` + `scripts/ops/prod-env-check.mjs`):**
   - Hàm thuần `validateProductionEnv(env: Record<string, string | undefined>)` trả `{ ok: boolean, errors: string[], warnings: string[] }`.
   - Kiểm tra bắt buộc (fail-closed):
     - `DATABASE_URL`: phải là `postgres://` hoặc `postgresql://`, không trỏ `localhost`/`127.0.0.1`/`::1`, không chứa `staging` trong host/database name.
     - `STORAGE_DRIVER`: bắt buộc đúng `"s3"`.
     - `S3_ENDPOINT` (`https://`), `S3_BUCKET` (không rỗng, không chứa `staging`), `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
     - `APP_URL`: bắt buộc `https://`, không trỏ `localhost`/`127.0.0.1`, không trỏ `*.vercel.app` (phải là tên miền production riêng).
     - `AUTH_SECRET`: độ dài ≥ 32 ký tự, không phải giá trị mẫu trong `.env.example`.
     - `CRON_SECRET`: độ dài ≥ 16 ký tự, không phải giá trị mẫu.
     - `SMTP_URL`: bắt buộc `smtp://` hoặc `smtps://`, không trỏ `localhost`/`127.0.0.1` (khuyến nghị `smtps://`).
     - `EMAIL_FROM`: không rỗng, không chứa `.local`.
   - Kiểm tra cấm bật cờ dev/fake/pipeline trên production: `NOIDI_ADMIN_PIPELINE`, `NOIDI_LLM_FAKE`, `NOIDI_TTS_FAKE`, `NOIDI_SPEECH_FAKE`, `NOIDI_ASR_FAKE`, `NOIDI_LOOKUP_FAKE`, `NOIDI_PUSH_FAKE` — bất kỳ cờ nào bằng `"1"` đều báo lỗi.
   - Cảnh báo (`warnings`, không chặn): thiếu `NEXT_PUBLIC_SENTRY_DSN`, thiếu `NEXT_PUBLIC_POSTHOG_KEY`, hoặc `SMTP_URL` dùng `smtp://` thay vì `smtps://`.
   - CLI `scripts/ops/prod-env-check.mjs` gọi hàm kiểm tra trên `process.env`, in báo cáo gọn (tuyệt đối không in giá trị bí mật), thoát `0` khi đạt và `1` khi còn lỗi.

3. **Kiểm tra trạng thái migration không ghi DB (`db:migrate:status`):**
   - Trong `db/scripts/lib.mjs`, thêm hàm `listMigrationStatus(client)` truy vấn `meta.schema_migration` (nếu schema/bảng chưa tồn tại thì coi như chưa áp migration nào mà **không** `create schema`/`create table` khi ở chế độ chỉ đọc) và trả `{ applied: string[], pending: string[] }`.
   - Trong `db/scripts/migrate.mjs`, nếu có cờ `--status` hoặc `--dry-run`: in `Mục tiêu: <redact(url)>`, số migration đã áp, danh sách migration đang chờ áp (hoặc "DB đã ở migration mới nhất") rồi thoát `0` mà không ghi bất cứ gì vào DB.

4. **Runbook production & đánh giá gói beta (`README.md`, `docs/context/architecture.md`):**
   - Ghi rõ mọi bước để developer thực hiện độc lập, nhất quán với mục Staging của E08-US01.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tự động chạy `db:migrate` trong GitHub Actions khi merge `main` | Trái quy tắc an toàn (không lưu `DATABASE_URL` production trong GitHub Secrets khi repo chưa có environment protection) và không đảm bảo kiểm tra thủ công trước/sau khi áp migration lên dữ liệu thật |
| Dùng `vercel.json` `buildCommand` để tự chạy `db:migrate` lúc build | Nguy hiểm khi Instant Rollback hoặc build preview/redeploy; vi phạm nguyên tắc tách bước migration khỏi deploy code |
| Trả thông tin chi tiết DB (host, version, latency lỗi) từ `/api/health` | Lộ bề mặt tấn công không cần thiết trên endpoint công khai; chỉ cần `ok`, `db: "ok"|"error"`, `env`, `release` |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** Không thêm bảng hay migration mới.
- **API / server:**
  - `GET /api/health` (`src/app/api/health/route.ts`): `200 { ok: true, db: "ok", env, release }` hoặc `503 { ok: false, db: "error", env, release }`, `Cache-Control: no-store`.
  - `src/lib/ops/prod-env.ts` + `scripts/ops/prod-env-check.mjs`: kiểm tra biến môi trường production.
  - `db/scripts/lib.mjs` (`listMigrationStatus`) + `db/scripts/migrate.mjs` (`--status` / `--dry-run`).
- **UI:** Không có màn hình UI mới (không cần chụp Playwright ở Pha 3b).
- **Dịch vụ ngoài, biến môi trường:**
  - Không thêm biến môi trường mới vào app (toàn bộ biến đã có trong `.env.example`).
  - Dịch vụ production do developer cấu hình tay trên dashboard theo `README.md`: Vercel Pro (Production scope), Neon Launch Postgres 17 (project/branch riêng), Cloudflare R2 bucket `noidi-prod`, Resend SMTP với tên miền đã xác minh DNS.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| 1. `main` tự triển khai production; DB Postgres 17, kho S3, SMTP riêng; khóa chỉ ở Vercel Production; `APP_URL` là tên miền production | `resolveAppOrigin` fail-closed khi thiếu `APP_URL`; `ops:check-env` kiểm tra đủ biến và chặn nhầm `staging`/`localhost`/`vercel.app`/cờ fake; `GET /api/health` kiểm tra DB + release; bảng biến Production trong README | Unit test `prod-env.test.ts`, `route.test.ts` (health), `origin.test.ts` + kiểm tay sau khi developer nối Vercel Production |
| 2. DB production có sao lưu tự động (PITR hoặc `pg_dump` hằng ngày) và đã thử khôi phục vào DB tạm; ghi vào README | Hướng dẫn bật Neon PITR + lệnh `pg_dump --format=custom` hằng ngày + quy trình diễn tập khôi phục vào DB tạm (`pg_restore` / Neon branch restore) và truy vấn đối chiếu trong `README.md` | Kiểm tra nội dung runbook + developer diễn tập thật một lần trên Neon/DB tạm |
| 3. Migration áp lên production theo quy trình rõ (thứ tự so với deploy code, ai chạy, kiểm tra trước); không chạy tự động từ nhánh story | Thêm `npm run db:migrate:status` (dry-run chỉ đọc) + quy trình expand-and-contract trong `README.md`; xác nhận `.github/workflows/ci.yml` không ghi staging/production | Unit/DB test `migrate-status` + kiểm tra `.github/workflows/ci.yml` |
| 4. Quay về bản trước bằng một thao tác (Instant Rollback); đã thử thật một lần và ghi vào README | `GET /api/health` trả `release` để đối chiếu trước/sau rollback; runbook Instant Rollback từng bước trong `README.md` | Unit test `src/app/api/health/route.test.ts` + developer thử bấm Instant Rollback thật một lần trên Vercel |
| 5. Đã xem lại gói Vercel, Postgres, kho object và SMTP cho beta (Vercel Hobby chỉ cho phi thương mại) | Bảng so sánh gói beta trong `README.md` (nêu rõ Vercel Pro cần thiết cho thương mại hóa và cron `*/5 * * * *`, Neon Launch có PITR 7 ngày, R2 miễn phí egress, Resend Free/Pro) | Kiểm tra nội dung `README.md` & `docs/context/architecture.md` |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| `/api/health` gặp lỗi kết nối DB (timeout, sai mật khẩu, DB sập) | Trả `503 { ok: false, db: "error", env, release }` với `Cache-Control: no-store`; **không** lộ `error.message`, mật khẩu `DATABASE_URL` hay stack trace | Unit test `src/app/api/health/route.test.ts` |
| Thiếu biến môi trường hoặc bật nhầm cờ dev trên production (`ops:check-env`) | Cổng đóng (fail-closed, exit 1): báo lỗi khi thiếu `APP_URL`/`DATABASE_URL`/`AUTH_SECRET`/`CRON_SECRET`/`S3_*`/`SMTP_URL`, khi `APP_URL` là `http://` hoặc `*.vercel.app`, khi `DATABASE_URL`/`S3_BUCKET` chứa `staging`/`localhost`, hoặc khi bất kỳ cờ `NOIDI_ADMIN_PIPELINE` / `NOIDI_*_FAKE` nào = `1`; không bao giờ in giá trị bí mật ra stdout/stderr | Unit test `src/lib/ops/prod-env.test.ts` |
| Chạy `db:migrate:status` trên DB trống hoàn toàn (chưa có schema `meta`) | Không tự tạo schema/bảng `meta.schema_migration` (đảm bảo chỉ đọc tuyệt đối), vẫn liệt kê đủ toàn bộ file migration đang chờ áp | Unit/DB test `db/scripts/migrate.test.ts` |
| Next.js 16.4 `cacheComponents: true` vô tình dựng tĩnh `/api/health` lúc `npm run build` | Route đọc `request.headers` trước khi truy vấn DB để luôn dynamic ở runtime và `npm run build` đi qua không cần DB đang chạy | `npm run build` (không cần DB chạy) + unit test |
| Dữ liệu gửi ra ngoài / lộ bí mật trong log CLI (`migrate.mjs --status`, `prod-env-check.mjs`) | Mọi log `DATABASE_URL` đều đi qua `redact(url)`; `prod-env-check` chỉ in tên biến, không bao giờ in giá trị bí mật | Unit test kiểm tra output không chứa giá trị secret |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Migration mới xóa/đổi tên cột khiến Instant Rollback về bản code cũ bị lỗi | Ghi rõ quy tắc **expand-and-contract** bắt buộc trong README (thêm trước, xóa ở PR sau) |
| Gói Vercel Hobby bị lỗi deploy hoặc không chạy được cron `*/5 * * * *` trong `vercel.json` | Nêu nổi bật trong bảng đánh giá gói beta ở README rằng Vercel Pro là yêu cầu bắt buộc cho beta có cron 5 phút và mục đích thương mại |
| Developer chạy nhầm `db:reset` hoặc `db:seed` vào `DATABASE_URL` production | `db:reset` đã chặn host remote; nhấn mạnh cảnh báo trong README và kiểm tra bằng `db:migrate:status` (hiện host đã che mật khẩu) trước mọi thao tác |

## 10. Chia bước lớn

1. **Endpoint `/api/health`**: tạo `src/app/api/health/route.ts` và unit test `src/app/api/health/route.test.ts`.
2. **Kiểm tra biến môi trường production**: tạo `src/lib/ops/prod-env.ts`, `src/lib/ops/prod-env.test.ts`, `scripts/ops/prod-env-check.mjs`, thêm `"ops:check-env"` vào `package.json`.
3. **Dry-run trạng thái migration**: thêm `listMigrationStatus` vào `db/scripts/lib.mjs`, hỗ trợ `--status`/`--dry-run` trong `db/scripts/migrate.mjs`, thêm `"db:migrate:status"` vào `package.json` và viết test.
4. **Tài liệu production & gói beta**: cập nhật `README.md` và `docs/context/architecture.md`.
5. **Xác minh toàn diện**: chạy `npm run check` và `npm run build` (và `npm run db:check` nếu Docker sẵn sàng).

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: story không có màn hình UI mới
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
