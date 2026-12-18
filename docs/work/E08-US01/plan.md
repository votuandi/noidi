---
id: E08-US01
status: approved
updated: 2026-12-18
---

# Plan · E08-US01 · Môi trường staging: preview mỗi PR trên Vercel, Postgres và kho file staging

## 1. Hiểu story

Developer cần mỗi Pull Request tự động có một bản xem thử HTTPS trên Vercel (nối bằng Git integration, không lưu token Vercel trong repo hay GitHub Secrets), dùng cơ sở dữ liệu Postgres 17 staging riêng, kho file S3-compatible staging riêng và SMTP staging riêng — hoàn toàn tách biệt với production. Người học và developer mở link preview trên iPhone thật để đăng nhập qua email (link đăng nhập khớp URL preview của Vercel, có giới hạn gửi thư theo IP), nghe bài học từ kho S3 và kiểm tra quyền micro ở bước Shadowing. Admin trên preview xem, duyệt và xuất bản bài được, còn nút chạy pipeline Python bị ẩn kèm ghi chú "Chỉ chạy được ở máy local".

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/lib/storage/objects.ts`, `objects.test.ts` | Driver thư mục local (`STORAGE_DIR`), `putObject`/`deleteObject`/`objectResponse`/`signObjectUrl`/`verifyObjectSignature` | Thêm driver S3-compatible sau cùng interface, chọn bằng `STORAGE_DRIVER` (`local` mặc định, `s3` cho staging/prod) |
| `src/app/media/lessons/[...path]/route.ts`, `recordings/[...path]/route.ts` | Gọi `objectResponse` và `verifyObjectSignature` | Tự động hưởng lợi khi `objectResponse` hỗ trợ S3; không cần sửa route |
| `db/scripts/lib.mjs`, `seed-storage.mjs`, `lesson-publish.mjs`, `reset.mjs` | Ghi media qua `putLocalObject` (chỉ local) | Nâng cấp `putObject` trong script dùng chung module S3 để `db:seed:storage` và `lesson-publish` đẩy thẳng lên kho staging khi bật `STORAGE_DRIVER=s3`; thêm lệnh nạp seed SQL không xóa schema (`db:seed`) |
| `src/lib/auth/origin.ts`, `origin.test.ts` | `resolveAppOrigin(requestOrigin, env)` chỉ đọc `APP_URL`, trả `null` ở `NODE_ENV=production` nếu thiếu `APP_URL` | Hỗ trợ `VERCEL_ENV=preview` dùng `VERCEL_BRANCH_URL` / `VERCEL_URL` (khớp đúng origin preview đang truy cập để cả link email lẫn kiểm tra CSRF Origin trên `/api/*` đều hoạt động) |
| `src/lib/auth/store.ts`, `actions.ts`, `store.db.test.ts` | Giới hạn gửi thư theo email (5 thư/giờ + cooldown 60s) trong `auth.email_tokens` | Thêm giới hạn theo IP (lưu HMAC `request_ip_hash`, mặc định 15 thư/giờ/IP, khóa advisory tránh race/deadlock) |
| `src/lib/db/pool.ts`, `db/scripts/lib.mjs` | Pool `pg` với `connectionTimeoutMillis: 5_000` | Tăng `connectionTimeoutMillis` lên `10_000` để chịu được cold start của Postgres managed (Neon) |
| `db/migrations/20261107150000_baseline.sql` | Tự tạo `role noidi_app nologin` nếu chưa có và `grant noidi_app to current_user` | Đã hỗ trợ sẵn nếu role có `CREATEROLE`; bổ sung hướng dẫn tạo tay trong README khi dịch vụ managed không cấp `CREATEROLE` |
| `src/features/admin/pipeline/flag.ts`, `src/app/admin/lessons/page.tsx` | `pipelineEnabled()` chỉ trả `true` khi `NOIDI_ADMIN_PIPELINE === "1"`; tắt thì hiện "Chỉ chạy được ở máy local." | Đã đạt sẵn AC 8 ở phía app; chỉ cần không đặt biến này trên Vercel Preview |
| `.env.example`, `README.md`, `docs/context/architecture.md`, `.github/pull_request_template.md`, `docs/agents/templates/pr-body.md` | Chưa có biến S3/IP limit, chưa có hướng dẫn staging, mẫu PR chưa có ô "Đã xem link preview" | Cập nhật đầy đủ tài liệu, biến môi trường và mẫu PR |

## 3. Câu hỏi và quyết định

*(Người dùng ủy quyền chốt toàn bộ theo phương án khuyến nghị.)*

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Dịch vụ Postgres 17 staging | **Neon** (Free tier, Postgres 17 thuần, SSL mặc định, hợp serverless Vercel) | Đề xuất khuyến nghị (người dùng ủy quyền) |
| 2 | Kho object S3-compatible staging | **Cloudflare R2** (Free tier 10 GB, không phí egress, tương thích S3 chuẩn) | Đề xuất khuyến nghị (người dùng ủy quyền) |
| 3 | Nhà cung cấp SMTP staging | **Resend SMTP** (100 thư/ngày miễn phí, cấu hình 1 biến `SMTP_URL`) | Đề xuất khuyến nghị (người dùng ủy quyền) |
| 4 | Thư viện cho driver S3 | **Tự viết AWS Signature V4 thuần (`node:crypto` + `fetch`)** trong `src/lib/storage/s3.mjs` — 0 gói npm mới, nhẹ cho serverless, dùng chung giữa Next.js và `db/scripts/*.mjs` | Đề xuất khuyến nghị (người dùng ủy quyền) |
| 5 | Cách giới hạn gửi thư theo IP | Lưu cột `request_ip_hash` (HMAC-SHA256 bằng `AUTH_SECRET`, không lưu IP thô) trên `auth.email_tokens`; mặc định tối đa **15 thư/giờ/IP** (`AUTH_EMAIL_IP_MAX_PER_HOUR`, fail-closed) | Đề xuất khuyến nghị (người dùng ủy quyền) |
| 6 | Google OAuth trên preview | **Tắt trên preview** (không đặt `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` ở phạm vi Preview vì Google không hỗ trợ wildcard redirect URI); preview chỉ đăng nhập bằng email | Suy ra từ story (AC 5) |
| 7 | Phần hạ tầng ngoài (Vercel, Neon, R2, Resend, test iPhone thật) | PR hoàn thiện toàn bộ code, migration, script, test và hướng dẫn từng bước trong README; developer nối Vercel Git integration, tạo dịch vụ staging, điền biến môi trường Preview và tự kiểm thử trên iPhone thật sau khi mở PR | Suy ra từ ranh giới bảo mật (không cấp token dịch vụ ngoài cho agent) |

## 4. Phạm vi

**Trong phạm vi:**

- Thêm driver kho object S3-compatible thuần Node (`src/lib/storage/s3.mjs`) tích hợp vào `src/lib/storage/objects.ts` (`putObject`, `deleteObject`, `objectResponse`, hỗ trợ `Range` 206/416, `If-None-Match: *` → `EEXIST` khi `overwrite: false`, giữ nguyên URL ký `/media/recordings/...`).
- Cập nhật `db/scripts/lib.mjs`, `db/scripts/seed-storage.mjs`, `db/scripts/lesson-publish.mjs`, `db/scripts/reset.mjs` dùng chung driver S3 khi `STORAGE_DRIVER=s3`; thêm script `db/scripts/seed.mjs` (`npm run db:seed`) nạp `db/seed.sql` + media lên DB/kho staging mà không xóa schema.
- Mở rộng `resolveAppOrigin` trong `src/lib/auth/origin.ts` hỗ trợ `VERCEL_ENV=preview` với `VERCEL_BRANCH_URL` / `VERCEL_URL` (kèm unit test).
- Thêm migration `db/migrations/<ts>_email_token_ip_limit.sql` thêm cột `request_ip_hash` + index trên `auth.email_tokens`; cập nhật `src/lib/auth/store.ts` và `src/lib/auth/actions.ts` giới hạn gửi thư theo IP (kèm unit test và DB integration test).
- Tăng `connectionTimeoutMillis` lên `10_000` trong `src/lib/db/pool.ts` và `db/scripts/lib.mjs` cho cold start của Postgres managed.
- Cập nhật `.env.example`, `README.md` (mục Môi trường staging đầy đủ), `docs/context/architecture.md`, `.github/pull_request_template.md` và `docs/agents/templates/pr-body.md` (thêm ô "Đã xem link preview").

**Ngoài phạm vi:**

- Môi trường production, tên miền chính thức và quy trình rollback (E08-US02).
- Tạo tài khoản/hạ tầng tự động bằng CLI hay lưu token Vercel trong repo/GitHub Secrets.
- Bật Google OAuth trên Vercel Preview.
- Bật pipeline Python trên bản deploy.

**Anti-goal:** Bản preview trỏ nhầm vào DB/kho production, hoặc để hở lỗ hổng giả mạo `Origin`/spam SMTP không giới hạn theo IP khi chia sẻ link preview.

## 5. Giải pháp

1. **Driver kho object S3-compatible (`src/lib/storage/s3.mjs` + `src/lib/storage/objects.ts`):**
   - Tách logic ký AWS Signature V4 (SHA-256 + HMAC-SHA256) và gọi HTTP (`GET`, `PUT`, `DELETE`) bằng `node:crypto` + `fetch` vào `src/lib/storage/s3.mjs` (kèm khai báo kiểu `src/lib/storage/s3.d.ts` để TypeScript strict và các script `.mjs` trong `db/scripts/` cùng import trực tiếp).
   - Chọn driver bằng `STORAGE_DRIVER`: trống hoặc `"local"` → thư mục `STORAGE_DIR`; `"s3"` → dùng `S3_ENDPOINT`, `S3_REGION` (mặc định `"auto"`), `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`; giá trị khác → ném lỗi ngay (fail-closed).
   - Key trong S3 bucket có dạng `${bucket}/${objectPath}` (ví dụ `lessons/standup-delay-b1/v1/audio.m4a`, `recordings/<user_id>/<file>.wav`), khớp 1-1 với cấu trúc local và chỉ cần 1 bucket staging duy nhất (giữ private hoàn toàn).
   - `putObject` với `overwrite: false` gửi `If-None-Match: *`; S3/R2 trả `412 Precondition Failed` → ném lỗi có `code = "EEXIST"` giống `fs.writeFile(..., { flag: "wx" })`.
   - `objectResponse` chuyển tiếp header `Range` lên S3, trả về `Response` stream trực tiếp với status `200`/`206`/`404`/`416`, `Accept-Ranges: bytes`, `Cache-Control`, `X-Content-Type-Options: nosniff`, `Content-Type`, `Content-Length`, `Content-Range`. URL ký `recordings` tiếp tục đi qua `/media/recordings/...` và `verifyObjectSignature` (không lộ khóa R2 ra trình duyệt).

2. **`resolveAppOrigin` cho Vercel Preview (`src/lib/auth/origin.ts`):**
   - Ưu tiên cao nhất vẫn là `APP_URL` nếu có.
   - Khi thiếu `APP_URL` và `VERCEL_ENV === "preview"`: chuẩn hóa `VERCEL_BRANCH_URL` và `VERCEL_URL` thành `https://<host>` (loại bỏ host không hợp lệ). Nếu `requestOrigin` khớp một trong hai origin này → trả về đúng origin đó (để cả URL nhánh lẫn URL từng deployment đều qua được kiểm tra CSRF `Origin` ở `/api/*`); nếu không khớp hoặc `null` → trả về `VERCEL_BRANCH_URL ?? VERCEL_URL`; nếu cả hai đều thiếu → trả `null` (fail-closed).
   - Ngoài preview: giữ nguyên hành vi cũ (`NODE_ENV === "production"` trả `null`, local dùng `requestOrigin`).

3. **Giới hạn gửi thư theo IP (`auth.email_tokens` + `src/lib/auth/store.ts` + `actions.ts`):**
   - Migration thêm cột `request_ip_hash text check (request_ip_hash ~ '^[0-9a-f]{64}$')` (nullable) và partial index `(request_ip_hash, created_at desc) where request_ip_hash is not null` trên `auth.email_tokens`.
   - Helper `extractClientIp(headers)` trong `src/lib/auth/ip.ts` ưu tiên `x-real-ip` (Vercel edge đặt và ghi đè header từ client), dự phòng phần tử đầu của `x-forwarded-for`.
   - `issueEmailToken(db, email, requestIp)` khóa advisory theo thứ tự cố định `auth-ip:<hash>` trước `auth-email:<email>` (tránh deadlock), kiểm tra số token trong 1 giờ theo `request_ip_hash` không vượt `maxEmailsPerIpPerHour()` (mặc định `15`, cấu hình qua `AUTH_EMAIL_IP_MAX_PER_HOUR`, giá trị không hợp lệ quay về mặc định `15`). Nếu gửi SMTP thất bại, `discardEmailToken` xóa dòng nên không tính oan hạn mức IP.

4. **Script DB/Storage và tài liệu staging:**
   - `db/scripts/lib.mjs` thêm `putStorageObject(bucket, objectPath, data, contentType)` tự chọn local hoặc S3 theo `STORAGE_DRIVER`; `seed-storage.mjs` và `lesson-publish.mjs` chuyển sang hàm này (`reset.mjs` `await seedStorage()`).
   - Thêm `db/scripts/seed.mjs` (`npm run db:seed`) để nạp `db/seed.sql` + đẩy media lên kho staging bằng một lệnh mà không drop schema.
   - Cập nhật `.env.example`, `README.md`, `docs/context/architecture.md`, `.github/pull_request_template.md`, `docs/agents/templates/pr-body.md`.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Cài `@aws-sdk/client-s3` | Kéo theo hàng chục gói phụ thuộc, tăng kích thước bundle serverless và cần cài thêm thư viện; nhu cầu chỉ là `GET`/`PUT`/`DELETE` đơn giản nên SigV4 thuần gọn hơn nhiều và dùng chung được trong `db/scripts/*.mjs` |
| Giới hạn IP bằng `Map` trong bộ nhớ Node | Không hoạt động trên Vercel serverless (nhiều instance, tự tắt khi rảnh); lưu trong `auth.email_tokens` ở Postgres đảm bảo nhất quán toàn cục và tự dọn cùng vòng đời token 1 ngày |
| Lưu IP thô trong `auth.email_tokens` | Lưu PII không cần thiết; băm HMAC-SHA256 bằng `AUTH_SECRET` đủ để đếm giới hạn mà không lộ địa chỉ IP thật |
| Cho R2 bucket công khai trực tiếp | Phức tạp hóa CORS/domain riêng và dễ lộ `recordings`; đi qua `/media/lessons` + `/media/recordings` giữ nguyên kiến trúc bảo mật hiện có |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Migration mới `db/migrations/<YYYYMMDDHHMMSS>_email_token_ip_limit.sql`: `alter table auth.email_tokens add column request_ip_hash text check (request_ip_hash ~ '^[0-9a-f]{64}$');` + index `email_tokens_ip_idx`. Không đổi bảng trong `public` (vẫn kiểm tra `npm run db:types` không lệch).
- **API / server:**
  - `src/lib/storage/s3.mjs` (+ `s3.d.ts`): `s3ConfigFromEnv()`, `signS3Request()`, `s3PutObject()`, `s3DeleteObject()`, `s3GetObjectResponse()`.
  - `src/lib/storage/objects.ts`: điều phối `STORAGE_DRIVER` (`local` | `s3`) trong `putObject`, `deleteObject`, `objectResponse`.
  - `src/lib/auth/origin.ts`: hỗ trợ `VERCEL_ENV=preview`, `VERCEL_BRANCH_URL`, `VERCEL_URL`.
  - `src/lib/auth/ip.ts`: `extractClientIp(headers)`.
  - `src/lib/auth/store.ts` & `actions.ts`: kiểm tra và lưu `request_ip_hash` trong `issueEmailToken`.
- **UI:**
  - Không thêm màn hình mới. Giao diện `/admin/lessons` đã ẩn nút chạy pipeline kèm ghi chú "Chỉ chạy được ở máy local." khi `NOIDI_ADMIN_PIPELINE` tắt (đã kiểm ở code hiện có); vẫn chụp kiểm tra UI trên `/login` và `/admin/lessons` ở 375/768/1280 px ở Pha 3b.
- **Dịch vụ ngoài, biến môi trường:**
  - Đã có trong repo (chỉ cần cấu hình giá trị staging ở Vercel Preview khi developer triển khai): `DATABASE_URL`, `AUTH_SECRET`, `SMTP_URL`, `EMAIL_FROM`.
  - Mới thêm vào `.env.example`: `STORAGE_DRIVER`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `AUTH_EMAIL_IP_MAX_PER_HOUR`.
  - Dịch vụ ngoài developer tạo tay theo README (không lưu khóa trong repo): Vercel Git integration, Neon Postgres 17 staging, Cloudflare R2 staging bucket, Resend SMTP staging.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| 1. Project Vercel nối Git integration; mỗi PR có link preview; không token Vercel trong repo/CI | Hướng dẫn nối Git integration trong README; kiểm tra repo không chứa `VERCEL_TOKEN` hay cấu hình token trong `.github/workflows/` | Kiểm tra bằng `rg` + kiểm tay sau khi developer nối Vercel |
| 2. Preview dùng Postgres 17 staging (Neon), S3 staging (R2), SMTP staging (Resend); khóa chỉ ở Vercel Preview; tên biến trong `.env.example` | Ghi đầy đủ tên biến và giá trị mẫu vào `.env.example` và bảng biến Preview trong README; không tái dùng biến production | Unit test kiểm tra config + kiểm tay trên Vercel dashboard |
| 3. `src/lib/storage/objects.ts` có driver S3-compatible (mặc định local) với `putObject`/`deleteObject`/`objectResponse` và URL ký; media seed đưa lên kho staging bằng lệnh README | Viết `s3.mjs` + tích hợp vào `objects.ts` + cập nhật `seed-storage.mjs` & `lesson-publish.mjs` + hướng dẫn lệnh trong README | Unit test Vitest (mock/local HTTP server cho S3: PUT, overwrite=false → EEXIST, GET 200/206/404/416, DELETE, signed URL) |
| 4. Role `noidi_app` tồn tại trên DB staging; `npm run db:test` đạt | Baseline migration tự tạo khi có `CREATEROLE`; README ghi lệnh SQL tạo tay khi thiếu `CREATEROLE` và lệnh chạy `npm run db:test` | `npm run db:check` trên Postgres local + kiểm tay trên DB staging trống |
| 5. `resolveAppOrigin` dùng `VERCEL_BRANCH_URL`/`VERCEL_URL` khi `VERCEL_ENV=preview`; giới hạn gửi thư theo IP; Google OAuth tắt trên preview | Sửa `origin.ts`; thêm migration + giới hạn IP trong `store.ts`/`actions.ts`; ghi rõ tắt Google OAuth ở README | Unit test `origin.test.ts`, `ip.test.ts` + DB integration test `store.db.test.ts` |
| 6. Migration áp lên staging bằng 1 lệnh trong README; không lệnh nào ghi production | Ghi lệnh `DATABASE_URL=<staging> npm run db:migrate` và `npm run db:seed` trong README; `reset.mjs` đã chặn host remote mặc định | `npm run db:check` + kiểm tay với DB staging |
| 7. Mở preview trên iPhone thật qua HTTPS, trình duyệt hỏi quyền micro | Ứng dụng chạy trên HTTPS của Vercel Preview; bước Shadowing đã gọi `getUserMedia` | Kiểm tay trên iPhone thật sau khi PR có link preview (checklist PR) |
| 8. Trên preview cờ pipeline tắt; cấp admin staging bằng lệnh README | `pipelineEnabled()` mặc định `false`; README ghi lệnh `DATABASE_URL=<staging> npm run admin:grant -- <email>` | Unit test `flag.test.ts` + kiểm tra UI `/admin/lessons` ở Pha 3b |
| 9. README và `docs/context/architecture.md` mô tả staging; mẫu PR có ô "Đã xem link preview" | Cập nhật `README.md`, `docs/context/architecture.md`, `.github/pull_request_template.md`, `docs/agents/templates/pr-body.md` | Kiểm tra nội dung file + kiểm tra diff |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client gửi header `Origin: https://evil.example` lên Vercel Preview | `resolveAppOrigin` không bao giờ trả `evil.example`: link email trỏ về `https://<VERCEL_BRANCH_URL>`, còn `/api/*` so `origin !== expected` trả `403` | Unit test `origin.test.ts` |
| Thiếu biến môi trường (cổng chặn): `STORAGE_DRIVER=s3` thiếu `S3_*`, hoặc `STORAGE_DRIVER=invalid`, hoặc `VERCEL_ENV=preview` thiếu cả `APP_URL`/`VERCEL_BRANCH_URL`/`VERCEL_URL`, hoặc thiếu `NOIDI_ADMIN_PIPELINE` | Mọi cổng đều fail-closed: driver S3 ném lỗi ngay (không rơi về local), `resolveAppOrigin` trả `null`, `pipelineEnabled()` trả `false` | Unit test `objects.test.ts`, `s3.test.ts`, `origin.test.ts`, `flag.test.ts` |
| Dữ liệu gửi ra ngoài / lưu DB (PII & bí mật) | Không lưu IP thô vào `auth.email_tokens` (chỉ lưu HMAC-SHA256); không ghi `S3_SECRET_ACCESS_KEY`/`DATABASE_URL` password vào log lỗi; `recordings` vẫn chỉ đọc qua URL ký ngắn hạn ở server | Unit test `s3.test.ts`, DB test `store.db.test.ts`, rà soát code log |
| Ghi đè bản ghi giọng nói trên S3 (`putObject("recordings", ..., { overwrite: false })`) | Gửi `If-None-Match: *`; S3 trả `412` → ném lỗi có `code: "EEXIST"`, khớp hoàn toàn driver local | Unit test `s3.test.ts` + `objects.test.ts` |
| Spam gửi thư từ 1 IP tới nhiều email khác nhau hoặc gửi đồng thời | Khóa advisory `auth-ip:` trước `auth-email:` tránh deadlock; chặn khi đạt 15 thư/giờ/IP kể cả khi đổi email; gửi SMTP lỗi gọi `discardEmailToken` không tính vào hạn mức | DB integration test `store.db.test.ts` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Khác biệt nhỏ trong AWS Signature V4 giữa R2 / AWS S3 / MinIO (ví dụ `x-amz-content-sha256`, encode đường dẫn, path-style) | Viết chuẩn SigV4 (SHA-256 payload thật cho `PUT`, `UNSIGNED-PAYLOAD` hoặc SHA-256 rỗng cho `GET`/`DELETE`, path-style mặc định), kiểm thử kỹ bằng test vector chuẩn AWS và mock HTTP server |
| Cold start Neon Postgres vượt quá 5 giây làm timeout lần gọi đầu trên Vercel Preview | Tăng `connectionTimeoutMillis` lên `10_000` ms trong `src/lib/db/pool.ts` và `db/scripts/lib.mjs` |
| Neon free tier có thể không cấp `CREATEROLE` hoặc không bật sẵn extension `pgtap` | Baseline migration đã bỏ qua `create role` nếu `noidi_app` tồn tại; README ghi rõ lệnh SQL tạo tay `noidi_app` và hướng dẫn kiểm `pgtap` |
| Ước lượng gốc 3 điểm tăng nhẹ do bổ sung driver S3 và giới hạn IP (theo ghi chú ADR 0003) | Giữ phạm vi chặt, không cài thêm gói npm nặng, chia bước rõ ràng để implement và test gọn |

## 10. Chia bước lớn

1. **Driver kho object S3-compatible**: viết `src/lib/storage/s3.mjs` (+ `s3.d.ts`) và tích hợp vào `src/lib/storage/objects.ts` kèm unit test đầy đủ (local + S3 qua HTTP server test).
2. **Script DB & Storage cho staging**: cập nhật `db/scripts/lib.mjs`, `seed-storage.mjs`, `lesson-publish.mjs`, `reset.mjs`, thêm `db/scripts/seed.mjs` (`npm run db:seed`) và tăng `connectionTimeoutMillis` lên `10_000`.
3. **Origin Vercel Preview & giới hạn gửi thư theo IP**: sửa `src/lib/auth/origin.ts`, thêm `src/lib/auth/ip.ts`, thêm migration `email_token_ip_limit.sql`, cập nhật `src/lib/auth/store.ts` và `actions.ts`, bổ sung unit test và DB integration test.
4. **Biến môi trường, tài liệu & mẫu PR**: cập nhật `.env.example`, `README.md`, `docs/context/architecture.md`, `.github/pull_request_template.md`, `docs/agents/templates/pr-body.md`.
5. **Xác minh toàn diện**: chạy `npm run check`, `npm run build`, `npm run db:check` (nếu Docker chạy) và kiểm tra UI bằng Playwright MCP ở 375/768/1280 px.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (đã có sẵn ở `/admin/lessons`, kiểm tra ở 375/768/1280 px)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
