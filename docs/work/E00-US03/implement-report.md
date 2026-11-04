
## Codex · implement · 2026-11-03 22:27

### Các bước đã xong (số bước + file đã đổi)

**7/8 bước đã đánh dấu `[x]`: 1–5, 7, 8.**

- Bước 1: `supabase/scripts/lib.mjs`, `seed-sql.mjs`; sinh lại `supabase/seed.sql`.
- Bước 2–3: `supabase/scripts/seed-storage.mjs`, `db-types.mjs`.
- Bước 4: `package.json`, `scripts/agents/verify.mjs`.
- Bước 5: `eslint.config.mjs`; `src/lib/supabase/client.ts`, `recordings.ts`, `recordings.test.ts`.
- Bước 7: `.github/workflows/ci.yml`, `.env.example`.
- Bước 8: `README.md`, `docs/context/architecture.md`, `docs/context/conventions.md`, `docs/agents/setup.md`.
- Cập nhật checkbox trong `docs/work/E00-US03/cooking.md`.

Bước 6 đã tạo đủ 5 file `supabase/tests/00_schema.test.sql` đến `04_seed.test.sql`, chưa đánh dấu hoàn thành.

### Lệnh xác minh (lint, types, test, schema, pipeline, build: đạt/lỗi, trích lỗi ngắn)

`node scripts/agents/verify.mjs` — **đạt toàn bộ**: lint, types, test, schema, seed, pipeline, build.

Các kiểm tra riêng từng bước đều đạt, gồm syntax script, seed khớp và phát hiện lệch với mã thoát 1, tham số `nope` trả mã 2, kiểm tra CI.

### Chặn

Bước 6 chưa xác minh thực tế vì sandbox không có Docker. Điều phối viên cần chạy:

```bash
npm run db:reset && node scripts/agents/verify.mjs db
```

### Ghi chú cho reviewer (chỗ khó, giả định đã dùng)

- 5 file pgTAP có tổng 98 assert; đã kiểm tra tĩnh số assert khớp `plan()`.
- Giữ nguyên `database.types.ts` được cung cấp; việc kiểm tra kiểu khớp DB và tải audio thật cần Supabase local.
- Seed lấy phiên bản lớn nhất mỗi slug, bỏ bản cũ theo cooking.

## Điều phối viên · xác minh · 2026-11-04

- `node scripts/agents/verify.mjs`: đạt lint, types, test, schema, seed, pipeline, build.
- `npm run db:reset`: chạy trọn từ DB trống (2 migration, `seed.sql`, tải 4 file lên bucket `lessons`, audio public trả 200 `audio/mp4`).
- `node scripts/agents/verify.mjs db`: lần đầu lỗi ở `03_storage.test.sql` — Storage chặn `DELETE` trực tiếp bằng trigger `storage.protect_delete`. Sửa: đặt `set local storage.allow_delete_query = 'true'` trước lệnh xóa (đúng cách Storage API làm; RLS vẫn áp dụng). Sau sửa: 98 assert pgTAP đạt, kiểu DB khớp migration.
- Kiểm tay: thêm tạm cột vào `profile` → `db-types.mjs --check` thoát 1 với thông báo lệch; bỏ cột → đạt. Chủ nhân xóa được bản ghi của mình (chặn với người khác là do RLS).
- Kiểm tra UI: không áp dụng (story không có giao diện).
