---
id: E00-US02
verdict: changes-requested
round: 1
reviewer: claude
updated: 2026-11-06
---

# Review · E00-US02 · vòng 1

## Tóm tắt

Phần bảo mật cốt lõi làm chắc. `safeNextPath` chặn được mọi biến thể open redirect tôi thử thêm (`/\t/evil.com`, `/.//evil.com`, `/a/..//evil.com`, `http://x//evil.com`). Quyền admin chỉ kiểm ở server và đóng khi có lỗi. Bảng `admin_user` có RLS, ghi bị thu quyền và có pgTAP chứng minh. Không thêm thư viện ngoài cooking. Proxy và Cache Components dùng đúng quy ước Next 16.

Còn hai vấn đề mức major:

- Link trong thư bị tiêu thụ ngay ở `GET /auth/confirm`. Trình quét link của email công ty (Outlook Safe Links, cổng bảo mật) mở trước sẽ làm chết cả link lẫn mã 6 số, mà người dùng mục tiêu là người đi làm, hay dùng email công ty.
- AC1 chưa có bằng chứng cho đường Google thành công, Safari desktop và Safari iOS.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Magic link và Google hoạt động trên Chrome, Safari desktop, Safari iOS | không kiểm được (một phần) | Chrome, link: E2E "magic link tạo hồ sơ, giữ phiên ít nhất 30 ngày và đăng xuất". Chrome, mã: E2E "mã 6 số đăng nhập và next độc hại không chuyển ra ngoài". Google: chỉ có đường "chưa bật" (`src/lib/auth/google.test.ts`); E2E Google bị skip ở lần chạy cuối; đường thành công `signInWithGoogle` → `/auth/callback` → `exchangeCodeForSession` (`src/app/auth/callback/route.ts:5-18`) chưa từng được chạy. Safari desktop/iOS: chưa kiểm tay (implement-report, "Giữ nguyên"). Xem #2 |
| Phiên ≥ 30 ngày; có nút đăng xuất | đạt | E2E kiểm cookie `sb-*-auth-token*` có `expires` > now + 30 ngày, đăng xuất về `/login`, vào lại `/settings` thì bị chặn. Unit `DEFAULT_COOKIE_OPTIONS.maxAge` ≥ 30 ngày (`src/lib/auth/current-user.test.ts:48-50`). `[auth.sessions]` để trống. Proxy làm mới token (`src/lib/supabase/proxy-session.ts:11-31`). Nút đăng xuất ở `src/app/(app)/settings/page.tsx:14-16`, `signOut` dùng scope local (`src/lib/auth/actions.ts:85-93`) |
| Lần đăng nhập đầu tạo `profile` | đạt | Trigger `on_auth_user_created` (`supabase/migrations/20261105120000_auth_profile_admin.sql:9-31`). pgTAP "user mới có đúng 1 dòng profile". E2E `profileCount(email) === 1` |
| Cấp admin bằng lệnh ghi trong README; kiểm quyền ở server | đạt | README mục "Đăng nhập và quyền admin (local)". `supabase/scripts/admin-role.mjs`. `requireAdmin` (`src/lib/auth/session.ts:23-29`) chạy trước khi render nội dung (`src/app/admin/page.tsx:9-18`). `is_admin` lỗi hoặc ném → `false` (`src/lib/auth/current-user.ts:9-15`, có unit test). E2E "cổng admin và menu cập nhật sau khi cấp rồi thu quyền" |
| A không đọc dữ liệu B (test RLS); không tự gán admin qua API | đạt | `supabase/tests/02_user_data.test.sql`. `supabase/tests/05_auth.test.sql`: insert, upsert, update, delete `admin_user` → 42501; B không thấy dòng của A; anon bị chặn; không có cột `role` trong `profile`. `verify.mjs db` đạt 124 ca (điều phối viên chạy) |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT (reviewer chạy) |
| types | ĐẠT (reviewer chạy) |
| test | ĐẠT (reviewer chạy) |
| schema, seed, skills, pipeline | ĐẠT (reviewer chạy) |
| build | ĐẠT (điều phối viên chạy; reviewer không chạy lại) |
| db (pgTAP) | ĐẠT 124 ca (điều phối viên chạy sau `db:reset`) |
| e2e | 6 đạt, 1 skip (điều phối viên chạy; ca Google tắt bị skip vì local đang bật Google) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/app/auth/confirm/route.ts:5-19`, `supabase/templates/magic-link.html:10`, `confirmation.html:10` | `GET /auth/confirm` gọi `verifyOtp` ngay khi URL được mở. Trình quét link của email công ty (Microsoft Defender Safe Links, Proofpoint, Mimecast…) GET trước mọi link trong thư, nên token bị tiêu thụ trước khi người dùng bấm. Mã 6 số trong cùng thư dùng chung bản ghi OTP nên cũng chết; "Gửi lại thư" lại bị quét lần nữa. Kết quả: người dùng email công ty không đăng nhập được bằng email, dù đây đúng là nhóm người dùng mục tiêu ("người Việt đi làm"). Cùng lỗ này còn cho phép login CSRF: kẻ xấu gửi link chứa token của tài khoản hắn để nạn nhân đăng nhập nhầm vào tài khoản đó. Rủi ro này không có trong plan §9 | Để GET không tiêu thụ token. Thay `route.ts` bằng `src/app/auth/confirm/page.tsx`: trang chỉ đọc `token_hash`, `type`, `next` (trong `Suspense`) và render một nút "Xác nhận đăng nhập" (form POST tới server action `confirmEmailLink`). Action kiểm `type`, gọi `verifyOtp({ token_hash, type })`, lỗi thì `redirect("/login?error=link")`, đúng thì `redirect(safeNextPath(next))`. Trang đặt `robots: noindex` và không gửi pageview kèm query (PostHog đã cắt query). Sửa E2E link: mở link → bấm nút → `/settings`; thêm ca "GET link hai lần vẫn đăng nhập được" (lần GET đầu giả lập trình quét). Nếu bạn chọn hoãn, ghi rủi ro vào plan và PR | implementer | |
| 2 | major | AC1; `src/app/auth/callback/route.ts`, `src/lib/auth/actions.ts:61-83` | AC1 yêu cầu Google, Safari desktop và Safari iOS, nhưng chưa có bằng chứng nào. Đường Google thành công (lưu PKCE verifier trong cookie ở server action, `exchangeCodeForSession` ở callback, `next` đi qua `redirectTo`) chưa từng được chạy, kể cả thủ công. Đây là AC mức Must | Không cần sửa code trước. Kiểm tay theo README và ghi kết quả (ngày, trình duyệt, ảnh hoặc URL cuối) vào `implement-report.md` và `pr-body.md`: (a) Google trên Chrome với `next=/settings`, URL cuối không còn `code`; (b) Safari desktop: link + mã + đăng xuất; (c) Safari iOS qua LAN: mã 6 số. Lỗi gặp được thì mở phát hiện mới | điều phối viên (bạn kiểm tay) | |
| 3 | minor | `src/lib/observability/sentry-options.ts:4-20` | Plan §8 nêu lo ngại "SDK tự gắn `token_hash`/`code` vào payload", nhưng chưa có lớp lọc nào. `onRequestError = Sentry.captureRequestError` gửi `request.url` kèm query, còn `scrubSentryEvent` không cắt `request.url`, `request.query_string` hay header `referer`. Nếu có lỗi không bắt được trong `/auth/confirm` hoặc `/auth/callback`, token còn sống sẽ lọt ra Sentry. Khả năng xảy ra thấp vì code bọc `try` gần hết | Trong `scrubSentryEvent`: `delete event.request.query_string`; `event.request.url = event.request.url?.split(/[?#]/, 1)[0]`; xóa header `referer`. Thêm 1 ca vào `sentry-options.test.ts` | điều phối viên | |
| 4 | minor | `src/proxy.ts:8`, `src/app/login/page.tsx:17` | `/login` nằm ngoài matcher của proxy. `getCurrentUser()` → `getClaims()` trong Server Component sẽ tự làm mới token khi access token đã hết hạn, nhưng không ghi được cookie (`setAll` nuốt lỗi). Refresh token cũ đã bị xoay (`enable_refresh_token_rotation = true`), nên lần làm mới tiếp theo ở proxy chỉ thành công vì còn trong `refresh_token_reuse_interval = 10` giây. Hiện chạy được vì `/login` chuyển hướng ngay, nhưng an toàn của phiên 30 ngày đang dựa vào một cửa sổ 10 giây | Thêm `/login` vào matcher, và cho `updateSession(request, { requireSession: false })` chỉ làm mới cookie, không chuyển hướng. Hoặc ghi chú rõ ràng buộc này trong `architecture.md` để story sau không đọc phiên ở route ngoài matcher | điều phối viên | |
| 5 | minor | `src/lib/supabase/server.ts:10`, `src/lib/supabase/proxy-session.ts:11` | Cookie phiên dùng `DEFAULT_COOKIE_OPTIONS` của `@supabase/ssr`, tức `httpOnly: false` (`node_modules/@supabase/ssr/dist/main/utils/constants.js`). Cooking cấm `createBrowserClient`, nghĩa là JS trình duyệt không cần đọc token, vậy mà một lỗi XSS vẫn đọc được refresh token sống 400 ngày | Cần bạn quyết định vì lệch dòng "Không truyền `cookieOptions`" của cooking. Nếu đồng ý: truyền `cookieOptions: { httpOnly: true, secure: process.env.NODE_ENV === "production" }` ở cả hai chỗ (`maxAge` vẫn bị gói ép 400 ngày, test E2E cookie vẫn đạt). Story sau cần client trình duyệt thì bỏ lại | điều phối viên | |
| 6 | minor | `src/app/login/login-form.tsx:41` | Spec §6 ghi "lỗi từ URL `?error=` hiện trên khối email", nhưng lỗi đang nằm cuối thẻ, dưới dòng "Chưa có tài khoản?…" (`screens/login-error-link-375.png`). Với `?error=google`, thông báo cách nút Google cả form email | Đưa `<LoginAlert error={initialError} />` lên đầu `EmailStep`, trước form Google | điều phối viên | |
| 7 | minor | `src/app/login/login-form.tsx:37`, `:59` | Ô email và ô mã không có `aria-invalid` hoặc `aria-describedby` trỏ tới dòng lỗi. `role="alert"` có đọc lỗi một lần, nhưng khi focus lại ô thì không nghe lại được (web-design-guidelines: lỗi gắn với trường) | Gắn `id` cho `LoginAlert`; ô nhập nhận `aria-invalid={!!error}` và `aria-describedby` khi có lỗi | điều phối viên | |
| 8 | minor | `playwright.config.ts:13-15` | Chú thích ghi "Không dùng lại server đang chạy… cổng bị chiếm thì báo lỗi", nhưng giá trị là `reuseExistingServer: true` (điều phối viên đã đổi về đúng cooking và README). Chú thích sai sẽ dẫn người sau sửa ngược lại | Sửa chú thích: dùng lại server đang chạy ở 8050, server đó phải có `.env.local` trỏ Supabase local | điều phối viên | |
| 9 | nit | `src/lib/auth/next-path.ts:7-10` | URL tuyệt đối tới domain khác (`https://evil.com`) trả về `/` (landing) chứ không phải `/library` như plan §8 viết. Vẫn an toàn vì cùng origin | Đổi pathname rỗng hoặc `/` thành `DEFAULT_NEXT_PATH` khi đầu vào là URL tuyệt đối; hoặc bỏ qua | điều phối viên | |
| 10 | nit | `src/lib/auth/current-user.test.ts:48-50` | Test thời hạn cookie nằm ở cấp file trong test của DAL, khác vị trí `server.test.ts` mà cooking ghi (đã có Ruling) | Chuyển sang `src/lib/supabase/server.test.ts` khi tiện | điều phối viên | |
| 11 | nit | `src/components/app/account-menu.tsx:40` | `aria-controls={panelId}` trỏ tới phần tử không tồn tại khi menu đóng | Chỉ đặt `aria-controls` khi `open`, hoặc để panel luôn trong DOM với `hidden` | điều phối viên | |
| 12 | nit | `src/lib/auth/actions.ts:33`, `:53` | Mọi lời gọi `signInWithOtp`/`verifyOtp` đều đi từ server. Trên Supabase hosted, giới hạn theo IP (`sign_in_sign_ups`, `token_verifications`) sẽ tính theo IP của server Next chứ không theo người dùng. Local không ảnh hưởng | Ghi vào rủi ro của E08-US01 (staging): kiểm giới hạn và SMTP riêng trước khi mở cho người dùng | điều phối viên | |
| 13 | nit | `src/lib/supabase/proxy-session.ts:25-31` | Chưa có test cho đường làm mới access token hết hạn qua proxy, tức đường thật sự giữ phiên sau 1 giờ (`jwt_expiry = 3600`) | Có thể bổ sung E2E: đăng nhập, xóa cookie access token hoặc đặt `jwt_expiry` ngắn, rồi vào `/settings` vẫn vào được | điều phối viên | |

Mốc diff của vòng này: `0ea2419..c02b5f2`.

## Kiểm tra UI

Reviewer chỉ kiểm lại một phần. Playwright MCP trong phiên này không có thao tác click, và profile trình duyệt đã đăng nhập sẵn tài khoản `ui-…@test.local`. Đã xác nhận: người đã đăng nhập mở `/login?next=%2Fsettings` thì về `/settings`, mở `/login?error=link` thì về `/library` (chuyển hướng phía client sau khi stream, vỏ `/login` có nháy qua). Cấu trúc a11y của thanh trên, `/library` và `/settings` khớp spec. Bản sửa L1 (ô mã 24 px) và L2 (ẩn lỗi mã cũ sau khi gửi lại) có E2E kiểm trong ca "mã sai hiện hướng dẫn nhận mã mới". Ảnh trong `screens/` chụp trước hai bản sửa này.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/login` mặc định | đạt | đạt | đạt | theo kiểm tra UI 2026-11-06 |
| `/login?error=link` | lệch nhỏ | lệch nhỏ | lệch nhỏ | lỗi nằm cuối thẻ, không ở trên khối email (#6) |
| `/login` bước mã, mã sai, gửi lại | đạt | đạt | đạt | L1, L2 đã sửa, có E2E kiểm |
| `/library`, menu tài khoản, `/library?notice=no-admin` | đạt | đạt | đạt | L3 (logo 36 px) giữ theo spec "logo cỡ hiện có" |
| `/settings` | đạt | đạt | đạt | |
| `/admin` | đạt | đạt | đạt | `robots noindex, nofollow`, không có thanh trên đúng spec |

## Quyết định của chủ dự án (2026-11-06)

- #1: **sửa ngay** theo đề xuất trong bảng (trang `/auth/confirm` có nút xác nhận + server action, POST mới tiêu thụ token). Người sửa: implementer (Codex). Cập nhật E2E link và thêm ca "GET link hai lần vẫn đăng nhập được". Chuỗi chữ mới đặt trong `src/content/auth.ts`; giao diện trang theo khung thẻ của `/login` (token trong `globals.css`).
- #2: chủ dự án kiểm tay Google/Safari sau; PR giữ nháp tới khi có kết quả.
- #5: **bật `httpOnly: true`** cho cookie phiên — điều phối viên sửa.
- #3, #4, #6, #7, #8: điều phối viên sửa. Implementer **không** sửa các file: `src/lib/observability/sentry-options*.ts`, `src/proxy.ts`, `src/lib/supabase/proxy-session.ts`, `src/lib/supabase/server.ts`, `src/app/login/login-form.tsx`, `playwright.config.ts`.
- #9–#13: nit, bỏ qua; #12 ghi vào rủi ro PR.
