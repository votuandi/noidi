# ADR 0003 · Chuyển từ Supabase sang PostgreSQL tự quản lý

- Trạng thái: chấp nhận
- Ngày: 2026-11-07
- Thay cho: phần "DB, đăng nhập, lưu trữ: Supabase" trong `docs/plan/03-software-plan.md` (E00-US02, E00-US03)

## Bối cảnh

Từ E00-US02/E00-US03, app dùng Supabase cho bốn việc: Postgres (12 + 3 bảng, RLS), Auth (link/mã 6 số qua email, Google), Storage (bucket `lessons` công khai, `recordings` riêng tư) và công cụ local (CLI, Studio, pgTAP, sinh kiểu). Người vận hành muốn dùng PostgreSQL thuần, không phụ thuộc nền tảng Supabase, và giữ nguyên dữ liệu đang có (33 tài khoản, 2 bài, tiến độ, điểm, media).

Trình duyệt chưa bao giờ gọi Supabase trực tiếp: mọi truy vấn đã chạy ở server (server component, server action, route handler) với cookie httpOnly. Vì vậy bỏ PostgREST không làm mất tính năng nào.

## Quyết định

1. **DB: PostgreSQL 17 thuần**, truy cập bằng `pg` (node-postgres 8.23.1) từ server. Local chạy bằng `compose.yaml` (image `postgres:17.11` + pgTAP, cổng 55432). Kết nối duy nhất `DATABASE_URL` (owner, bí mật, chỉ server).
2. **Giữ RLS làm lớp phòng thủ thứ hai.** Role `noidi_app` (nologin) thay cho `anon`/`authenticated`. Mọi truy vấn thay mặt người dùng đi qua `withUser(user, fn)` (`src/lib/db`): một transaction `set local role noidi_app` + `app.user_id`/`app.user_email`. `auth.uid()`/`auth.email()` đọc hai biến đó, nên policy và RPC giữ nguyên cách viết. Việc hệ thống (đăng nhập, phiên, script, seed) dùng `system(fn)` với quyền owner (tương đương service role cũ). GRANT tường minh: role app mặc định không có quyền gì.
3. **Auth tự viết, nhỏ, trong `src/lib/auth/`** thay vì thêm thư viện auth:
   - Bảng `auth.users`, `auth.identities`, `auth.sessions`, `auth.email_tokens` (chỉ owner đọc ghi).
   - Email: mã 6 số + link một lần, HMAC-SHA256 (`AUTH_SECRET`), hết hạn 1 giờ, tối đa 5 lần nhập sai, thư mới vô hiệu thư cũ, giới hạn 1 thư/`AUTH_EMAIL_COOLDOWN_SECONDS` và 5 thư/giờ mỗi email. Gửi qua SMTP (`nodemailer` 10.1.7); local dùng Mailpit trong compose. `/auth/confirm` vẫn chỉ tiêu token khi POST.
   - Google: OAuth 2.0 code + PKCE S256 + state trong cookie ký HMAC; đọc userinfo OIDC; gộp theo email đã xác minh.
   - Phiên: token ngẫu nhiên 256 bit trong cookie httpOnly `noidi_session` (SameSite Lax, Secure ở production), DB chỉ giữ SHA-256; hạn 60 ngày, trượt (gia hạn tối đa mỗi ngày một lần). Proxy chỉ kiểm tra lạc quan (có cookie); DAL kiểm thật mỗi request.
   - Link đăng nhập và redirect Google dùng `APP_URL` (bắt buộc ở production) để chặn giả Host/Origin.
4. **Storage: lớp `src/lib/storage/objects.ts`** với driver thư mục local (`STORAGE_DIR`, mặc định `.storage/`). `lessons` phục vụ công khai ở `/media/lessons/<đường dẫn>` (route handler, Range, cache immutable); `recordings` chỉ đọc bằng URL ký HMAC ≤ 1 giờ ở `/media/recordings/…`, ghi không ghi đè. Triển khai trên Vercel (E08-US01) thêm driver S3-compatible (Cloudflare R2 hoặc tương đương) sau cùng interface — đây là việc của E08-US01.
5. **Công cụ:** migration SQL trong `db/migrations/` chạy bằng `db/scripts/migrate.mjs` (ghi vết `meta.schema_migration`); pgTAP chạy bằng `db/scripts/test.mjs`; kiểu dòng sinh từ `information_schema` bằng `db/scripts/db-types.mjs` → `src/lib/db/types.ts` (CI `--check`). Sáu migration thời Supabase gộp thành `20261107150000_baseline.sql`.
6. **Chuyển dữ liệu:** `npm run db:import-supabase` chép toàn bộ `auth.users`, `auth.identities`, 15 bảng public và file Storage, giữ nguyên id và thời gian (micro giây), trong một transaction, so số dòng. Đã đối chiếu checksum từng bảng và từng file: khớp. Phiên đăng nhập cũ không chuyển; người dùng đăng nhập lại một lần. Bản sao lưu đầy đủ của Supabase nằm ở `backups/` (gitignore).

## Hệ quả

- Bỏ `@supabase/ssr`, `@supabase/supabase-js`, CLI `supabase`; thêm `pg`, `nodemailer`, `@types/pg`.
- Biến môi trường mới: `DATABASE_URL`, `STORAGE_DIR`, `AUTH_SECRET`, `APP_URL`, `SMTP_URL`, `EMAIL_FROM`, `AUTH_EMAIL_COOLDOWN_SECONDS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Bỏ `NEXT_PUBLIC_SUPABASE_*`, `SUPABASE_SECRET_KEY`.
- Google: redirect URI đổi thành `<APP_URL>/auth/callback` — cập nhật trong Google Cloud Console.
- Không còn Supabase Studio: xem dữ liệu bằng `docker compose exec db psql -U noidi noidi` hoặc client Postgres bất kỳ (TablePlus, DBeaver, pgAdmin).
- Không có giới hạn tần suất theo IP (Supabase có sẵn); thêm ở E08-US01 trước khi mở staging công khai.
- Triển khai (E08): Postgres được quản lý (ví dụ Neon/Supabase-Postgres-only/RDS — chỉ cần Postgres 17 + quyền tạo role), object storage S3-compatible, nhà cung cấp SMTP. Production phải `create role noidi_app` trước migration nếu role chạy migration không có quyền CREATEROLE (migration tự tạo khi có quyền).

## Phương án đã cân nhắc

| Phương án | Lý do không chọn |
| --- | --- |
| Giữ Supabase | Người vận hành muốn Postgres thuần, không khóa vào nền tảng |
| Better Auth / Auth.js | Thêm thư viện lớn và bảng theo quy ước của thư viện; khó giữ link chỉ tiêu bằng POST và id cũ; phạm vi cần (email OTP/link, Google, phiên DB) nhỏ, tự viết kiểm soát và test được hết |
| ORM (Drizzle/Prisma/Kysely) | Thêm phụ thuộc và lớp sinh mã; SQL tham số hóa + kiểu sinh từ `information_schema` đủ cho quy mô hiện tại. Có thể xem lại khi số bảng/truy vấn tăng mạnh |
| Bỏ RLS, chỉ kiểm quyền ở DAL | Mất lớp phòng thủ thứ hai và toàn bộ test pgTAP đang có; giữ RLS gần như không tốn thêm công |
| Lưu file trong Postgres (bytea) | Bản ghi giọng nhiều và nặng làm phình DB, sao lưu chậm |
