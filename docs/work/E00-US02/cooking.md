---
id: E00-US02
status: implemented
implementer: codex
updated: 2026-11-05
pr: https://github.com/votuandi/noidi/pull/10
---

# Cooking · E00-US02 · Đăng nhập, hồ sơ học và vai trò admin

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** client Supabase có cookie (`@supabase/ssr`), `src/proxy.ts`, lớp auth server (DAL), server action đăng nhập email (link + mã 6 số) / Google / đăng xuất, route `/auth/confirm`, `/auth/callback`, trang `/login`, `/library` (tạm), `/settings`, `/admin` (tạm), menu tài khoản, script `admin:grant|admin:revoke`, Playwright Chromium + spec E2E, README, `architecture.md`, `design-system.md`.

**Không làm:** UI Admin CMS thật, menu trái, `/admin/dashboard` (E01-US08); onboarding; thư viện thật; lưu tiến độ bài; staging/production; đổi landing; E2E trong CI; client Supabase ở trình duyệt (`createBrowserClient`) — mọi thao tác auth chạy ở server.

## 2. Chuẩn bị (điều phối viên đã làm)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| npm | `@supabase/ssr` | `0.12.7` (exact) | đã cài, có trong `package.json` |
| npm (dev) | `@playwright/test` | `1.64.1` (exact) | đã cài + đã tải Chromium |
| env (CLI Supabase) | `SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED`, `..._CLIENT_ID`, `..._SECRET` | `true`, `xxx.apps.googleusercontent.com`, `GOCSPX-xxx` | đặt trong `supabase/.env` (gitignore); bước 9 tạo `supabase/.env.example` |

### Đã chuẩn bị và sự thật đã kiểm

File đã làm sẵn — **không sửa**, sai thì báo Chặn:

| Đường dẫn | Nội dung |
| --- | --- |
| `supabase/migrations/20261105120000_auth_profile_admin.sql` | Trigger `on_auth_user_created` → `public.handle_new_user()` tạo `profile`; bảng `public.admin_user (user_id PK, note, granted_at)` RLS chỉ `select` dòng của mình, thu quyền ghi; hàm `public.is_admin() returns boolean` (security invoker, chỉ `authenticated`) |
| `supabase/tests/05_auth.test.sql`, `supabase/tests/02_user_data.test.sql` | pgTAP mới (22 ca) + sửa test cũ vì trigger đã tạo profile. `supabase test db`: 124 ca ĐẠT |
| `src/lib/supabase/database.types.ts` | Đã sinh lại: có `admin_user`, `Functions.is_admin` |
| `supabase/config.toml` | Redirect `http://localhost:8050/**`, `http://127.0.0.1:8050/**`; mẫu thư `magic_link` + `confirmation`; `[auth.external.google]` `enabled = false`, khóa qua `env(...)` |
| `supabase/templates/magic-link.html`, `confirmation.html` | Thư tiếng Việt: nút link `{{ .SiteURL }}/auth/confirm?token_hash=…&type=email&next={{ .RedirectTo }}` + mã `{{ .Token }}` |

Sự thật đã kiểm trên máy:

- Link trong thư có dạng `http://localhost:8050/auth/confirm?token_hash=<hex>&type=email&next=http%3a%2f%2f127.0.0.1%3a8050%2fadmin%3fa%3d1` — `next` là **URL tuyệt đối** đã mã hóa (= `emailRedirectTo`), không phải path.
- `verifyOtp({ type: "email", token_hash })` và `verifyOtp({ type: "email", email, token })` đều tạo phiên. Dùng lại link/mã hoặc mã sai → lỗi status 403, `code: "otp_expired"`.
- Gửi lại thư trong vòng 1 s → status 429, `code: "over_email_send_rate_limit"`. Local không giới hạn số thư/giờ.
- User mới qua `signInWithOtp` nhận mẫu `magic_link` (không phải `confirmation`).
- JWT local ký `ES256` → `auth.getClaims()` kiểm cục bộ qua JWKS. Chữ ký: `getClaims(jwt?, options?)` (`node_modules/@supabase/auth-js/dist/main/GoTrueClient.d.ts:2563`); trả `{ data: { claims: { sub, email, … } } | null, error }`.
- `GET {SUPABASE_URL}/auth/v1/settings` (header `apikey: <publishable>`) trả `{"external":{"google":false,…}}` khi chưa bật Google, `true` khi `supabase/.env` có `SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED=true` (CLI tự đọc `supabase/.env` và ghi đè `enabled`).
- `@supabase/ssr`: cookie phiên luôn có `maxAge = 400 ngày`, kể cả khi truyền `cookieOptions` (`node_modules/@supabase/ssr/dist/main/cookies.js:227-231`, `utils/constants.js:10`); `DEFAULT_COOKIE_OPTIONS` được export từ gói gốc. `setAll(cookies, headers)` nhận thêm header chống cache phải gắn vào response (`dist/main/types.d.ts:28-58`).
- Mailpit: `GET http://127.0.0.1:54324/api/v1/search?query=to:<email>` → `{ messages: [{ ID, Created }] }` mới nhất trước; `GET /api/v1/message/<ID>` → `{ HTML, Text }`. Mã 6 số tìm được bằng `/\b\d{6}\b/` trong `Text`.
- Next 16: middleware là `src/proxy.ts`, export `proxy` + `config.matcher`, chạy Node (`node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`). Với `cacheComponents`, đọc `cookies()`/`searchParams` phải nằm trong component con bọc `<Suspense>`, không `await` ở đầu layout/page (`node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md`, Step 2).
- Gói `server-only` **không** có trong repo: không import nó.

