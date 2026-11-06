## E00-US02 · Đăng nhập, hồ sơ học và vai trò admin

Story: [E00-US02](https://github.com/votuandi/noidi/blob/story/e00-us02-dang-nhap-ho-so-hoc-va-vai-tro-admin/docs/plan/stories/E00-US02.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e00-us02-dang-nhap-ho-so-hoc-va-vai-tro-admin/docs/work/E00-US02/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e00-us02-dang-nhap-ho-so-hoc-va-vai-tro-admin/docs/work/E00-US02/cooking.md)

### Tóm tắt

Thêm đăng nhập bằng email (link hoặc mã 6 số) và Google, dùng Supabase qua `@supabase/ssr` với cookie. Mọi thao tác auth chạy ở server (server action, trang `/auth/confirm` và route `/auth/callback`), còn `src/proxy.ts` lo làm mới phiên. Có trang `/login`, khung app `(app)` gồm `/library` (tạm) và `/settings`, menu tài khoản có nút đăng xuất. `/admin` (tạm) được chặn ở server bằng `is_admin()`. Quyền admin chỉ cấp được bằng lệnh `npm run admin:grant|admin:revoke`.

### Tiêu chí chấp nhận

- [ ] Magic link và Google chạy được trên Chrome, Safari desktop, Safari iOS. Chrome: E2E cho link và mã đã đạt. Safari và Google thật chưa thử, cần **kiểm tay** theo README:
  - [ ] Google trên Chrome với `next=/settings`: URL cuối là `/settings`, không còn `code`.
  - [ ] Safari desktop: đăng nhập bằng link, bằng mã, rồi đăng xuất.
  - [ ] Safari iOS (qua LAN): đăng nhập bằng mã 6 số.
- [x] Phiên giữ ít nhất 30 ngày và có nút đăng xuất. E2E kiểm `expires` của cookie `sb-*-auth-token` > now + 30 ngày, rồi đăng xuất. Unit test chặn hồi quy `DEFAULT_COOKIE_OPTIONS.maxAge`.
- [x] Lần đăng nhập đầu tạo `profile`: trigger `on_auth_user_created` (pgTAP) và E2E `profileCount === 1`.
- [x] Admin cấp bằng lệnh ghi trong README, quyền kiểm ở server: `requireAdmin` gọi RPC `is_admin()`, mọi lỗi đều trả "không phải admin". E2E chạy grant, vào `/admin`, rồi revoke và bị chặn lại.
- [x] A không đọc được dữ liệu của B, user thường không tự nâng quyền: pgTAP `05_auth`, `02_user_data` (insert/update/delete `admin_user` → 42501).

### Cách kiểm thử

```bash
npm install
npm run db:reset              # Supabase local đang chạy
node scripts/agents/verify.mjs   # lint types test schema seed skills pipeline build
node scripts/agents/verify.mjs db
npm run e2e                   # Playwright Chromium, port 8050
```

Kiểm tay: mở `/login`, gửi link, mở thư trong Mailpit (`http://127.0.0.1:54324`), rồi bấm "Xác nhận đăng nhập". Cấp quyền bằng `npm run admin:grant -- <email>`.

### Giao diện

Đã kiểm `/login` (mặc định, đã gửi thư, mã sai, `?error=link`), `/library`, `/library?notice=no-admin`, `/settings` và `/admin` ở 375/768/1280 px bằng Playwright MCP. Lệch đã sửa:

- Ô mã 6 số chỉ 16 px, đã sửa về 24 px.
- Lỗi mã sai vẫn hiện sau khi gửi lại thư, đã sửa.

Giữ nguyên:

- Vùng chạm logo 36 px, vì spec giữ cỡ logo hiện có.
- `<title>` của `/library` và `/settings` dùng title gốc.

### Thay đổi dữ liệu / môi trường

- Migration: có, `20261105120000_auth_profile_admin.sql` (trigger tạo profile, bảng `admin_user`, hàm `is_admin()`).
- Biến môi trường mới: `SUPABASE_AUTH_EXTERNAL_GOOGLE_*` trong `supabase/.env.example` (dành cho CLI Supabase).
- Gói mới: `@supabase/ssr` 0.12.7, `@playwright/test` 1.64.1 (dev).

### Rủi ro và việc còn lại

- Chưa thử Safari desktop, Safari iOS và Google OAuth thật.
- Ca E2E "Google chưa cấu hình" tự bỏ qua khi máy local đã bật Google. Đường Google tắt có unit test `google.test.ts`.
- Đã thêm `await connection()` trong `getCurrentUser`, vì `getClaims()` đọc `Date.now()` mà Cache Components bắt buộc hoãn tới lúc có request.
- Mở link trong thư (GET `/auth/confirm`) không làm mất token, phải bấm nút (POST) mới đăng nhập. Nhờ vậy trình quét link của email công ty không làm hỏng link và mã.
- Rủi ro còn lại: người đang đăng nhập mà bấm xác nhận trên link do kẻ xấu gửi sẽ bị chuyển sang tài khoản của kẻ đó. Giờ nạn nhân phải tự bấm nút; chưa có cảnh báo riêng.
- Cookie phiên `httpOnly` và `secure` (production). Story sau nếu cần `createBrowserClient` thì phải xem lại.
- Trên Supabase hosted, giới hạn gửi thư theo IP sẽ tính theo IP của server. Cần ghi vào rủi ro của E08-US01.
- E2E chưa chạy trong CI (ngoài phạm vi story).

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

Review đạt sau 2 vòng (`docs/work/E00-US02/review.md`).
- Vòng 1: 2 major, 6 minor. #1 (trình quét link tiêu thụ token) đã sửa. #2 (kiểm tay AC1) đang chờ chủ dự án.
- Vòng 2: approved. Đã sửa thêm việc cắt query khỏi breadcrumb Sentry, thêm cookie `secure` và cập nhật tài liệu.

PR **giữ nháp** tới khi có kết quả kiểm tay AC1.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
