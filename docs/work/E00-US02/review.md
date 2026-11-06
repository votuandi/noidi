---
id: E00-US02
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-06
---

# Review · E00-US02 · vòng 2

## Tóm tắt

Vòng này chỉ review diff `c02b5f2..51d5695`. #1 sửa đúng hướng. `GET /auth/confirm` giờ chỉ render nút. Chỉ POST qua server action `confirmEmailLink` mới gọi `verifyOtp`. E2E có ca giả lập trình quét GET trước rồi người dùng vẫn đăng nhập được. Các minor #3–#8 đã sửa đúng như đề xuất, không thấy hồi quy hay test bị nới lỏng. #2 hoãn chờ chủ dự án kiểm tay, theo quyết định, nên không chặn verdict phần code. Có thêm 1 minor (breadcrumb Sentry vẫn giữ `token_hash`) và 3 nit, không cái nào chặn.

Đã soát riêng ba lỗ có thể mở ra ở trang xác nhận:

- **Login CSRF:** form POST cross-site bị chặn nhờ server action kiểm Origin/Host. Còn lại kiểu dụ người dùng tự bấm nút (#16).
- **Open redirect:** `next` qua `safeNextPath` hai lần (`page.tsx:31`, `actions.ts:99`).
- **Rò token qua Referer:** trang chỉ tải tài nguyên cùng origin. Referrer-Policy mặc định của trình duyệt chỉ gửi origin sang PostHog. PostHog cắt query khỏi `$current_url`/`$referrer`.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Magic link và Google hoạt động trên Chrome, Safari desktop, Safari iOS | không kiểm được (một phần) | Chrome, link: E2E "magic link tạo hồ sơ…" (mở link → bấm "Xác nhận đăng nhập" → `/settings`) và "GET link hai lần vẫn đăng nhập được". Chrome, mã: không đổi. Google, Safari: chờ kiểm tay (#2, hoãn) |
| Phiên ≥ 30 ngày; có nút đăng xuất | đạt | Như vòng 1. E2E thêm `cookie.httpOnly === true` (`tests/e2e/e00-us02-auth.spec.ts:28`). Proxy làm mới cả `/login` (`src/proxy.ts:6-9`) |
| Lần đăng nhập đầu tạo `profile` | đạt | Không đổi so với vòng 1 |
| Cấp admin bằng lệnh ghi trong README; kiểm quyền ở server | đạt | Không đổi so với vòng 1 |
| A không đọc dữ liệu B (test RLS); không tự gán admin qua API | đạt | Không đổi so với vòng 1 |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT (reviewer chạy) |
| types | ĐẠT (reviewer chạy) |
| test | ĐẠT (reviewer chạy) |
| verify đầy đủ (schema, seed, skills, pipeline, build) | ĐẠT (điều phối viên chạy) |
| e2e | 7 đạt, 1 skip (Google tắt), 0 lỗi WebServer (điều phối viên chạy) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/app/auth/confirm/route.ts` (cũ) | `GET /auth/confirm` tiêu thụ token. Trình quét link email công ty làm chết cả link lẫn mã; còn có login CSRF không cần bấm | Trang có nút xác nhận + server action, POST mới gọi `verifyOtp` | implementer | **đã sửa**. `route.ts` đã xóa. `src/app/auth/confirm/page.tsx:21-33` kiểm `token_hash`/`type` và render form (sai tham số → `/login?error=link`), `noindex, nofollow` (`:10-13`), `searchParams` nằm trong `Suspense`. `src/lib/auth/actions.ts:85-100` kiểm lại tham số; `redirect` nằm ngoài `try`; lỗi/throw → `/login?error=link`; `next` qua `safeNextPath`. E2E: ca link thành công và link hỏng có bước bấm nút. Ca mới "GET link hai lần…" dùng `request` riêng (không cookie), kiểm GET trả 200 ở `/auth/confirm`, có `noindex`, chưa có cookie phiên, bấm xong vào `/settings` |
| 2 | major | AC1 | Chưa có bằng chứng Google, Safari desktop, Safari iOS | Kiểm tay, ghi kết quả vào `implement-report.md`, `pr-body.md` | điều phối viên (bạn kiểm tay) | **hoãn (chờ kiểm tay)**. PR giữ nháp theo quyết định. Khi kiểm Safari nhớ đi cả đường link mới: mở link → bấm nút |
| 3 | minor | `src/lib/observability/sentry-options.ts` | `request.url`, `query_string`, `referer` có thể mang token sang Sentry | Cắt query/hash, xóa `query_string`, `referer`; thêm test | điều phối viên | **đã sửa** (`sentry-options.ts:8-13`, test `sentry-options.test.ts:27-35`). Breadcrumb chưa được lọc, xem #14 |
| 4 | minor | `src/proxy.ts`, `src/app/login/page.tsx` | `/login` ngoài matcher, làm mới token ở RSC không ghi được cookie | Thêm `/login` vào matcher, `requireSession: false` | điều phối viên | **đã sửa**. `src/proxy.ts:6,9`; `proxy-session.ts:9` (thiếu env → `next()`, không lặp chuyển hướng), `:34` (không chuyển hướng khi chưa đăng nhập). Chưa có unit cho nhánh `requireSession: false`, nhưng mọi E2E đi qua `/login` khi chưa đăng nhập nên đã phủ |
| 5 | minor | `src/lib/supabase/server.ts`, `proxy-session.ts` | Cookie phiên `httpOnly: false` | Bật `httpOnly` | điều phối viên | **đã sửa**. `SESSION_COOKIE_OPTIONS` (`client.ts:13`) dùng ở `server.ts:11` và `proxy-session.ts:13`. `@supabase/ssr` gộp với `DEFAULT_COOKIE_OPTIONS` (`cookies.js:223-230`), `maxAge` vẫn 400 ngày. E2E kiểm `httpOnly`. Còn thiếu `secure`, xem #17 |
| 6 | minor | `src/app/login/login-form.tsx` | Lỗi `?error=` nằm cuối thẻ | Đưa lên đầu `EmailStep` | điều phối viên | **đã sửa** (`login-form.tsx:28`). E2E link hỏng vẫn tìm thấy alert trong `main` |
| 7 | minor | `src/app/login/login-form.tsx` | Ô nhập thiếu `aria-invalid`/`aria-describedby` | Gắn id cho alert, nối với ô | điều phối viên | **đã sửa** (`:38`, `:67`; id `login-email-error`, `login-code-error`; thuộc tính bỏ hẳn khi không có lỗi) |
| 8 | minor | `playwright.config.ts:13-15` | Chú thích ngược với `reuseExistingServer: true` | Sửa chú thích | điều phối viên | **đã sửa** |
| 9 | nit | `src/lib/auth/next-path.ts:7-10` | URL tuyệt đối khác domain → `/` thay vì `/library` | | điều phối viên | hoãn (bỏ qua theo quyết định) |
| 10 | nit | `src/lib/auth/current-user.test.ts:48-50` | Test thời hạn cookie đặt sai file | | điều phối viên | hoãn (bỏ qua theo quyết định) |
| 11 | nit | `src/components/app/account-menu.tsx:40` | `aria-controls` trỏ tới phần tử chưa có | | điều phối viên | hoãn (bỏ qua theo quyết định) |
| 12 | nit | `src/lib/auth/actions.ts` | Giới hạn theo IP tính theo IP server Next | Ghi vào rủi ro PR / E08-US01 | điều phối viên | hoãn (ghi rủi ro PR theo quyết định) |
| 13 | nit | `src/lib/supabase/proxy-session.ts` | Chưa test đường làm mới access token hết hạn | | điều phối viên | hoãn (bỏ qua theo quyết định) |
| 14 | minor | `src/lib/observability/sentry-options.ts:33-35` | Mới, nối tiếp #3. `beforeBreadcrumb` chỉ bỏ `console`/`ui.input`. Breadcrumb `navigation` (`data.from`/`data.to`) và `fetch`/`xhr` (`data.url`, gồm cả POST server action tới `/auth/confirm?token_hash=…`) vẫn giữ nguyên query. Nếu có lỗi phía client trên trang xác nhận trước khi bấm, `token_hash` còn sống đi kèm event lên Sentry. Sau khi bấm thì token đã dùng, hết giá trị. Khả năng thấp vì trang gần như tĩnh | Trong `beforeBreadcrumb`, với `breadcrumb.data` có `url`, `from`, `to` kiểu chuỗi thì gán `value.split(/[?#]/, 1)[0]`. Thêm 1 ca vào `sentry-options.test.ts` (breadcrumb navigation `to: "/auth/confirm?token_hash=x"` → `"/auth/confirm"`) | điều phối viên | mới |
| 15 | nit | `docs/work/E00-US02/pr-body.md:7`, `docs/context/architecture.md:16` | Mới. Tài liệu vẫn ghi "route `/auth/confirm`" / "server action/route handler", chưa nói xác nhận link phải bấm nút và lý do (trình quét link). Story sau dễ đổi lại thành route GET | Sửa thành "trang `/auth/confirm` có nút, POST server action mới đổi token; GET không tiêu thụ token vì trình quét link email" ở cả hai chỗ | điều phối viên | mới |
| 16 | nit | `src/app/auth/confirm/page.tsx:21-33` | Mới, rủi ro còn lại của #1. Người đang đăng nhập mở link do người khác gửi (chứa token của tài khoản kẻ xấu), bấm nút là bị chuyển sang tài khoản đó mà không có cảnh báo. Giờ cần nạn nhân tự bấm nên khó khai thác hơn nhiều, và trang không biết email của token trước khi xác minh | Ghi vào rủi ro PR. Tùy chọn: nếu `getCurrentUser()` có người dùng thì hiện thêm dòng "Bạn đang đăng nhập; xác nhận sẽ chuyển sang tài khoản trong thư" | điều phối viên | mới |
| 17 | nit | `src/lib/supabase/client.ts:13` | Mới. `SESSION_COOKIE_OPTIONS` không đặt `secure`, nên cookie phiên trên production thiếu cờ Secure (mặc định `@supabase/ssr` cũng không đặt). Hosting chỉ chạy HTTPS nên rủi ro thấp | `{ httpOnly: true, secure: process.env.NODE_ENV === "production" }` | điều phối viên | mới |

Mốc diff của vòng này: `c02b5f2..51d5695`.

## Kiểm tra UI

Reviewer mở `/auth/confirm?token_hash=khong-hop-le&type=email&next=%2F%2Fevil.com` ở 375 px bằng Playwright MCP và chỉ xem, không bấm. Kết quả:

- Tiêu đề trang "Xác nhận đăng nhập · NóiĐi".
- Logo, h1, đoạn mô tả và một nút "Xác nhận đăng nhập" nằm trong khung thẻ giống `/login`.
- Console không có lỗi hay cảnh báo.
- Mở bằng GET không chuyển hướng và không làm đổi phiên.

Không chụp lại 768/1280 px vì bố cục dùng đúng khung `max-w-md` của `/login`.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/auth/confirm` | đạt | không kiểm | không kiểm | khung thẻ và token giống `/login` |
| `/login?error=link` | đạt (theo E2E) | | | lỗi đã lên đầu khối (#6) |

## Quyết định của chủ dự án (2026-11-06)

- #1: **sửa ngay** theo đề xuất trong bảng (trang `/auth/confirm` có nút xác nhận + server action, POST mới tiêu thụ token). Người sửa: implementer (Codex). Cập nhật E2E link và thêm ca "GET link hai lần vẫn đăng nhập được". Chuỗi chữ mới đặt trong `src/content/auth.ts`; giao diện trang theo khung thẻ của `/login` (token trong `globals.css`).
- #2: chủ dự án kiểm tay Google/Safari sau; PR giữ nháp tới khi có kết quả.
- #5: **bật `httpOnly: true`** cho cookie phiên — điều phối viên sửa.
- #3, #4, #6, #7, #8: điều phối viên sửa. Implementer **không** sửa các file: `src/lib/observability/sentry-options*.ts`, `src/proxy.ts`, `src/lib/supabase/proxy-session.ts`, `src/lib/supabase/server.ts`, `src/app/login/login-form.tsx`, `playwright.config.ts`.
- #9–#13: nit, bỏ qua; #12 ghi vào rủi ro PR.

## Sau vòng 2 (điều phối viên)

- #14 đã sửa: `scrubBreadcrumb` cắt query/hash ở `data.url|from|to` (+ test).
- #15 đã sửa: `architecture.md` và `pr-body.md` nêu GET `/auth/confirm` không tiêu thụ token và lý do.
- #16: ghi vào rủi ro PR. #17 đã sửa: `secure: NODE_ENV === "production"`.
- Xác minh: lint types test ĐẠT; e2e 7 đạt / 1 skip.