Bước cần Docker/mạng (E2E, `next build`, `db`): viết code, ghi "chưa xác minh được"; điều phối viên chạy mục 9.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/app/globals.css`, `docs/context/design-system.md` | sửa | token `good`/`warn`/`bad` | 1 |
| `src/components/ui/button.tsx` | sửa | prop `type` | 1 |
| `src/components/logo.tsx` | sửa | prop `href`, `label` | 1 |
| `src/content/auth.ts` | tạo | mọi chuỗi tiếng Việt của story | 1 |
| `src/lib/auth/next-path.ts` (+ `.test.ts`) | tạo | làm sạch `next` | 2 |
| `src/lib/auth/login-state.ts` (+ `.test.ts`) | tạo | kiểu state, kiểm email/mã, ánh xạ lỗi | 2 |
| `src/lib/supabase/client.ts` | sửa | `getSupabasePublicEnv()` | 3 |
| `src/lib/supabase/server.ts` | tạo | client server có cookie | 3 |
| `src/lib/supabase/proxy-session.ts`, `src/proxy.ts` | tạo | làm mới phiên, chặn lạc quan | 3 |
| `src/lib/auth/current-user.ts` (+ `.test.ts`) | tạo | logic người dùng hiện tại, thuần | 4 |
| `src/lib/auth/session.ts` | tạo | `getCurrentUser`, `requireUser`, `requireAdmin` | 4 |
| `src/lib/auth/google.ts` (+ `.test.ts`) | tạo | Google đã bật chưa | 4 |
| `src/lib/auth/actions.ts` | tạo | server action | 5 |
| `src/app/auth/confirm/route.ts`, `src/app/auth/callback/route.ts` | tạo | đổi link/code thành phiên | 5 |
| `src/app/login/page.tsx`, `src/app/login/login-form.tsx` | tạo | trang đăng nhập | 6 |
| `src/app/(app)/layout.tsx`, `src/components/app/account-menu.tsx`, `src/components/app/submit-button.tsx` | tạo | khung app + menu tài khoản | 7 |
| `src/app/(app)/library/page.tsx`, `src/app/(app)/settings/page.tsx` | tạo | trang tạm, cài đặt | 7 |
| `src/app/admin/page.tsx` | tạo | cổng admin tạm | 8 |
| `supabase/scripts/admin-role.mjs`, `package.json` | tạo/sửa | lệnh cấp/thu quyền, `e2e` | 9 |
| `supabase/.env.example`, `.env.example`, `README.md`, `docs/context/architecture.md` | tạo/sửa | tài liệu | 9 |
| `playwright.config.ts`, `tests/e2e/helpers/auth.ts`, `tests/e2e/e00-us02-auth.spec.ts`, `scripts/agents/verify.mjs` | tạo/sửa | E2E | 10 |

## 4. Dữ liệu

Đã có (xem mục 2). Kiểu dùng trong code: `Database["public"]["Tables"]["admin_user"]`, RPC `client.rpc("is_admin")` → `{ data: boolean | null, error }`. Không thêm migration.

## 5. API / hợp đồng

| Route / action | Ai gọi | Vào | Ra | Lỗi |
| --- | --- | --- | --- | --- |
| `GET /auth/confirm` | link trong thư | `token_hash`, `type` (`email`\|`magiclink`\|`signup`), `next` | 307 → `safeNextPath(next)` | thiếu tham số / type lạ / `verifyOtp` lỗi / thiếu env → 307 `/login?error=link` |
| `GET /auth/callback` | Google qua Supabase | `code`, `next`, hoặc `error` | 307 → `safeNextPath(next)` | không có `code` / có `error` / đổi lỗi → 307 `/login?error=google` |
| `sendEmailLink(prev, formData)` | form `/login` | `email`, `next` | `LoginState` `step: "code"` | `invalid-email`, `rate-limited`, `send-failed`, `config` |
| `verifyEmailCode(prev, formData)` | form `/login` | `email`, `code`, `next` | `redirect(safeNextPath(next))` | `invalid-code`, `config` |
| `signInWithGoogle(prev, formData)` | nút Google | `next` | `redirect(<URL Google>)` | `google-unavailable`, `config` |
| `signOut()` | form `/settings` | — | `redirect("/login")` | không có |

## 6. UI spec

Chung: chỉ token trong `design-system.md`; focus dùng viền toàn cục (không ghi đè); vùng chạm ≥ 44 px; chữ lấy từ `src/content/auth.ts`. Lỗi: `role="alert"`, `flex items-start gap-2 text-sm text-bad`, icon `CircleAlert` `size-4 mt-0.5 shrink-0` `aria-hidden`. Skeleton: `animate-pulse motion-reduce:animate-none rounded-3xl bg-mist`. Ô nhập (`inputBase` trong `login-form.tsx`): `min-h-13 w-full rounded-2xl border-2 border-ink/15 bg-white px-4 text-base text-ink placeholder:text-ink-soft focus-visible:border-azure`.

### `/login` — `src/app/login/page.tsx` (ngoài `(app)`, không có thanh trên)

```
375 px                         (1280: thẻ giữa màn hình, cùng kích thước)
┌──────────────────────────┐
│ [logo NóiĐi]             │   nền trang bg-mist, py-10, px-5
│ ┌──────────────────────┐ │
│ │ Đăng nhập NóiĐi      │ │   thẻ bg-white rounded-3xl p-6 sm:p-8 shadow
│ │ Lưu tiến độ và học…  │ │   max-w-md w-full, gap-6
│ │ [Đăng nhập bằng Google]│   Button tone mist, w-full, type submit
│ │ ──────  hoặc  ────── │ │   2 vạch h-px flex-1 bg-ink/10 + text-sm text-ink-soft
│ │ Email                │ │   label text-sm font-semibold text-ink
│ │ [ban@congty.com    ] │ │
│ │ [Gửi link đăng nhập] │ │   Button tone blue, w-full, type submit
│ │ Chưa có tài khoản?…  │ │   text-sm text-ink-soft
│ └──────────────────────┘ │
└──────────────────────────┘
```

- Khung: `main.min-h-full flex-1 bg-mist px-5 py-10 sm:py-16`, cột `mx-auto flex max-w-md flex-col gap-8`; `Logo href="/" label="NóiĐi, về trang giới thiệu"`. Tiêu đề `h1 font-display text-3xl font-extrabold tracking-tight text-ink`; mô tả `text-base text-ink-soft`.
- Trạng thái **code** (sau khi gửi thành công): thay khối email bằng: hộp `rounded-2xl bg-mist p-4 text-base text-ink` "Đã gửi thư tới **{email}**. Bấm link trong thư, hoặc nhập mã 6 số dưới đây."; ô mã (`inputBase` + `text-center text-2xl font-semibold tracking-widest`, `inputMode="numeric"`, `autoComplete="one-time-code"`, `pattern="[0-9]{6}"`, `maxLength={6}`, `required`, `autoFocus`); Button blue w-full "Đăng nhập"; hàng `flex flex-wrap gap-x-6`: nút "Gửi lại thư" (submit `sendEmailLink` với email ẩn) và nút "Dùng email khác" (client, quay về bước email, giữ nguyên email trong ô), cả hai `min-h-11 font-semibold text-azure underline-offset-4 hover:underline`. Gửi lại thành công → dòng `role="status" text-sm text-ink-soft` "Đã gửi lại thư." Nút Google ẩn ở bước này.
- Loading: nút đang chạy `disabled` và đổi chữ ("Đang gửi…", "Đang kiểm tra…", "Đang chuyển tới Google…"); các nút khác cùng form `disabled`.
- Lỗi từ URL `?error=` hiện trên khối email khi trang mở; lỗi từ action hiện ngay dưới nút vừa bấm.
- Đã đăng nhập mở `/login` → `redirect(safeNextPath(next))`.
- Fallback Suspense: một khối skeleton `h-96 w-full`.
- Chuyển động: đổi bước email ↔ code bằng `AnimatePresence` `opacity 0→1`, `y 8→0`, 0.25 s, ease `[0.22, 1, 0.36, 1]`; `useReducedMotion()` → chỉ opacity.

### Khung app `(app)` — `src/app/(app)/layout.tsx`

- `header.border-b border-ink/10 bg-white` › `div.shell flex h-16 items-center justify-between`: trái `Logo href="/library" label="NóiĐi, về trang chính"` (logo cỡ hiện có); phải `<Suspense fallback={<div className="size-11 rounded-full bg-mist" aria-hidden />}>` + slot server đọc `getCurrentUser()` → null thì không render gì, có thì `<AccountMenu email isAdmin />`.
- `main.shell flex-1 py-10 sm:py-16` chứa `children`.

**`AccountMenu`** (`src/components/app/account-menu.tsx`, client) — props `{ email: string; isAdmin: boolean }`. Mẫu disclosure (không dùng `role="menu"`): nút `size-11 rounded-full bg-azure font-display text-lg font-bold text-white hover:bg-azure-deep`, chữ = ký tự đầu email viết hoa, `aria-label="Tài khoản: {email}"`, `aria-expanded`, `aria-controls`. Panel `absolute right-0 top-full z-20 mt-2 w-64 rounded-2xl bg-white p-2 shadow-lg ring-1 ring-ink/10`: dòng email `truncate px-3 py-2 text-sm text-ink-soft`; `nav aria-label="Tài khoản"` › `ul` › link `next/link` `flex min-h-11 items-center gap-3 rounded-xl px-3 text-base text-ink hover:bg-mist`: icon `Settings` "Cài đặt" → `/settings`; chỉ khi `isAdmin`: icon `ShieldCheck` "Quản trị" → `/admin`. Icon `size-5 text-ink-soft aria-hidden`. Đóng khi: Esc (trả focus về nút), bấm ra ngoài (`pointerdown` trên document), bấm một link. Mở/đóng: `opacity`, `y -4→0`, 0.2 s; reduced motion → chỉ opacity.

### `/library` — `src/app/(app)/library/page.tsx`

- Vỏ tĩnh: `h1` "Thư viện" (`font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-ink`); thẻ `mt-8 flex max-w-2xl flex-col gap-4 rounded-3xl bg-mist p-6 sm:p-8`: icon `LibraryBig` `size-10 text-azure`, `h2 font-display text-2xl font-bold text-ink` "Thư viện đang được xây", `p text-base text-ink-soft` mô tả.
- Trên `h1`, trong `<Suspense fallback={null}>`: component nhận `searchParams`, gọi `requireUser("/library")`; `notice === "no-admin"` → băng `mb-6 flex items-start gap-3 rounded-2xl border-2 border-tangerine bg-white p-4 text-base text-ink`, `role="status"`, icon `ShieldAlert` `size-5 text-tangerine`.

### `/settings` — `src/app/(app)/settings/page.tsx`

- `h1` "Cài đặt" (cùng lớp `/library`). Trong Suspense (fallback skeleton `mt-8 h-56 max-w-xl`): `requireUser("/settings")` rồi thẻ `mt-8 flex max-w-xl flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8`: `h2` "Tài khoản" (`font-display text-2xl font-bold`), `dl` › `dt text-sm text-ink-soft` "Email" / `dd text-base font-semibold text-ink break-all`; `form action={signOut}` › `SubmitButton tone="ink" pendingLabel="Đang đăng xuất…"` icon `LogOut` + "Đăng xuất", `w-full sm:w-auto`.
- `SubmitButton` (`src/components/app/submit-button.tsx`, client): props `{ tone?: ButtonTone; pendingLabel: string; className?: string; children: ReactNode }`; dùng `useFormStatus()`; render `Button type="submit" disabled={pending}`.

### `/admin` — `src/app/admin/page.tsx`

- `metadata = { title: "Quản trị · NóiĐi", robots: { index: false, follow: false } }`.
- `main.shell py-16` › Suspense (fallback skeleton `h-40 max-w-2xl`) › `requireAdmin("/admin")` rồi: `h1` "Quản trị" (lớp tiêu đề trang), `p mt-4 text-base text-ink-soft` "Khu quản trị đang được xây. Bạn đang đăng nhập với vai trò admin: {email}.", `ButtonLink href="/library" tone="mist" className="mt-8"` "Về trang chính".

### Responsive

375: thẻ login rộng 100% trừ `px-5`; nút trong `/settings` rộng 100%. 768/1280: thẻ login `max-w-md` giữa; nội dung app trái theo `shell`. Không có bố cục khác theo breakpoint.

## 7. Các bước thực hiện

### Bước 1 — Token, component nền, chuỗi chữ

- [x] Xong
- **File:** `src/app/globals.css` (thêm vào `@theme inline` sau `--color-sun`: `--color-good: #16a34a; --color-warn: #d97706; --color-bad: #dc2626;`), `docs/context/design-system.md` (chuyển 3 màu từ "đề xuất" vào bảng chính, ghi "thêm ở E00-US02"), `src/components/ui/button.tsx` (prop `type?: "button" | "submit"`, mặc định `"button"`), `src/components/logo.tsx` (props `href = "#top"`, `label = \`${site.name}, về đầu trang\``; dùng `next/link` khi `href` bắt đầu bằng `/`, giữ `<a>` cho `#…`).
- **Tạo ra:** `src/content/auth.ts` export `authCopy` (`as const`) chứa đúng các chuỗi sau (khóa tự đặt):
  - Login: "Đăng nhập NóiĐi" · "Lưu tiến độ và học tiếp trên mọi thiết bị." · "Đăng nhập bằng Google" · "Đang chuyển tới Google…" · "hoặc" · "Email" · "ban@congty.com" · "Gửi link đăng nhập" · "Đang gửi…" · "Chưa có tài khoản? Nhập email là tự tạo." · "Đã gửi thư tới" · "Bấm link trong thư, hoặc nhập mã 6 số dưới đây." · "Mã 6 số" · "Đăng nhập" · "Đang kiểm tra…" · "Gửi lại thư" · "Đã gửi lại thư." · "Dùng email khác"
  - Lỗi (`LoginError` → chữ): `invalid-email` "Email chưa đúng định dạng." · `send-failed` "Chưa gửi được thư. Thử lại sau ít phút." · `rate-limited` "Bạn gửi hơi nhanh. Đợi một chút rồi thử lại." · `invalid-code` "Mã không đúng hoặc đã hết hạn. Kiểm tra thư mới nhất hoặc gửi lại." · `link` "Link đăng nhập đã dùng hoặc hết hạn. Nhập email để nhận link mới." · `google` "Chưa đăng nhập được bằng Google. Thử lại hoặc dùng email." · `google-unavailable` "Đăng nhập Google chưa được bật. Bạn dùng email nhé." · `config` "Hệ thống đăng nhập đang gặp sự cố. Thử lại sau."
  - App: "Thư viện" · "Thư viện đang được xây" · "Bài nghe đầu tiên sắp có. Tài khoản của bạn đã sẵn sàng: tiến độ sẽ được lưu và đồng bộ giữa các thiết bị." · "Bạn không có quyền vào trang quản trị." · "Cài đặt" · "Tài khoản" · "Đăng xuất" · "Đang đăng xuất…" · "Quản trị" · "Khu quản trị đang được xây. Bạn đang đăng nhập với vai trò admin:" · "Về trang chính" · "Tài khoản:" (tiền tố aria-label)
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → ĐẠT; landing (`header.tsx`, `footer.tsx`) không đổi hành vi.
- **AC:** nền cho mọi AC UI.

