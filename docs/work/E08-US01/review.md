---
id: E08-US01
verdict: approved
round: 1
reviewer: antigravity
updated: 2026-12-18
---

# Review · E08-US01 · vòng 1

## Tóm tắt

PR đáp ứng đầy đủ các tiêu chí chấp nhận thuộc phạm vi code, migration, script, kiểm thử và tài liệu của E08-US01 (phần nối hạ tầng Vercel/Neon/R2/Resend và thử iPhone thật đã có hướng dẫn chi tiết và ô checklist PR theo đúng ranh giới bảo mật trong plan). Toàn bộ 5 tình huống trong Trọng tâm review đều được xử lý chặt chẽ (fail-closed, không lưu IP thô, khóa advisory chống deadlock, `If-None-Match: *` → `EEXIST`, chống giả mạo `Origin` trên Vercel Preview) và các lệnh xác minh đều xanh. Không có phát hiện `blocker` hay `major`, chỉ có 2 `minor` và 1 `nit` nhỏ.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Project Vercel nối Git integration; mỗi PR có link preview; không token Vercel trong repo/GitHub Secrets | đạt (phần repo) / kiểm tay hạ tầng | `README.md:89-91` hướng dẫn Git integration; `rg "VERCEL_TOKEN"` trên `.github/`, `src/`, `db/`, `scripts/`, `.env.example` trả 0 kết quả. Phần tạo project trên Vercel Dashboard kiểm tay theo `plan.md` mục 3 #7. |
| 2. Preview dùng Postgres 17 staging (Neon), S3 staging (R2), SMTP staging; khóa chỉ ở Vercel Preview; tên biến trong `.env.example` | đạt | `.env.example:7-27` ghi đủ biến mới không có `NEXT_PUBLIC_`; `README.md:93-113` liệt kê bảng biến scope Preview tách biệt production; `src/lib/storage/s3.test.ts` kiểm tra config và không lộ secret trong lỗi. |
| 3. `src/lib/storage/objects.ts` có driver S3-compatible (mặc định local) với `putObject`/`deleteObject`/`objectResponse` và URL ký; lệnh đưa media seed lên staging | đạt | `src/lib/storage/s3.mjs`, `src/lib/storage/s3.d.ts`, `src/lib/storage/objects.ts:19-91`; `db/scripts/lib.mjs:132-161`, `db/scripts/seed-storage.mjs:8-24`, `db/scripts/lesson-publish.mjs:24`, `db/scripts/seed.mjs`, `README.md:130-132`. Test: `src/lib/storage/s3.test.ts` và `src/lib/storage/objects.test.ts` (HTTP server giả lập S3: PUT, `overwrite: false` → `EEXIST`, GET 200/206/404/416, DELETE, signed URL). |
| 4. Role `noidi_app` tồn tại trên DB staging; `npm run db:test` đạt | đạt (local) / kiểm tay staging | Baseline migration tự tạo nếu có `CREATEROLE`; `README.md:119-129` hướng dẫn tạo tay `create role noidi_app nologin noinherit;` và chạy `npm run db:test`; `node scripts/agents/verify.mjs db` (gồm pgTAP) ĐẠT. |
| 5. `resolveAppOrigin` dùng `VERCEL_BRANCH_URL`/`VERCEL_URL` khi `VERCEL_ENV=preview` kèm test; SMTP staging; giới hạn gửi thư theo IP; Google OAuth tắt trên preview | đạt | `src/lib/auth/origin.ts:42-54` + `src/lib/auth/origin.test.ts:17-90`; `db/migrations/20261218120000_email_token_ip_limit.sql`, `src/lib/auth/ip.ts`, `src/lib/auth/ip.test.ts`, `src/lib/auth/store.ts:22-79`, `src/lib/auth/actions.ts:40-43`, `src/lib/auth/store.db.test.ts:62-84`; `README.md:105-113`. |
| 6. Migration áp lên staging bằng một lệnh trong README; không lệnh nào ghi lên production | đạt | `README.md:117,128` ghi lệnh `DATABASE_URL="<staging-url>" npm run db:migrate` cùng cảnh báo không ghi lên production. |
| 7. Mở preview trên iPhone thật qua HTTPS, trình duyệt hỏi quyền micro | không kiểm được trong agent (kiểm tay) | `README.md:137-143` ghi đủ 4 bước tự kiểm trên Safari iOS; cần developer xác nhận sau khi nối Vercel và đánh dấu ô trên PR. |
| 8. Trên preview cờ pipeline tắt; cấp admin staging bằng lệnh ghi trong README | đạt | `pipelineEnabled()` mặc định `false` (`src/features/admin/pipeline/flag.test.ts`); `README.md:112,134` ghi không đặt `NOIDI_ADMIN_PIPELINE` và lệnh `admin:grant`. |
| 9. README và `docs/context/architecture.md` mô tả staging; mẫu PR có ô "Đã xem link preview" | đạt | `README.md:87-144`, `docs/context/architecture.md`, `.github/pull_request_template.md:21`, `docs/agents/templates/pr-body.md:23`. |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT (`node scripts/agents/verify.mjs lint`) |
| types | ĐẠT (`node scripts/agents/verify.mjs types`) |
| test | ĐẠT (`node scripts/agents/verify.mjs test`) |
| schema / seed / skills | ĐẠT (`node scripts/agents/verify.mjs schema seed skills`) |
| db (migration, pgTAP, db-types, `*.db.test.ts`) | ĐẠT (`node scripts/agents/verify.mjs db`) |
| build | ĐẠT (theo `implement-report.md` dòng 21; không chạy lại trong vòng review do không đổi code) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `README.md:61` | Bảng lệnh mô tả `npm run db:seed` là "Nạp `db/seed.sql` không xóa schema", trong khi `db/scripts/seed.mjs:6-32` thực tế đọc trực tiếp `listSeedLessons()` (`db/seed/lessons`) và insert `on conflict (slug) do nothing` thay vì thực thi `db/seed.sql`. | Đổi mô tả ở `README.md:61` thành "Nạp bài mẫu còn thiếu từ `db/seed/lessons` (không xóa schema) + đồng bộ media seed lên kho (local hoặc S3)". | điều phối viên | đã sửa |
| 2 | minor | `src/lib/storage/s3.mjs:48-58` | `s3ConfigFromEnv` chưa chặn `S3_ENDPOINT` chứa query (`?`), hash (`#`) hoặc thông tin đăng nhập (`user:pass@`); nếu dán nhầm sẽ tạo URL hỏng khi nối `/${bucket}/${key}` ở dòng 69. | Thêm kiểm tra `if (parsed.search || parsed.hash || parsed.username || parsed.password)` và ném `Error` rõ ràng. | điều phối viên | đã sửa |
| 3 | nit | `src/lib/storage/s3.mjs:68-69` | `encodeURIComponent` không percent-encode 5 ký tự `! ' ( ) *` theo chuẩn RFC 3986 của AWS SigV4 (chưa ảnh hưởng hiện tại vì `isValidObjectPath` chỉ cho `[A-Za-z0-9._-/]`). | Nếu tái sử dụng `signS3Request` rộng hơn, tách helper `encodeRfc3986` thay cho `encodeURIComponent`. | điều phối viên | — |

Mốc diff của vòng này: `cb3c30b..a7712ea`.

## Kiểm tra UI

Story không thêm màn hình hay component UI mới. Theo `docs/work/E08-US01/implement-report.md:33-47`, implementer đã chụp kiểm tra bằng Playwright Chromium headless ở `375×812`, `768×1024`, `1280×800` cho `/login`, `/library`, `/admin/lessons`: 0 tràn ngang, 0 lỗi console/network, chuyển hướng bảo vệ phiên đúng.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/login` | đạt | đạt | đạt | 0 tràn ngang, 0 lỗi console/network, a11y cơ bản đạt |
| `/library` | đạt | — | đạt | Chưa đăng nhập chuyển hướng đúng sang `/login?next=%2Flibrary` |
| `/admin/lessons` | — | — | đạt | Chưa đăng nhập chuyển hướng đúng sang `/login?next=%2Fadmin%2Flessons` |
