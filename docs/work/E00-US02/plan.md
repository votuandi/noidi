---
id: E00-US02
status: approved
updated: 2026-11-05
---

# Plan · E00-US02 · Đăng nhập, hồ sơ học và vai trò admin

## 1. Hiểu story

Người học đăng nhập bằng email (magic link hoặc mã 6 số trong cùng thư) hoặc Google, phiên giữ ít nhất 30 ngày, để cùng một tài khoản dùng được trên điện thoại và laptop. Lần đăng nhập đầu tự tạo dòng `profile`. Admin là tài khoản thường được cấp thêm quyền bằng một lệnh CLI (không có giao diện tự nâng quyền); `/admin` kiểm tra quyền ở server. Sau story này có: `/login`, trang chính tạm `/library`, `/settings` (email + đăng xuất), `/admin` tạm có cổng chặn, và các hàm server `getCurrentUser()` / `requireUser()` / `requireAdmin()` để E01-US08 dựng Admin CMS lên trên.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `supabase/migrations/20261103120000_core_schema.sql` | Bảng `profile` (`user_id` PK → `auth.users`, không có cột vai trò) | Thêm trigger tạo profile; không thêm cột role |
| `supabase/migrations/20261103120100_rls_and_storage.sql` | Chủ nhân có đủ 4 quyền trên `profile` và 7 bảng người dùng khác | Lý do không đặt vai trò trong `profile` (chủ nhân tự sửa được) |
| `supabase/tests/02_user_data.test.sql` | pgTAP "A không đọc/sửa/xóa dữ liệu B" cho mọi bảng người dùng; tự `insert into profile` sau khi tạo user | Phải sửa vì trigger mới đã tạo sẵn profile (trùng khóa) |
| `supabase/config.toml` | `[auth]` `site_url = http://localhost:8050`, `jwt_expiry = 3600`, refresh token xoay vòng, chưa có Google, chưa có mẫu thư, `[auth.sessions]` để trống (phiên không giới hạn) | Thêm Google (env), mẫu thư tiếng Việt, redirect URL |
| `src/lib/supabase/client.ts` | `createPublicSupabaseClient()` (supabase-js, không cookie) | Thêm client server/trình duyệt có cookie qua `@supabase/ssr` |
| `src/lib/supabase/recordings.ts` | Mẫu dùng khóa secret ở server | Tham khảo cách đọc `SUPABASE_SECRET_KEY` |
| `src/lib/analytics/posthog-config.ts`, `src/lib/observability/sentry-options.ts` | Đã cắt query/hash khỏi URL gửi PostHog; Sentry có `scrubSentryEvent` | `token_hash`, `code` không được lọt ra ngoài — kiểm lại |
| `src/app/page.tsx`, `src/app/layout.tsx` | Landing ở `/`, layout gốc | Không đổi landing; thêm route group `(app)` và `admin/` |
| `next.config.ts` | `cacheComponents`, `partialPrefetching` bật | Đọc phiên phải nằm sau `<Suspense>` (docs `authentication-with-cache-components.md`); middleware giờ là `src/proxy.ts` (docs `16-proxy.md`) |
| `src/components/ui/button.tsx` | Nút dùng chung | Dùng cho trang login/settings |
| `.env.example` | Có biến Supabase | Thêm biến Google OAuth |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Vai trò admin lưu ở đâu? | Bảng riêng `public.admin_user`; client chỉ đọc dòng của mình, không có policy ghi; hàm `public.is_admin()`; cấp/thu bằng `npm run admin:grant -- <email>` / `npm run admin:revoke -- <email>` (khóa secret) | Bạn |
| 2 | Đã có Google OAuth client chưa? | Chưa. `config.toml` đọc `env(...)`, README ghi cách tạo client; nút Google luôn hiện, thiếu cấu hình thì báo lỗi tiếng Việt rõ ràng; Google kiểm tay khi có khóa | Bạn |
| 3 | Thư email: chỉ link hay thêm mã? | Link + mã 6 số trong cùng thư; `/login` sau khi gửi hiện ô nhập mã | Bạn |
| 4 | Có thêm E2E? | Thêm `@playwright/test`, chỉ Chromium, chạy local `npm run e2e` (chưa vào CI); Safari desktop / Safari iOS kiểm tay | Bạn |
| 5 | "Trang chính của app" là route nào? | `/library`, trang tạm "Thư viện đang được xây" (E02-US02 thay nội dung) | Suy ra từ `architecture.md` + E02-US02 |
| 6 | Cách tạo `profile` lần đầu | Trigger `after insert on auth.users` (security definer, `on conflict do nothing`) — không phụ thuộc đường đăng nhập nào | Suy ra (an toàn nhất, một chỗ) |
| 7 | Phiên ≥ 30 ngày bằng cách nào | Refresh token Supabase không hết hạn (không đặt `[auth.sessions]`); cookie của `@supabase/ssr` có `maxAge` ≥ 30 ngày (mặc định 400 ngày, ghi rõ trong code); proxy làm mới token mỗi request | Suy ra từ config + thư viện |
| 8 | Chặn ở đâu | Proxy: chỉ làm mới phiên + chuyển hướng lạc quan khi chưa đăng nhập. Quyết định thật nằm ở server (DAL `requireUser`/`requireAdmin`) trong page, route handler, server action | Suy ra từ docs Next 16 |
| 9 | Non-admin vào `/admin` | Chuyển về `/library?notice=no-admin`, trang hiện thông báo "Bạn không có quyền vào trang quản trị." Chưa đăng nhập → `/login?next=/admin` | Suy ra từ user journey |
| 10 | Magic link đa trình duyệt | Mẫu thư dùng `token_hash` (`/auth/confirm` → `verifyOtp`) thay vì PKCE `code`, để mở link ở trình duyệt khác vẫn đăng nhập được; Google dùng `/auth/callback` (PKCE `exchangeCodeForSession`) | Suy ra từ tài liệu Supabase SSR |
| 11 | Menu tài khoản | Thanh trên của `(app)`: logo + nút tài khoản (chữ cái đầu email) mở menu: "Cài đặt", "Quản trị" (chỉ admin). Đăng xuất ở `/settings` | Suy ra từ user journey |
| 12 | Thư viện mới | `@supabase/ssr` (cookie phiên cho Next), `@playwright/test` (dev) — ghi trong cooking | Suy ra (bắt buộc cho SSR) + Bạn (#4) |

## 4. Phạm vi

**Trong phạm vi:**

- Migration: bảng `admin_user` + RLS + `is_admin()`; trigger tạo `profile`; test pgTAP mới và sửa test cũ.
- Script `admin:grant` / `admin:revoke`, ghi trong README.
- Client Supabase server/trình duyệt dùng cookie; `src/proxy.ts`; DAL `src/lib/auth/`.
- Route: `/login`, `/auth/confirm`, `/auth/callback`, `/library` (tạm), `/settings`, `/admin` (tạm, `noindex`).
- Mẫu thư magic link / xác nhận tiếng Việt (link + mã) cho Supabase local; cấu hình Google bằng env.
- Playwright Chromium: đăng nhập magic link và mã qua Mailpit, `/admin` chặn/cho qua, đăng xuất.
- Cập nhật `docs/context/architecture.md`, `.env.example`, README.

**Ngoài phạm vi:**

- Giao diện Admin CMS thật, menu trái, `/admin/dashboard` (E01-US08).
- Onboarding, chọn trình độ (E02-US01); thư viện thật (E02-US02); lưu/đồng bộ tiến độ bài (story người học sau).
- Cấu hình Google/thư trên staging, production (E08-US01/02).
- Đăng nhập bằng mật khẩu, Apple, xóa tài khoản, đổi email.
- Đổi landing (nút "Đăng nhập" trên header landing để sau).
- E2E trong CI.

**Anti-goal:** người dùng thường vẫn vào được dữ liệu/trang admin bằng cách gọi thẳng API hoặc server action, hoặc đăng nhập mất quá 30 giây vì link trong thư mở sai trình duyệt mà không có lối thoát.

## 5. Giải pháp

Dùng `@supabase/ssr` để phiên nằm trong cookie, đọc được ở server. `src/proxy.ts` gọi `supabase.auth.getClaims()` để làm mới token và ghi lại cookie; với `/library`, `/settings`, `/admin` khi không có phiên thì chuyển về `/login?next=<path>`. Lớp DAL `src/lib/auth/` (`server-only`) là nơi duy nhất quyết định: `getCurrentUser()` (React `cache`, trả `{ id, email, isAdmin }` gọn), `requireUser()`, `requireAdmin()` — đọc `admin_user` qua client có phiên của chính người đó (RLS chỉ trả dòng của mình). Mọi page/route/action dùng các hàm này, đặt sau `<Suspense>` theo Cache Components.

Đăng nhập email: server action `signInWithOtp` (`shouldCreateUser: true`, `emailRedirectTo` = `/auth/confirm?next=...`); thư có link `token_hash` và mã 6 số; nhập mã → server action `verifyOtp`. Google: server action `signInWithOAuth` → `/auth/callback` đổi `code`. `next` chỉ nhận đường dẫn nội bộ bắt đầu bằng một `/`. Đăng xuất: server action `signOut` ở `/settings`.

Vai trò admin: bảng `admin_user(user_id, granted_at, note)`, chỉ service role ghi; script Node dùng khóa secret tìm user theo email (user phải đăng nhập một lần trước) rồi thêm/xóa dòng. Thu quyền có hiệu lực ngay ở request kế tiếp.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Cột `profile.role` + thu quyền UPDATE cột | Dễ vỡ khi migration sau `grant` lại cả bảng; trộn dữ liệu chủ nhân sửa được với dữ liệu phân quyền |
| `app_metadata.role` trong JWT | Thu quyền phải chờ token hết hạn (tới 1 giờ) |
| Tạo `profile` ở callback của app | Bỏ sót nếu user tạo bằng đường khác (script, Studio, OTP); trigger bao hết |
| Magic link PKCE (`code`) mặc định | Mở thư trên trình duyệt khác thì thiếu code verifier → lỗi |
| Kiểm admin trong proxy | Proxy không dành cho truy vấn DB; vẫn phải kiểm ở page/action nên chỉ thêm chỗ sai |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** `public.admin_user (user_id uuid PK → auth.users ON DELETE CASCADE, granted_at timestamptz default now(), note text)`; RLS bật, policy `select` cho `authenticated` với `user_id = auth.uid()`, không policy ghi; `revoke insert, update, delete` khỏi `anon`, `authenticated`. Hàm `public.is_admin() returns boolean` (`stable`, `security definer`, `search_path = ''`). Trigger `public.handle_new_user()` trên `auth.users` tạo `profile`. Cập nhật `database.types.ts`.
- **API / server:** `src/proxy.ts`; route handler `GET /auth/confirm`, `GET /auth/callback`; server action gửi thư, xác minh mã, đăng nhập Google, đăng xuất; DAL `src/lib/auth/`; script `supabase/scripts/admin-role.mjs` (`grant`/`revoke`).
- **UI:** `/login` (email + nút Google → trạng thái "Đã gửi thư" có ô mã 6 số, gửi lại, đổi email; lỗi: email sai định dạng, mã sai/hết hạn, Google chưa cấu hình, link hỏng/hết hạn); thanh trên + menu tài khoản trong `(app)`; `/library` tạm + băng thông báo `no-admin`; `/settings` (email, nút Đăng xuất); `/admin` tạm ("Khu quản trị đang được xây", `noindex`). Đã đăng nhập vào `/login` → `/library`.
- **Dịch vụ ngoài, biến môi trường:** Supabase Auth local (đã có), Mailpit local (có sẵn trong Supabase CLI). Mới: `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` (CLI Supabase đọc, chưa có — bạn tạo sau). Dùng lại `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (script).

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Magic link và Google trên Chrome, Safari desktop, Safari iOS | `token_hash` + mã 6 số; Google OAuth PKCE | E2E Chromium (link + mã qua Mailpit); tay: Safari desktop, Safari iOS (qua IP LAN), Google khi có khóa |
| Phiên ≥ 30 ngày; có nút đăng xuất | Refresh token không giới hạn; cookie `maxAge` ≥ 30 ngày; proxy làm mới; `signOut` ở `/settings` | Unit: tùy chọn cookie ≥ 2 592 000 s; E2E: cookie `sb-*` có `expires` ≥ 30 ngày, đăng xuất xong vào `/settings` bị đưa về `/login` |
| Lần đầu tạo `profile` | Trigger trên `auth.users` | pgTAP: thêm user → có đúng 1 dòng profile; E2E: user mới đăng nhập xong có profile (đọc bằng khóa secret) |
| Cấp admin bằng lệnh ghi trong README; kiểm quyền ở server | `npm run admin:grant`; `requireAdmin()` trong `/admin` | Unit: `requireAdmin` chuyển hướng đúng khi không phải admin/chưa đăng nhập; E2E: user thường → `/library?notice=no-admin`, sau `admin:grant` vào được; tay: chạy lệnh theo README |
| A không đọc dữ liệu B (test RLS); user thường không tự gán admin qua API | RLS sẵn có + `admin_user` không có policy ghi | pgTAP: A không thấy dòng `admin_user`/`profile` của B; A `insert`/`update`/`delete` `admin_user` → lỗi hoặc 0 dòng; `is_admin()` của A = false; test cũ 02 vẫn xanh |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi API bằng khóa công khai + phiên của mình: `insert into admin_user` cho chính mình, `upsert`, gọi RPC lạ, sửa `profile` | Bị chặn (42501 hoặc 0 dòng); không có hàm RPC nào nâng quyền | pgTAP với `role authenticated` |
| `next` độc hại: `//evil.com`, `https://evil.com`, `/\evil.com`, `%2F%2Fevil` | Bỏ qua, về `/library` | Unit cho hàm làm sạch `next` |
| Thiếu biến môi trường Supabase (hoặc DB tắt) → cổng `/admin`, `(app)` | Cổng **đóng**: không render nội dung admin, chuyển `/login` hoặc báo lỗi; không coi lỗi truy vấn `admin_user` là admin | Unit: `requireAdmin` khi client ném lỗi / truy vấn lỗi → không cho qua |
| SDK/framework tự gắn vào payload: `token_hash`, `code`, email trong URL gửi PostHog/Sentry | Route handler chuyển hướng ngay, không render trang có token; URL đã cắt query; email không vào sự kiện | Đọc `posthog-config.ts`/`sentry-options.ts`; E2E/tay xem URL cuối không còn `token_hash`/`code` |
| Server action dưới `/admin` hoặc đăng xuất gọi trực tiếp (POST tay) không qua UI | Action tự gọi `requireUser`/`requireAdmin` | Review code: mọi action trong story gọi DAL đầu hàm |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Cache Components báo lỗi build khi đọc cookie ngoài `<Suspense>` hoặc redirect sau khi stream | Theo đúng docs `authentication-with-cache-components.md`; đọc phiên trong component con có `Suspense`; `next build` trong xác minh |
| Supabase local gửi thư "xác nhận đăng ký" thay vì "magic link" cho user mới | Tùy biến cả hai mẫu (`confirmation`, `magic_link`) cùng định dạng link + mã |
| Giới hạn tần suất gửi thư / OTP làm E2E chập chờn | Mỗi test dùng email riêng; ghi giới hạn local trong cooking nếu cần nâng |
| Trigger trên `auth.users` lỗi làm hỏng đăng ký | `security definer`, `search_path = ''`, `on conflict do nothing`; pgTAP |
| Test pgTAP cũ trùng khóa `profile` | Đổi sang `update`/`on conflict` trong `02_user_data.test.sql` |
| Playwright cần tải Chromium (mạng) | Điều phối viên cài trước pha implement |

## 10. Chia bước lớn

1. DB: migration `admin_user` + `is_admin()` + trigger profile; sửa/thêm pgTAP; `db:reset`, `db:types`.
2. Cấu hình Supabase: mẫu thư tiếng Việt (link + mã), Google qua env, redirect URL; `.env.example`.
3. Lớp auth: client SSR, `src/proxy.ts`, DAL, làm sạch `next`, unit test.
4. Route + UI: `/login`, `/auth/confirm`, `/auth/callback`, `(app)` layout + menu tài khoản, `/library`, `/settings`, `/admin`.
5. Script `admin:grant` / `admin:revoke` + README.
6. Playwright Chromium + spec `e00-us02-auth.spec.ts`; cập nhật `architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (hoặc story không có UI)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (3–5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