### Bước 2 — Hàm thuần: `next`, state đăng nhập

- [x] Xong
- **Tạo ra:** `src/lib/auth/next-path.ts`:
  - `export const DEFAULT_NEXT_PATH = "/library"`
  - `export function safeNextPath(raw: unknown): string` — trả path nội bộ (`pathname + search`) hoặc `DEFAULT_NEXT_PATH`. Luật: không phải chuỗi / rỗng / dài > 512 → mặc định. Bắt đầu bằng `/` → ứng viên; ngược lại thử `new URL(raw)`, chỉ nhận `http:`/`https:`, ứng viên = `pathname + search` (bỏ origin — redirect luôn theo origin của request hiện tại). Chuẩn hóa: `new URL(candidate, "http://noidi.invalid")` phải có `origin === "http://noidi.invalid"`, kết quả `pathname + search` không bắt đầu bằng `//`. Path bắt đầu bằng `/login` hoặc `/auth/` → mặc định (tránh vòng lặp).
- **Tạo ra:** `src/lib/auth/login-state.ts`:
  - `export type LoginError = "invalid-email" | "send-failed" | "rate-limited" | "invalid-code" | "link" | "google" | "google-unavailable" | "config"`
  - `export type LoginState = { step: "email" | "code"; email: string; error: LoginError | null; resent: boolean }`; `export const initialLoginState: LoginState` (`step "email"`, `email ""`, `error null`, `resent false`)
  - `export function normalizeEmail(raw: unknown): string | null` — trim, lowercase, ≤ 254 ký tự, khớp `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`, sai → `null`
  - `export function normalizeCode(raw: unknown): string | null` — bỏ khoảng trắng, đúng `/^\d{6}$/`
  - `export function mapSendError(error: { status?: number; code?: string }): LoginError` — `status === 429` hoặc `code === "over_email_send_rate_limit"` → `"rate-limited"`, còn lại `"send-failed"`
  - `export function loginErrorFromParam(raw: unknown): LoginError | null` — chỉ nhận `"link" | "google" | "google-unavailable" | "config"`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` với `next-path.test.ts`, `login-state.test.ts` (ca ở mục 8) → ĐẠT.
- **AC:** trọng tâm review "`next` độc hại".

### Bước 3 — Client Supabase server và proxy

- [x] Xong
- **Code hiện tại:** `src/lib/supabase/client.ts` có `createPublicSupabaseClient()` tự đọc env và ném lỗi.
- **Tạo ra:** trong `client.ts`: `export function getSupabasePublicEnv(): { url: string; key: string } | null` (thiếu một trong hai → `null`); `createPublicSupabaseClient` dùng nó, giữ nguyên thông báo lỗi.
- **Tạo ra:** `src/lib/supabase/server.ts`: `export async function createServerSupabaseClient(): Promise<AppSupabaseClient>` — `getSupabasePublicEnv()` null → ném `Error` như `client.ts`; `createServerClient<Database>(url, key, { cookies: { getAll, setAll } })` với `cookies()` của `next/headers`; `setAll` bọc `try/catch` rỗng có chú thích (Server Component không ghi được cookie; proxy đã làm mới). Không truyền `cookieOptions`.
- **Tạo ra:** `src/lib/supabase/proxy-session.ts`: `export async function updateSession(request: NextRequest): Promise<NextResponse>`:
  1. env null → `NextResponse.redirect(new URL("/login?error=config", request.url))`.
  2. Mẫu cookie của proxy: `let response = NextResponse.next({ request })`; `setAll(cookiesToSet, headers)` ghi vào `request.cookies`, tạo lại `response = NextResponse.next({ request })`, ghi cookie vào `response.cookies` và mọi `headers` vào `response.headers`.
  3. `const { data } = await supabase.auth.getClaims()` (bọc try/catch; lỗi → coi như chưa đăng nhập). Không có `data?.claims?.sub` → redirect `/login?next=<encodeURIComponent(pathname + search)>`, chép cookie đã đặt trên `response` sang response redirect.
  4. Có phiên → trả `response`. Không kiểm admin ở đây.
- **Tạo ra:** `src/proxy.ts`: `export async function proxy(request: NextRequest) { return updateSession(request); }`; `export const config = { matcher: ["/library/:path*", "/settings/:path*", "/admin/:path*"] }`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → ĐẠT.
- **AC:** phiên ≥ 30 ngày (proxy làm mới token); cổng đóng khi thiếu env.

### Bước 4 — Lớp truy cập dữ liệu (DAL)

- [x] Xong
- **Tạo ra:** `src/lib/auth/current-user.ts` (không import `next/*`, để test được):
  - `export type CurrentUser = { id: string; email: string; isAdmin: boolean }`
  - `export async function loadCurrentUser(client: AppSupabaseClient): Promise<CurrentUser | null>` — `getClaims()` ném lỗi, có `error`, hoặc thiếu `claims.sub` chuỗi → `null`. `email` = `claims.email` nếu là chuỗi, không thì `""`. `isAdmin` = `(await client.rpc("is_admin")).data === true`; rpc có `error` hoặc ném → `false`.
  - `export function adminGateRedirect(user: CurrentUser | null, nextPath: string): string | null` — `null` user → `/login?next=${encodeURIComponent(nextPath)}`; không admin → `"/library?notice=no-admin"`; admin → `null`.
- **Tạo ra:** `src/lib/auth/session.ts`:
  - `export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => …)` (`cache` của `react`) — `createServerSupabaseClient()` ném (thiếu env) → `null`.
  - `export async function requireUser(nextPath: string): Promise<CurrentUser>` — null → `redirect(\`/login?next=${encodeURIComponent(nextPath)}\`)`.
  - `export async function requireAdmin(nextPath: string): Promise<CurrentUser>` — `adminGateRedirect` khác null → `redirect(...)`.
- **Tạo ra:** `src/lib/auth/google.ts`: `export async function isGoogleSignInEnabled(fetchImpl: typeof fetch = fetch): Promise<boolean>` — env null → `false`; `fetchImpl(\`${url}/auth/v1/settings\`, { headers: { apikey: key }, cache: "no-store" })`; chỉ `true` khi `res.ok` và JSON `external.google === true`; mọi lỗi → `false`.
- **Skill:** `react-best-practices`: `server-cache-react` (dùng `cache()` để mỗi request chỉ đọc phiên một lần).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types` với `current-user.test.ts`, `google.test.ts` → ĐẠT.
- **AC:** kiểm quyền ở server; cổng đóng khi lỗi.

### Bước 5 — Server action và route handler

- [x] Xong
- **Dùng:** `safeNextPath`, `normalizeEmail`, `normalizeCode`, `mapSendError`, `LoginState`, `createServerSupabaseClient`, `isGoogleSignInEnabled`.
- **Tạo ra:** `src/lib/auth/actions.ts` (`"use server"` đầu file; chỉ export hàm async):
  - `sendEmailLink(prev: LoginState, formData: FormData): Promise<LoginState>` — email sai → `{ ...prev, step: "email", error: "invalid-email", resent: false }`. Tạo client (ném → `error: "config"`). `emailRedirectTo` = `new URL(safeNextPath(formData.get("next")), origin).toString()` với `origin = (await headers()).get("origin")` nếu là URL http(s) hợp lệ, không thì bỏ `emailRedirectTo` (Supabase dùng `site_url`). `signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo } })`. Lỗi → `{ step: prev.step, email, error: mapSendError(error), resent: false }`. Thành công → `{ step: "code", email, error: null, resent: prev.step === "code" }`.
  - `verifyEmailCode(prev, formData)` — email hoặc mã sai → `{ ...prev, step: "code", error: "invalid-code", resent: false }`. `verifyOtp({ email, token, type: "email" })` lỗi → như trên. Thành công → `redirect(safeNextPath(formData.get("next")))`.
  - `signInWithGoogle(prev, formData)` — `!(await isGoogleSignInEnabled())` → `{ ...prev, error: "google-unavailable", resent: false }`. `signInWithOAuth({ provider: "google", options: { redirectTo: \`${origin}/auth/callback?next=${encodeURIComponent(safeNext)}\` } })` (cùng cách lấy `origin`; không có origin hợp lệ → `error: "config"`). Lỗi hoặc thiếu `data.url` → `error: "google"`. Có → `redirect(data.url)`.
  - `signOut(): Promise<void>` — `auth.signOut({ scope: "local" })` (chỉ thiết bị này), bỏ qua lỗi, `redirect("/login")`.
  - Không log email, token, mã ra console/Sentry.
- **Tạo ra:** `src/app/auth/confirm/route.ts` `export async function GET(request: NextRequest)` và `src/app/auth/callback/route.ts` theo bảng mục 5. Redirect bằng `NextResponse.redirect(new URL(path, request.url))`; client tạo bằng `createServerSupabaseClient()` (route handler ghi cookie được). `type` chỉ nhận `"email" | "magiclink" | "signup"`.
- **Skill:** `react-best-practices`: `server-auth-actions` (mỗi action tự xác thực/kiểm đầu vào, không tin client).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → ĐẠT.
- **AC:** magic link + mã, Google, đăng xuất.

### Bước 6 — Trang `/login`

- [x] Xong
- **Tạo ra:** `src/app/login/page.tsx` (server): `metadata.title = "Đăng nhập · NóiĐi"`. Vỏ tĩnh (logo, tiêu đề, mô tả) ngoài Suspense; trong `<Suspense fallback={skeleton}>` component `LoginGate({ searchParams })` await `searchParams`, `getCurrentUser()` có → `redirect(safeNextPath(next))`; không có → `<LoginForm next={safeNextPath(next)} initialError={loginErrorFromParam(error)} />`.
- **Tạo ra:** `src/app/login/login-form.tsx` (`"use client"`): props `{ next: string; initialError: LoginError | null }`. Ba `useActionState`: `sendEmailLink`, `verifyEmailCode`, `signInWithGoogle` (mỗi cái `initialLoginState`). Bước hiện tại = `code` khi state gửi thư có `step === "code"` và người dùng chưa bấm "Dùng email khác" (state client `editingEmail`). Mỗi form có `<input type="hidden" name="next" value={next} />`; form mã có thêm email ẩn. Chữ, trạng thái theo mục 6.
- **Skill:** `react-best-practices`: `rerender-derived-state` (bước hiện tại suy ra từ state, không `useEffect` đồng bộ); `composition-patterns`: `architecture-avoid-boolean-props` (tách `EmailStep` / `CodeStep` thay vì cờ boolean).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → ĐẠT.
- **AC:** đăng nhập < 30 s; lỗi rõ ràng.

### Bước 7 — Khung app, menu, `/library`, `/settings`

- [x] Xong
- **Dùng:** `getCurrentUser`, `requireUser`, `signOut`, `authCopy`.
- **Tạo ra:** các file theo mục 6. `searchParams` và mọi lời gọi DAL nằm trong component con bọc `<Suspense>`; không `await` ở đầu `layout`/`page`.
- **Skill:** `react-best-practices`: `async-suspense-boundaries`, `server-serialization` (chỉ truyền `email`, `isAdmin` xuống client); `composition-patterns`: `patterns-children-over-render-props`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → ĐẠT.
- **AC:** có nút đăng xuất; menu có "Quản trị" chỉ cho admin.

### Bước 8 — Cổng `/admin`

- [x] Xong
- **Dùng:** `requireAdmin("/admin")`.
- **Làm gì:** theo mục 6. Nội dung admin chỉ render sau khi `requireAdmin` trả về; không có server action nào trong trang này.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → ĐẠT.
- **AC:** kiểm quyền ở server; non-admin bị đưa về `/library?notice=no-admin`.

### Bước 9 — Lệnh cấp quyền, tài liệu

- [x] Xong
- **Tạo ra:** `supabase/scripts/admin-role.mjs` — `node supabase/scripts/admin-role.mjs <grant|revoke> <email> [--note <chữ>]`. Đọc `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` từ `process.env`; thiếu → in "Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SECRET_KEY (xem .env.example)", exit 1. Sai cú pháp → in hướng dẫn, exit 2. Tìm user bằng `auth.admin.listUsers({ page, perPage: 200 })` lặp tới hết, so email không phân biệt hoa thường; không thấy → "Chưa có tài khoản <email>. Đăng nhập một lần ở /login rồi chạy lại.", exit 1. `grant` → `upsert({ user_id, note })` vào `admin_user`, in "Đã cấp quyền admin cho <email>." `revoke` → `delete`, in "Đã thu quyền admin của <email>." (0 dòng: "<email> vốn không phải admin."). Lỗi Supabase → in `error.message`, exit 1. Client tạo với `{ auth: { persistSession: false, autoRefreshToken: false } }`.
- **Sửa:** `package.json` scripts: `"admin:grant": "node --env-file-if-exists=.env.local supabase/scripts/admin-role.mjs grant"`, `"admin:revoke": "node --env-file-if-exists=.env.local supabase/scripts/admin-role.mjs revoke"`, `"e2e": "playwright test"`.
- **Tạo:** `supabase/.env.example` với 3 biến Google (giá trị giả) + chú thích "chép thành supabase/.env". `.env.example`: thêm một dòng chú thích trỏ tới `supabase/.env.example` cho Google.
- **Sửa:** `README.md` thêm mục `### Đăng nhập và quyền admin (local)` sau mục Supabase: thư nằm ở Mailpit `http://127.0.0.1:54324`; cấp/thu quyền `npm run admin:grant -- you@example.com` / `npm run admin:revoke -- you@example.com` (tài khoản phải đăng nhập trước); bật Google (tạo OAuth client "Web application" ở Google Cloud Console, redirect URI `http://127.0.0.1:54321/auth/v1/callback`, chép `supabase/.env.example` → `supabase/.env`, `npm run db:stop && npm run db:start`); thử trên Safari iOS cùng mạng LAN: `npx next dev -p 8050 -H 0.0.0.0`, mở `http://<IP-LAN>:8050/login`, nhập email, đọc mã 6 số trong Mailpit trên laptop rồi gõ vào điện thoại (link trong thư trỏ về `localhost` nên không mở được trên điện thoại); E2E `npm run e2e` (cần `npm run db:start`). Thêm các lệnh mới vào bảng lệnh.
- **Sửa:** `docs/context/architecture.md`: bỏ "đăng nhập" khỏi dòng "Chưa có"; thêm gạch đầu dòng Auth (`@supabase/ssr`, `src/proxy.ts` chỉ làm mới phiên, DAL `src/lib/auth/session.ts`, `admin_user` + `is_admin()`, mẫu thư `supabase/templates/`, Playwright `tests/e2e/`).
- **Kiểm tra xong bước:** `node --check supabase/scripts/admin-role.mjs` → không lỗi; `node supabase/scripts/admin-role.mjs` (không tham số) → exit 2.
- **AC:** cấp admin bằng lệnh ghi trong README.

### Bước 10 — Playwright

- [x] Xong
- **Tạo:** `playwright.config.ts`: nạp `.env.local` bằng `process.loadEnvFile(".env.local")` khi file tồn tại; `testDir: "tests/e2e"`, `fullyParallel: false`, `workers: 1`, `retries: 0`, `use: { baseURL: "http://localhost:8050", trace: "retain-on-failure" }`, `projects: [{ name: "chromium", use: devices["Desktop Chrome"] }]`, `webServer: { command: "npm run dev", url: "http://localhost:8050", reuseExistingServer: true, timeout: 120_000 }`.
- **Tạo:** `tests/e2e/helpers/auth.ts`: `uniqueEmail(tag: string): string` (`e2e-${tag}-${Date.now()}@test.local`); `latestEmail(to: string, after: Date): Promise<{ html: string; text: string }>` (thăm dò Mailpit mục 2 mỗi 250 ms, tối đa 10 s, chỉ nhận thư `Created >= after`); `loginLink(html): string` (href chứa `/auth/confirm?`, thay `&amp;` → `&`); `loginCode(text): string`; `loginWithCode(page, email, path = "/login"): Promise<void>`; `runAdminRole(action: "grant" | "revoke", email)` gọi `execFileSync(process.execPath, ["--env-file-if-exists=.env.local", "supabase/scripts/admin-role.mjs", action, email])`; `profileCount(userEmail)` dùng supabase-js + `SUPABASE_SECRET_KEY` (tìm user rồi đếm `profile`).
- **Tạo:** `tests/e2e/e00-us02-auth.spec.ts` với các ca ở mục 8 (tên test tiếng Việt).
- **Sửa:** `scripts/agents/verify.mjs` thêm bước `e2e: [["node_modules/@playwright/test/cli.js", "test"]]` và loại `e2e` khỏi `DEFAULT_STEPS` như `db`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → ĐẠT. Chạy E2E: điều phối viên (mục 9).
- **AC:** magic link Chrome; phiên 30 ngày; profile; cổng admin.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| `next` độc hại | unit | `src/lib/auth/next-path.test.ts` | `"/settings"`→`"/settings"`; `"/admin?x=1"` giữ query; `"http://127.0.0.1:8050/admin?a=1"`→`"/admin?a=1"`; `"//evil.com"`, `"/\\evil.com"`, `"\\\\evil.com"`, `"javascript:alert(1)"`, `"https:evil.com"`→ không bắt đầu bằng `//` và không chứa `evil.com` ở origin; `"%2F%2Fevil.com"`→ không bắt đầu bằng `//`; `"/login?next=/x"`, `"/auth/confirm"`→`"/library"`; `undefined`, `""`, `123`, chuỗi 600 ký tự →`"/library"` |
| Lỗi đăng nhập rõ ràng | unit | `src/lib/auth/login-state.test.ts` | `normalizeEmail(" A@B.co ")`→`"a@b.co"`; `"a@b"`, `"a b@c.d"`, `null`→`null`; `normalizeCode("12 34 56")`→`"123456"`, `"12345"`, `"abcdef"`→`null`; `mapSendError({status:429})` và `({code:"over_email_send_rate_limit"})`→`"rate-limited"`, `({status:500})`→`"send-failed"`; `loginErrorFromParam("link")`→`"link"`, `"invalid-code"`/`"x"`→`null` |
| Cổng đóng khi lỗi / thiếu env; kiểm quyền ở server | unit | `src/lib/auth/current-user.test.ts` | client giả: claims `{sub,email}` + rpc `{data:true}` → admin; rpc `{data:false}` / `{data:"true"}` / `{error}` / rpc ném → `isAdmin:false`; `getClaims` trả `error` / `data:null` / ném / `sub` không phải chuỗi → `null`; `adminGateRedirect(null,"/admin")`→`"/login?next=%2Fadmin"`, non-admin →`"/library?notice=no-admin"`, admin →`null` |
| Google chưa bật | unit | `src/lib/auth/google.test.ts` | fetch giả trả `{external:{google:true}}`→`true`; `google:false`, HTTP 500, JSON hỏng, fetch ném →`false`; thiếu env (`vi.stubEnv` rỗng) →`false`, không gọi fetch |
| Phiên ≥ 30 ngày | unit | `src/lib/supabase/server.test.ts` | `DEFAULT_COOKIE_OPTIONS.maxAge` (import từ `@supabase/ssr`) ≥ `30 * 24 * 3600` — chặn hồi quy khi nâng gói |
| Client tự gọi API nâng quyền | pgTAP | `supabase/tests/05_auth.test.sql` (đã có) | insert/upsert/update/delete `admin_user` → 42501; `is_admin()` B = false; anon bị chặn |
| A không đọc dữ liệu B | pgTAP | `02_user_data.test.sql`, `05_auth.test.sql` (đã có) | mọi bảng người dùng + `admin_user` |
| Lần đầu tạo profile | pgTAP + e2e | `05_auth.test.sql`; spec | user mới có 1 profile; E2E `profileCount(email) === 1` sau đăng nhập |
| Chưa đăng nhập bị chặn | e2e | `e00-us02-auth.spec.ts` | "chưa đăng nhập vào /settings thì về /login": URL `/login?next=%2Fsettings` |
| Magic link + phiên 30 ngày + đăng xuất | e2e | spec | mở `/login?next=/settings`, gửi link, thấy "Đã gửi thư tới"; mở link trong thư → URL `/settings`, URL không chứa `token_hash`/`code`; thấy email; `profileCount === 1`; cookie `sb-*-auth-token*` có `expires` > now + 30 ngày; bấm "Đăng xuất" → `/login`; mở `/settings` → `/login` |
| Mã 6 số + `next` độc hại | e2e | spec | `/login?next=%2F%2Fevil.com`, đăng nhập bằng mã → URL đúng `http://localhost:8050/library`, thấy "Thư viện đang được xây" |
| Mã sai | e2e | spec | nhập mã khác mã thật → thấy "Mã không đúng hoặc đã hết hạn" |
| Link hỏng | e2e | spec | `/auth/confirm?token_hash=khong-hop-le&type=email` → `/login?error=link`, thấy "Link đăng nhập đã dùng hoặc hết hạn" |
| Cổng admin + lệnh cấp/thu quyền | e2e | spec | user thường mở `/admin` → `/library?notice=no-admin` + "Bạn không có quyền vào trang quản trị."; menu tài khoản không có "Quản trị"; `runAdminRole("grant")` → `/admin` thấy h1 "Quản trị", `meta[name=robots]` chứa `noindex`; menu có "Quản trị"; `runAdminRole("revoke")` → `/admin` lại bị chặn |
| Google chưa cấu hình | e2e | spec | bấm "Đăng nhập bằng Google" (Google tắt ở local) → thấy "Đăng nhập Google chưa được bật" |
| SDK gắn token vào payload | review + e2e | spec + `posthog-config.ts` | URL cuối sau link không còn `token_hash`; không có code mới gọi `track()` với email |
| Safari desktop, Safari iOS, Google thật | tay | — | điều phối viên/bạn theo README |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox: lint types test schema seed skills pipeline build
```

Ngoài sandbox (điều phối viên): `npm run db:reset` → `node scripts/agents/verify.mjs db` → `node scripts/agents/verify.mjs build` → `npm run e2e` (dev server port 8050, Supabase local đang chạy).

## 10. Không được làm

- Không sửa migration, pgTAP, `database.types.ts`, `supabase/config.toml`, `supabase/templates/*` (mục 2).
- Không thêm thư viện ngoài `@supabase/ssr`, `@playwright/test` (đã cài); không import `server-only`.
- Không dùng `createBrowserClient`, không đặt khóa secret trong code chạy ở trình duyệt.
- Không kiểm admin bằng cách ẩn nút; không kiểm admin trong proxy; không tin `isAdmin` gửi từ client.
- Không đổi landing (`src/app/page.tsx`, `src/components/*` ngoài `logo.tsx`, `ui/button.tsx`).
- Không log/gửi PostHog/Sentry email, token, mã.
- Không `auth.signOut()` phạm vi `global`.

## 11. Câu hỏi còn mở

(không có)
