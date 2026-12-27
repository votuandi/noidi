## Báo cáo triển khai · E08-US02

Người implement: Claude Code (cooking ghi `codex`; làm trực tiếp theo yêu cầu của người dùng).

### Các bước

- [x] **Bước 1 — `GET /api/health`:** `src/app/api/health/route.ts` + `route.test.ts` → 3/3 test đạt.
- [x] **Bước 2 — `ops:check-env`:** `src/lib/ops/prod-env.mjs`, `prod-env.d.ts`, `prod-env.test.ts`, `scripts/ops/prod-env-check.mjs`, `package.json` → 54/54 test đạt. Chạy CLI với env trống: exit 1, báo đủ 11 biến bắt buộc và 2 cảnh báo.
- [x] **Bước 3 — `db:migrate:status`:** `db/scripts/lib.mjs`, `db/scripts/migrate.mjs`, `package.json`, `src/lib/ops/migrate-status.test.ts` → 3/3 test đạt. Chạy thật trên Postgres local: 21 đã áp, 0 chờ áp.
- [x] **Bước 4 — Tài liệu:** `README.md` (6 tiểu mục production, bảng lệnh, mục CI), `docs/context/architecture.md` → `verify.mjs lint types test` đạt.

### Lệnh xác minh

- `node scripts/agents/verify.mjs` với `lint`, `types`, `test`, `schema seed skills`, `pipeline` → ĐẠT cả 7 mục. Chạy thành 5 tiến trình song song cho nhanh, cùng các mục như lệnh gộp.
- **Chưa chạy:** `build` (mục 8, 9 của cooking) và `verify.mjs db`, vì không nằm trong yêu cầu lần này. Do đó chưa xác nhận bằng build rằng `/api/health` không bị dựng tĩnh.

### Chặn

*(không có)*

### Ruling

- Ruling: import và mock `lib/db` bằng đường dẫn tương đối thay vì `@/lib/db` — `vitest.config.mts` không khai báo alias `@`, và route cron cùng loại cũng dùng đường dẫn tương đối — cái giá nếu sai: chỉ là khác kiểu import.
- Ruling: thêm JSDoc trong `prod-env.mjs` song song với `prod-env.d.ts` — `allowJs` khiến `tsc` có thể suy kiểu thẳng từ `.mjs`, giống `s3.mjs` — cái giá nếu sai: phải giữ hai nơi khớp nhau.
- Ruling: loopback gồm cả dải `127.x.x.x` và `[::1]`; host trống trong `DATABASE_URL`/`SMTP_URL` cũng là lỗi — `URL.hostname` giữ ngoặc vuông của IPv6, và `postgres:///db` sẽ nối về máy local — cái giá nếu sai: chặn chặt hơn spec một chút.
- Ruling: `redact()` che thêm `?password=` trong query — `pg` chấp nhận mật khẩu ở đó và CLI nay in mục tiêu ra stdout — cái giá nếu sai: không đáng kể, chỉ đổi chuỗi hiển thị.
- Ruling: `db:migrate` thường cũng in dòng `Mục tiêu:` (cooking cho phép) — giúp phát hiện trỏ nhầm DB — cái giá nếu sai: thêm một dòng log.
- Ruling: README ghi phải bấm **Promote to Production** hoặc **Undo Rollback** sau Instant Rollback, trong khi cooking viết merge `main` là đủ — theo hiểu biết của người implement, Vercel ngừng tự gán tên miền sau rollback; chưa đối chiếu tài liệu Vercel — cái giá nếu sai: thừa một thao tác.
- Ruling: README cảnh báo dump `--no-acl` thiếu GRANT cho `noidi_app` và hướng dẫn tạo role trước khi restore — policy RLS tham chiếu role này — cái giá nếu sai: thừa một bước khi diễn tập.

### Ghi chú cho reviewer

- Developer còn phải làm tay: cấu hình dịch vụ production, diễn tập khôi phục DB, thử Instant Rollback thật. README có hai bảng ghi kết quả, hiện để "chưa diễn tập" / "chưa thử"; AC 2 và AC 4 chưa hoàn tất cho tới khi điền.
- Giá và hạn mức gói ở tiểu mục 6 lấy từ cooking, chưa đối chiếu trang giá hiện tại.
- Không commit, không push. Không đụng `.agents/plugins/noidi/scripts/*`, `.claude/settings.json`.
