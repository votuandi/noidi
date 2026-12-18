## Báo cáo triển khai · E08-US01

### Các bước đã xong

- [x] **Bước 1 — Driver S3-compatible thuần Node:** tạo `src/lib/storage/s3.mjs`, `src/lib/storage/s3.d.ts`, `src/lib/storage/s3.test.ts` (AWS SigV4 path-style, `s3ConfigFromEnv`, `signS3Request`, `s3PutObject`, `s3DeleteObject`, `s3GetObjectResponse`).
- [x] **Bước 2 — Tích hợp driver S3 vào `src/lib/storage/objects.ts`:** thêm `storageDriver` (fail-closed, mặc định `local`), tích hợp S3 cho `putObject`, `deleteObject`, `objectResponse`, bổ sung test với HTTP server giả lập S3 trong `src/lib/storage/objects.test.ts`.
- [x] **Bước 3 — Script DB/Storage staging và timeout kết nối Postgres:** tăng `connectionTimeoutMillis` lên `10_000` ở `src/lib/db/pool.ts` và `db/scripts/lib.mjs`; thêm `storageDriver` và `putStorageObject` trong `db/scripts/lib.mjs`; cập nhật `db/scripts/seed-storage.mjs` (`async`), `db/scripts/lesson-publish.mjs`, `db/scripts/reset.mjs`; tạo `db/scripts/seed.mjs` và thêm script `"db:seed"` vào `package.json`.
- [x] **Bước 4 — `resolveAppOrigin` cho Vercel Preview:** mở rộng `src/lib/auth/origin.ts` hỗ trợ `VERCEL_ENV=preview` (`VERCEL_BRANCH_URL` / `VERCEL_URL` chỉ nhận HTTPS sạch, fail-closed ở production) và bổ sung test trong `src/lib/auth/origin.test.ts`.
- [x] **Bước 5 — Migration và giới hạn gửi thư theo IP:** tạo `db/migrations/20261218120000_email_token_ip_limit.sql`, cập nhật `src/lib/db/types.ts` (`request_ip_hash: string | null`), tạo `src/lib/auth/ip.ts` + `src/lib/auth/ip.test.ts`, cập nhật `src/lib/auth/store.ts` (khóa advisory theo IP trước email, giới hạn `AUTH_EMAIL_IP_MAX_PER_HOUR` mặc định 15/giờ, lưu HMAC-SHA256) + `src/lib/auth/actions.ts` + test tích hợp DB trong `src/lib/auth/store.db.test.ts`.
- [x] **Bước 6 — Biến môi trường, tài liệu staging và mẫu PR:** cập nhật `.env.example`, `README.md` (lệnh `db:seed` và mục `## Môi trường staging (Vercel Preview)`), `docs/context/architecture.md`, `.github/pull_request_template.md`, `docs/agents/templates/pr-body.md`.

### Lệnh xác minh

- `node node_modules/vitest/vitest.mjs run src/lib/storage/s3.test.ts` → ĐẠT (8/8 tests)
- `node node_modules/vitest/vitest.mjs run src/lib/storage/objects.test.ts src/lib/storage/recordings.test.ts` → ĐẠT (28/28 tests)
- `node scripts/agents/verify.mjs types lint` → ĐẠT
- `node node_modules/vitest/vitest.mjs run src/lib/auth/origin.test.ts` → ĐẠT (12/12 tests)
- `node node_modules/vitest/vitest.mjs run src/lib/auth/ip.test.ts` → ĐẠT (3/3 tests)
- `node scripts/agents/verify.mjs lint types test schema seed skills` → ĐẠT
- `node scripts/agents/verify.mjs` → `lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline` ĐẠT (`build` lần đầu dừng do thông báo security nudge một lần của Next.js 16.4)
- `node scripts/agents/verify.mjs build` → ĐẠT

### Chặn

*(không có)*

### Ghi chú cho reviewer

- Ruling: Bổ sung chú thích JSDoc (`@typedef`, `@param`, `@returns`) trong `src/lib/storage/s3.mjs` song song với `src/lib/storage/s3.d.ts` — vì `tsconfig.json` bật `allowJs: true` và `moduleResolution: "bundler"` nên `import ... from "./s3.mjs"` khiến `tsc` suy luận kiểu trực tiếp từ `s3.mjs` thay vì `s3.d.ts` — cái giá nếu sai: cần giữ đồng bộ chữ ký JSDoc trong `s3.mjs` với `s3.d.ts` khi thay đổi API driver S3.
- Điều phối viên cần chạy `npm run db:reset` và `node scripts/agents/verify.mjs db` ngoài sandbox với Postgres local đang bật để xác minh migration mới, `db-types.mjs --check`, pgTAP và test tích hợp `store.db.test.ts`.
- Lưu ý: `next build` lần đầu báo cảnh báo bảo mật cho Next.js 16.4 (`SecurityFatalError` một lần) và thành công ở lần chạy lại; không nâng cấp gói theo quy tắc không cài/sửa dependency.

## Kiểm tra UI

- **Môi trường:** `NOIDI_ADMIN_PIPELINE=` (tắt mặc định), dev server `http://localhost:8050` (đã tắt sau khi kiểm tra).
- **Công cụ:** Playwright Chromium headless (MCP `noidi_playwright` báo thiếu binary hệ thống `/opt/google/chrome/chrome`, đã chạy bằng `node_modules/playwright` cùng bộ Chromium cài sẵn trong `~/.cache/ms-playwright/`).

| Màn hình / Route | Khổ (px) | Ảnh chụp | Kết quả | Ghi chú |
| --- | --- | --- | --- | --- |
| `/login` | `375×812` | `docs/work/E08-US01/screens/login-375x812.png` | Đạt | Không tràn ngang (`375/375`), 0 lỗi console/network; tiêu đề `h1`, `label[for="login-email"]`, input Email và 2 nút (`52px`) hiển thị rõ. |
| `/login` | `768×1024` | `docs/work/E08-US01/screens/login-768x1024.png` | Đạt | Không tràn ngang (`768/768`), 0 lỗi console/network; card căn giữa, nút và input rõ ràng. |
| `/login` | `1280×800` | `docs/work/E08-US01/screens/login-1280x800.png` | Đạt | Không tràn ngang (`1280/1280`), 0 lỗi console/network; bố cục cân đối, a11y cơ bản đạt (`lang="vi"`, có `h1`, label gắn đúng input). |
| `/library` | `375×812` | `docs/work/E08-US01/screens/library-375.png` | Đạt | Chưa đăng nhập → chuyển hướng đúng sang `/login?next=%2Flibrary` (bảo vệ phiên); không tràn ngang, 0 lỗi console/network. |
| `/library` | `1280×800` | `docs/work/E08-US01/screens/library-1280.png` | Đạt | Chưa đăng nhập → chuyển hướng đúng sang `/login?next=%2Flibrary` (bảo vệ phiên); không tràn ngang, 0 lỗi console/network. |
| `/admin/lessons` | `1280×800` | *(kiểm tra trực tiếp)* | Đạt | Chưa đăng nhập → chuyển hướng đúng sang `/login?next=%2Fadmin%2Flessons` (bảo vệ phiên); 0 lỗi console/network. |

**Tổng kết lệch UI:** 0 nặng · 0 vừa · 0 nhẹ.
