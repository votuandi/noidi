## E08-US01 · Môi trường staging: preview mỗi PR trên Vercel, Postgres và kho file staging

<!-- Link trong PR phải là link tuyệt đối: https://github.com/votuandi/noidi/blob/<branch>/<đường dẫn> -->
Story: [E08-US01](https://github.com/votuandi/noidi/blob/story/e08-us01-moi-truong-staging-preview-moi-pr/docs/plan/stories/E08-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e08-us01-moi-truong-staging-preview-moi-pr/docs/work/E08-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e08-us01-moi-truong-staging-preview-moi-pr/docs/work/E08-US01/cooking.md)

### Tóm tắt

Hoàn thiện hạ tầng mã nguồn, migration, script đồng bộ và tài liệu cho môi trường staging (Vercel Preview + Postgres 17 staging trên Neon + kho object S3-compatible trên Cloudflare R2 + SMTP trên Resend). Bổ sung driver S3 thuần Node (AWS SigV4) sau cùng interface `src/lib/storage/objects.ts` (`STORAGE_DRIVER=local|s3`), mở rộng `resolveAppOrigin` cho `VERCEL_ENV=preview`, thêm giới hạn gửi thư đăng nhập theo IP (lưu HMAC-SHA256 `request_ip_hash`), cập nhật script `db:seed` / `db:seed:storage` / `lesson-publish`, tài liệu `README.md` / `docs/context/architecture.md` và ô "Đã xem link preview" trong mẫu PR.

### Tiêu chí chấp nhận

- [x] AC 1 — Hướng dẫn nối Vercel Git integration trong `README.md`; không có token Vercel trong repo hay `.github/workflows/`.
- [x] AC 2 — Khai báo đầy đủ biến staging (Postgres Neon, S3 R2, SMTP Resend) trong `.env.example` và bảng biến Vercel Preview ở `README.md`.
- [x] AC 3 — Driver S3-compatible trong `src/lib/storage/s3.mjs` + `objects.ts` (`putObject`, `deleteObject`, `objectResponse`, URL ký), kèm `db:seed` / `db:seed:storage` hỗ trợ S3 (`s3.test.ts` 8/8, `objects.test.ts` & `recordings.test.ts` 28/28).
- [x] AC 4 — Migration tạo `noidi_app` khi có `CREATEROLE`, hướng dẫn tạo tay trong `README.md` khi thiếu; `npm run db:check` (migration + pgTAP + types + DB tests) đạt.
- [x] AC 5 — `resolveAppOrigin` hỗ trợ `VERCEL_ENV=preview` (`VERCEL_BRANCH_URL`/`VERCEL_URL`, `origin.test.ts` 12/12); giới hạn gửi thư theo IP trong `auth.email_tokens` (`ip.test.ts` 3/3 + `store.db.test.ts`); tắt Google OAuth trên preview.
- [x] AC 6 — Lệnh áp migration (`DATABASE_URL=<staging> npm run db:migrate`) và nạp dữ liệu mẫu (`npm run db:seed`) ghi rõ trong `README.md`; không lệnh nào ghi production.
- [ ] AC 7 — Mở link preview trên iPhone thật qua HTTPS và kiểm tra trình duyệt hỏi quyền micro (developer kiểm tay sau khi nối Vercel Git integration).
- [x] AC 8 — Cờ `NOIDI_ADMIN_PIPELINE` tắt mặc định trên preview; lệnh `DATABASE_URL=<staging> npm run admin:grant -- <email>` ghi trong `README.md`.
- [x] AC 9 — `README.md` và `docs/context/architecture.md` mô tả staging; `.github/pull_request_template.md` và `docs/agents/templates/pr-body.md` đã thêm ô "Đã xem link preview".

### Cách kiểm thử

```bash
npm run check
npm run build
npm run db:start
npm run db:reset
npm run db:check
npm run db:seed
# Kiểm tay sau khi nối Vercel Git integration + điền biến Preview (Neon/R2/Resend):
# 1. Mở link preview của PR trên iPhone qua HTTPS, đăng nhập email, nghe bài ở /library và thử bước Shadowing (hỏi quyền micro).
# 2. Cấp admin staging bằng `DATABASE_URL=<staging> npm run admin:grant -- <email>`, mở /admin/lessons kiểm tra nút pipeline bị ẩn kèm "Chỉ chạy được ở máy local."
```

### Giao diện

Đã kiểm tra `/login` (375×812, 768×1024, 1280×800 px) và bảo vệ phiên trên `/library`, `/admin/lessons` khi tắt `NOIDI_ADMIN_PIPELINE`: 0 lỗi console/network, không tràn ngang, 0 chỗ lệch.

### Thay đổi dữ liệu / môi trường

- Migration: có — `db/migrations/20261218120000_email_token_ip_limit.sql` (thêm cột `request_ip_hash` và partial index `email_tokens_ip_idx` trên `auth.email_tokens`), đã cập nhật `src/lib/db/types.ts`.
- Biến môi trường mới (đã thêm vào `.env.example`): `STORAGE_DRIVER`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `AUTH_EMAIL_IP_MAX_PER_HOUR`.

### Rủi ro và việc còn lại

- Phần hạ tầng ngoài (nối Vercel Git integration, tạo Neon Postgres 17 staging, Cloudflare R2 staging bucket, Resend SMTP staging, điền biến môi trường Preview và kiểm thử trên iPhone thật) do developer thực hiện theo hướng dẫn trong `README.md`.
- `next build` lần đầu hiển thị cảnh báo bảo mật một lần của Next.js 16.4 (`SecurityFatalError`) rồi đạt ở lần chạy lại; không nâng cấp gói trong PR này để giữ phạm vi story.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau vòng 1 (0 blocker, 0 major, 2 minor đã sửa ngay, 1 nit); chi tiết ở [review.md](https://github.com/votuandi/noidi/blob/story/e08-us01-moi-truong-staging-preview-moi-pr/docs/work/E08-US01/review.md) và comment review trên PR.
