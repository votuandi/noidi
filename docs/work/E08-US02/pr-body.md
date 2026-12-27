## E08-US02 · Triển khai production và quay về bản trước

Story: [E08-US02](https://github.com/votuandi/noidi/blob/story/e08-us02-trien-khai-production-va-quay-ve-ban/docs/plan/stories/E08-US02.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e08-us02-trien-khai-production-va-quay-ve-ban/docs/work/E08-US02/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e08-us02-trien-khai-production-va-quay-ve-ban/docs/work/E08-US02/cooking.md)

### Tóm tắt

Hoàn thiện công cụ kiểm tra và tài liệu vận hành triển khai production trên Vercel cho nhánh `main`: thêm endpoint kiểm tra sức khỏe và phiên bản `GET /api/health` (`Cache-Control: no-store`, không lộ bí mật/lỗi nội bộ), công cụ kiểm tra cấu hình biến môi trường production `npm run ops:check-env` (fail-closed, chặn cờ fake/pipeline và trỏ nhầm `staging`/`localhost`/`*.vercel.app`), chế độ chỉ đọc `npm run db:migrate:status` kiểm tra migration chờ áp mà không tạo schema/bảng, và runbook production đầy đủ 6 phần trong `README.md` (biến môi trường, sao lưu/khôi phục DB tạm, quy trình migration expand-and-contract, Instant Rollback < 1 phút, đưa gói bài từ local lên production, đánh giá gói dịch vụ beta).

### Tiêu chí chấp nhận

- [x] AC 1 — `main` tự triển khai production; DB Postgres 17, kho S3, SMTP riêng; khóa chỉ ở Vercel Production; `APP_URL` là tên miền production (`src/lib/ops/prod-env.test.ts` 54/54, `src/app/api/health/route.test.ts` 3/3, `README.md`)
- [x] AC 2 — Sao lưu tự động (Neon PITR + `pg_dump`) và quy trình diễn tập khôi phục vào DB tạm ghi rõ trong `README.md` (developer diễn tập tay trên hạ tầng production)
- [x] AC 3 — Quy trình áp migration production (expand-and-contract, thứ tự so với deploy, ai chạy, kiểm tra trước/sau) + `npm run db:migrate:status` (`src/lib/ops/migrate-status.test.ts` 3/3); CI không chạy migration production
- [x] AC 4 — Quay về bản trước bằng một thao tác (Instant Rollback) + kiểm chứng release qua `GET /api/health` và runbook từng bước trong `README.md` (developer thử tay một lần trên Vercel Production)
- [x] AC 5 — Đánh giá gói Vercel (lưu ý Hobby chỉ phi thương mại & cron tối đa 1 lần/ngày vs cron `*/5 * * * *` trong `vercel.json` → cần Pro), Neon Postgres, Cloudflare R2 và Resend SMTP cho giai đoạn beta trong `README.md`

### Cách kiểm thử

```bash
node scripts/agents/verify.mjs lint types test schema seed skills pipeline build
# Kiểm tra CLI dry-run migration trên DB local (sau npm run db:start):
npm run db:migrate:status
# Kiểm tra bộ kiểm biến môi trường production (env trống phải exit 1):
npm run ops:check-env
```

### Giao diện

Không có màn hình UI mới (story thuần vận hành/hạ tầng, API health, CLI và tài liệu).

### Thay đổi dữ liệu / môi trường

- Migration: không
- Biến môi trường mới: không (dùng các biến đã khai báo trong `.env.example`)

### Rủi ro và việc còn lại

- Developer cần thực hiện phần thao tác trên hạ tầng ngoài (không lưu token/khóa trong repo): cấu hình biến Production trên Vercel, tạo project/bucket/SMTP production tách biệt staging, diễn tập khôi phục DB tạm một lần và thử bấm Instant Rollback thật một lần theo checklist trong `README.md`.

### Trước khi merge

- [x] Đã xem link preview (không đổi UI)
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [x] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` vòng 1 (0 blocker, 0 major; đã xử lý toàn bộ 4 minor + 2 nit trong commit bổ sung). Xem chi tiết trong [review.md](https://github.com/votuandi/noidi/blob/story/e08-us02-trien-khai-production-va-quay-ve-ban/docs/work/E08-US02/review.md) và comment review trên PR.
