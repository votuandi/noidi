---
id: E00-US04
status: implemented
implementer: codex
updated: 2026-11-04
pr: https://github.com/votuandi/noidi/pull/6
---

# Cooking · E00-US04 · Đo lường hành vi và theo dõi lỗi

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** module đo lường `src/lib/analytics/` (7 sự kiện có kiểu + bộ lọc runtime, `track`, bộ đếm `active_ms`), khởi tạo PostHog + Sentry qua `instrumentation*.ts`, `global-error.tsx`, `next.config.ts` (release, proxy, `withSentryConfig`), trang `/dev/telemetry`, script dashboard PostHog, tài liệu.

**Không làm:** gắn `track()` vào luồng học (chưa có), gọi `identifyUser` khi đăng nhập, `posthog-node`, tracing, session replay, banner cookie, đổi DB.

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| npm | `@sentry/nextjs` | `11.8.0` (exact) | **Đã cài**, đã có trong `package.json` + lock |
| npm | `posthog-js` | `1.438.13` (exact) | **Đã cài** |
| env | `NEXT_PUBLIC_POSTHOG_KEY` | `phc_xxx` | công khai |
| env | `NEXT_PUBLIC_POSTHOG_HOST` | `/ingest` | proxy, xem bước 1 |
| env | `NEXT_PUBLIC_SENTRY_DSN` | `https://xxx@o0.ingest.de.sentry.io/0` | công khai |
| env | `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | `noidi`, `noidi-web`, `sntrys_xxx` | chỉ lúc build (upload source map) |
| env | `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST` | `phx_xxx`, `12345`, `https://eu.posthog.com` | chỉ cho script dashboard |

### Sự thật đã kiểm

- Node 24 bật trình phân giải TypeScript gốc → `next.config.ts` chạy như ESM của Node: **import tương đối phải có đuôi file**, không dùng alias `@/`, không `import x from "./package.json"` (đọc bằng `fs`).
- Next 16.4: `src/instrumentation.ts` (`register`, `onRequestError`), `src/instrumentation-client.ts` (chạy trước khi app tương tác, export `onRouterTransitionStart`). Docs: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation*.md`.
- Next 16.4 `global-error.tsx` nhận props `{ error: unknown; retry: () => void }` (không còn `reset`), tự render `<html>`/`<body>`, **không** có global CSS → phải `import "./globals.css"`.
- `cacheComponents` bật: route handler `GET` có thể bị prerender lúc build → route gây lỗi thử dùng **`POST`**.
- `@sentry/nextjs` 11.8: `Sentry.captureRequestError(error, request, context)`, `Sentry.captureRouterTransitionStart(href, navigationType)`; `withSentryConfig(config, { org, project, authToken, silent, telemetry, tunnelRoute, release: { name, create }, sourcemaps: { disable } })`.
- `posthog-js` 1.438: `defaults: "2026-08-30"` hợp lệ; `before_send: (cr: CaptureResult | null) => CaptureResult | null`; tùy chọn `ip` không còn tác dụng (bỏ IP làm ở cài đặt dự án PostHog).
- Vitest chạy `environment: "node"` (không có `document`) — code cần `document` phải nhận phụ thuộc tiêm vào.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/lib/analytics/release.mjs` | tạo | `buildRelease`, `resolveAppEnv` (dùng được từ `next.config.ts`) | 1 |
| `next.config.ts` | sửa | release/env, rewrites `/ingest`, `withSentryConfig` | 1 |
| `.env.example` | sửa | biến mới | 1 |
| `src/lib/analytics/env.ts` | tạo | đọc biến công khai | 2 |
| `src/lib/analytics/catalog.ts` | tạo | danh mục + `sanitizeEventProps` | 2 |
| `src/lib/analytics/track.ts` | tạo | `initAnalytics`, `track`, `identifyUser`, `resetUser` | 3 |
| `src/lib/analytics/posthog-config.ts` | tạo | `buildPostHogConfig`, `posthogBeforeSend` | 3 |
| `src/lib/analytics/active-timer.ts` | tạo | `createActiveTimer` | 4 |
| `src/lib/observability/sentry-options.ts` | tạo | tùy chọn Sentry dùng chung + scrub | 5 |
| `src/instrumentation-client.ts`, `src/instrumentation.ts` | tạo | khởi tạo | 5 |
| `src/app/global-error.tsx` | tạo | báo lỗi render gốc | 5 |
| `src/components/ui/button-tones.ts`, `src/components/ui/button.tsx`, `src/components/button-link.tsx` | tạo/tạo/sửa | nút thật dùng chung tone | 6 |
| `src/app/dev/telemetry/page.tsx`, `telemetry-panel.tsx`, `samples.ts`, `server-error/route.ts` | tạo | trang dev | 6 |
| `scripts/analytics/dashboard-spec.mjs`, `scripts/analytics/posthog-dashboard.mjs`, `package.json` (script) | tạo/sửa | dashboard | 7 |
| `docs/context/analytics.md`, `docs/context/architecture.md`, `docs/context/design-system.md` | tạo/sửa | tài liệu | 8 |
| `*.test.ts` cạnh từng file ở `src/lib/analytics/`, `src/lib/observability/` | tạo | unit | 2–7 |

## 4. Dữ liệu

Không đổi DB. Danh mục sự kiện (nguồn chuẩn sẽ là `catalog.ts`):

| Sự kiện | Thuộc tính (mọi sự kiện có `lesson_slug`, `lesson_version`) |
| --- | --- |
| `lesson_started` | — |
| `step_completed` | `step` ∈ `vocab`,`listen`,`test`,`shadowing`; `active_ms` |
| `listen_pass_completed` | `pass` ∈ 1,2,3 |
| `test_submitted` | `type` ∈ `mcq`,`gap`,`dictation`,`summary`; `score` |
| `sentence_recorded` | `mode` ∈ `repeat`,`shadow_text`,`shadow_blind`,`shadow_passage`; `score` |
| `lesson_completed` | `active_ms` |
| `vocab_saved` | `source` ∈ `pre_listen`,`tap` |

Luật giá trị: `lesson_slug` khớp `^[a-z0-9]+(-[a-z0-9]+)*$`, dài ≤ 80; `lesson_version` số nguyên 1–10000; `active_ms` số nguyên 0–14 400 000; `score` số hữu hạn 0–100, làm tròn 1 chữ số thập phân; enum so khớp tuyệt đối. Mọi thuộc tính trong bảng là **bắt buộc**.

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/dev/telemetry/server-error` | POST | nút trên trang dev | rỗng | không bao giờ 2xx | `appEnv === "production"` → 404 `{ "error": "not_found" }`; còn lại ném `Error("NóiĐi: lỗi server thử từ /dev/telemetry")` → 500 |
| `/ingest/static/:path*` → `https://eu-assets.i.posthog.com/static/:path*`; `/ingest/:path*` → `https://eu.i.posthog.com/:path*` | rewrite | posthog-js | | | |
| `/monitoring` | tunnel do `withSentryConfig` tạo | Sentry client | | | |

## 6. UI spec

### Trang công cụ đo lường — route `/dev/telemetry` (`src/app/dev/telemetry/page.tsx`, dưới root layout)

```
┌───────────── 375 px ─────────────┐
│ Công cụ đo lường                 │  h1
│ Chỉ có ở môi trường thử…         │  mô tả
│ ┌──────────────────────────────┐ │
│ │ PostHog   ● Đang bật         │ │  thẻ trạng thái (dl)
│ │ Sentry    ○ Chưa cấu hình    │ │
│ │ Phiên bản noidi@0.1.0+abc1234│ │
│ │ Môi trường local             │ │
│ └──────────────────────────────┘ │
│ Sự kiện mẫu                      │  h2
│ [lesson_started] (1 cột / 2 cột) │
│ … 7 nút                          │
│ [Gửi phiên học trọn vẹn]         │
│ [Gửi phiên bỏ dở sau bước nghe]  │
│ Lỗi thử                          │  h2
│ [Gây lỗi client] [Gây lỗi server]│
│ Đã gửi lesson_started            │  role="status"
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Container | `<main>` `mx-auto w-full max-w-3xl px-5 sm:px-8 py-12`; các khối `flex flex-col gap-8` |
| Kiểu chữ | h1 `font-display text-4xl font-extrabold tracking-tight text-ink`; mô tả `text-base text-ink-soft`; h2 `font-display text-2xl font-bold text-ink`; giá trị kỹ thuật (tên sự kiện, release) `font-mono text-sm` |
| Thẻ trạng thái | `<dl>` `rounded-3xl bg-mist p-6`, lưới `grid grid-cols-[auto_1fr] gap-x-6 gap-y-3`; `dt` `text-sm text-ink-soft`, `dd` `font-semibold text-ink`. Trạng thái có chữ + icon `lucide-react` `CircleCheck` (bật, `text-azure`) / `CircleOff` (tắt, `text-ink-soft`), icon `size-4 aria-hidden` |
| Lưới nút | `grid grid-cols-1 gap-3 md:grid-cols-2` |
| Nút | `Button` mới (bước 6): sự kiện tone `mist`, hai nút phiên mẫu tone `blue`, hai nút lỗi tone `ink`; `min-h-13 rounded-full px-7 font-semibold`, rộng 100% trong lưới |
| Trạng thái nút | hover theo tone + `-translate-y-0.5`; focus dùng viền toàn cục; disabled `cursor-not-allowed opacity-50` và không nhấc; nút sự kiện + phiên mẫu disabled khi PostHog tắt; nút "Gây lỗi" luôn bật |
| Dòng kết quả | `<p role="status" aria-live="polite" className="min-h-6 text-sm text-ink-soft">`; rỗng lúc đầu |
| Responsive | 375: 1 cột; 768 và 1280: 2 cột, container giữ `max-w-3xl` |
| Chuyển động | chỉ transition của nút (`transition-all duration-200`); `motion-reduce:transition-none motion-reduce:hover:translate-y-0` |
| A11y | một `h1`; mỗi nhóm nút là `<section aria-labelledby>`; nút là `<button type="button">`; vùng chạm ≥ 52 px |

Chữ trên giao diện (chép đúng):

- h1 `Công cụ đo lường`; mô tả `Chỉ có ở môi trường thử. Bắn sự kiện mẫu lên PostHog và gây lỗi thử để kiểm tra Sentry.`
- `dt`: `PostHog`, `Sentry`, `Phiên bản`, `Môi trường`; `dd` trạng thái: `Đang bật` / `Chưa cấu hình`
- h2 `Sự kiện mẫu`, `Lỗi thử`; nút sự kiện hiển thị đúng tên sự kiện (`lesson_started`…); `Gửi phiên học trọn vẹn`; `Gửi phiên bỏ dở sau bước nghe`; `Gây lỗi client`; `Gây lỗi server`
- Ghi chú dưới lưới sự kiện khi PostHog tắt: `Thêm NEXT_PUBLIC_POSTHOG_KEY vào .env.local để bật.` (`text-sm text-ink-soft`)
- Kết quả: `Đã gửi <tên sự kiện>` · `Đã gửi phiên học trọn vẹn (<n> sự kiện)` · `Đã gửi phiên bỏ dở (<n> sự kiện)` · `Đã gây lỗi client — xem Sentry` · `Đã gây lỗi server — xem Sentry` · khi fetch không trả 500: `Server trả <status>, không gây được lỗi`

### Trang lỗi gốc — `src/app/global-error.tsx`

`<html lang="vi">`, `<body className="flex min-h-full items-center justify-center bg-white p-8 font-sans text-ink">`, thẻ `max-w-md text-center flex flex-col gap-4`: h1 `font-display text-3xl font-bold` `Đã có lỗi xảy ra`; p `text-ink-soft` `NóiĐi gặp sự cố. Lỗi đã được ghi lại để sửa.`; `Button` tone `blue` `Thử lại` gọi `retry()`. `<title>Đã có lỗi · NóiĐi</title>`.

## 7. Các bước thực hiện

### Bước 1 — Release, môi trường, cấu hình Next

- [x] Xong
- **File:** `src/lib/analytics/release.mjs` (tạo, JSDoc kiểu), `src/lib/analytics/release.test.ts`, `next.config.ts`, `.env.example`
- **Tạo ra:** `buildRelease(version: string, sha: string | undefined): string` → `noidi@<version>+<sha 7 ký tự đầu>`, sha rỗng/undefined → `noidi@<version>+local`. `resolveAppEnv(vercelEnv: string | undefined): "production" | "preview" | "development" | "local"` (giá trị lạ → `local`).
- **next.config.ts:** import `./src/lib/analytics/release.mjs` (có đuôi). Version đọc `package.json` bằng `readFileSync`; sha = `VERCEL_GIT_COMMIT_SHA` hoặc `git rev-parse HEAD` (`execSync`, `stdio: ["ignore","pipe","ignore"]`, lỗi → undefined). Thêm `env: { NEXT_PUBLIC_APP_RELEASE, NEXT_PUBLIC_APP_ENV }`, `skipTrailingSlashRedirect: true`, `async rewrites()` theo mục 5 (static trước). Export `withSentryConfig(nextConfig, { org: SENTRY_ORG, project: SENTRY_PROJECT, authToken: SENTRY_AUTH_TOKEN, silent: !process.env.CI, telemetry: false, tunnelRoute: "/monitoring", release: { name: release, create: Boolean(SENTRY_AUTH_TOKEN) }, sourcemaps: { disable: !SENTRY_AUTH_TOKEN } })`. Giữ nguyên `cacheComponents`, `partialPrefetching`, `turbopack`.
- **.env.example:** thêm 2 khối có chú thích (PostHog; Sentry), các biến mục 2, ghi rõ biến nào chỉ build/script, "không bao giờ đặt tiền tố NEXT_PUBLIC_" cho `SENTRY_AUTH_TOKEN`, `POSTHOG_PERSONAL_API_KEY`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types` → xanh
- **AC:** 3

### Bước 2 — Biến công khai và danh mục sự kiện

- [x] Xong
- **File:** `src/lib/analytics/env.ts`, `env.test.ts`, `src/lib/analytics/catalog.ts`, `catalog.test.ts`
- **Tạo ra:**
  - `type TelemetryEnv = { posthogKey: string | null; posthogHost: string; sentryDsn: string | null; appEnv: AppEnv; release: string }`; `getTelemetryEnv(): TelemetryEnv` — đọc **literal** `process.env.NEXT_PUBLIC_…` (để Next inline); chuỗi rỗng → `null`; `posthogHost` mặc định `/ingest`; release mặc định `noidi@0.0.0+local`; `isDevToolsEnabled(appEnv: AppEnv): boolean` = `appEnv !== "production"`.
  - `EVENT_NAMES` (tuple `as const` theo thứ tự mục 4), `type EventName`; `LESSON_STEPS = ["vocab","listen","test","shadowing"] as const`; `TEST_TYPES`, `SHADOW_MODES`, `VOCAB_SOURCES` tương tự; `type EventProps<N extends EventName>` (map kiểu chặt, không có `string` tự do ngoài `lesson_slug`); `type EventPropsMap`.
  - `sanitizeEventProps<N extends EventName>(name: N, props: unknown): EventProps<N> | null` — tên lạ → `null`; bỏ mọi khóa ngoài lược đồ; khóa bắt buộc thiếu hoặc sai luật (mục 4) → `null`; `score` làm tròn 1 chữ số. Lược đồ khai báo một lần dạng dữ liệu (`EVENT_SCHEMA`), kiểu suy ra từ đó hoặc khai song song nhưng có test khớp.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → xanh
- **AC:** 1, 4

### Bước 3 — `track` và cấu hình PostHog

- [x] Xong
- **File:** `src/lib/analytics/track.ts`, `track.test.ts`, `src/lib/analytics/posthog-config.ts`, `posthog-config.test.ts`
- **Dùng:** `sanitizeEventProps`, `EVENT_NAMES`, `TelemetryEnv` · **Tạo ra:**
  - `type AnalyticsClient = { capture(name: string, props: Record<string, unknown>): unknown; identify(id: string): unknown; reset(): unknown }`
  - `initAnalytics(client: AnalyticsClient): void`; `isAnalyticsEnabled(): boolean`; `track<N extends EventName>(name: N, props: EventProps<N>): void` — chưa init → no-op; sanitize trả `null` → không gửi, `console.warn` chỉ khi `process.env.NODE_ENV !== "production"`; mọi lỗi của client bị nuốt (đo lường không bao giờ làm hỏng luồng học). `identifyUser(userId: string)` chỉ nhận UUID (regex), sai → bỏ qua; `resetUser()`. `__resetAnalyticsForTest()` export cho test.
  - `posthogBeforeSend(cr: CaptureResult | null): CaptureResult | null` — cho qua `EVENT_NAMES` ∪ `$pageview`,`$pageleave`,`$identify`,`$set`,`$create_alias`; sự kiện khác → `null`. Với 7 sự kiện: giữ khóa bắt đầu bằng `$`, `app_env`, `app_release`, và khóa trong lược đồ; bỏ phần còn lại.
  - `buildPostHogConfig(env: TelemetryEnv): Partial<PostHogConfig>` với đúng các giá trị: `api_host: env.posthogHost`, `ui_host: "https://eu.posthog.com"`, `defaults: "2026-08-30"`, `autocapture: false`, `capture_pageview: "history_change"`, `capture_pageleave: true`, `disable_session_recording: true`, `capture_heatmaps: false`, `capture_dead_clicks: false`, `rageclick: false`, `capture_exceptions: false`, `capture_performance: false`, `disable_surveys: true`, `disable_product_tours: true`, `disable_conversations: true`, `disable_web_experiments: true`, `advanced_disable_flags: true`, `disable_external_dependency_loading: true`, `mask_all_text: true`, `person_profiles: "identified_only"`, `persistence: "localStorage+cookie"`, `before_send: posthogBeforeSend`, `loaded: (ph) => ph.register({ app_env: env.appEnv, app_release: env.release })`. Kiểu `PostHogConfig`, `CaptureResult` import type từ `posthog-js`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types` → xanh
- **AC:** 1, 4

### Bước 4 — Bộ đếm thời gian học

- [x] Xong
- **File:** `src/lib/analytics/active-timer.ts`, `active-timer.test.ts`
- **Tạo ra:** `type VisibilitySource = { isVisible(): boolean; subscribe(onChange: () => void): () => void }`; `createActiveTimer(options?: { now?: () => number; visibility?: VisibilitySource; maxMs?: number }): { elapsedMs(): number; stop(): number }`. Mặc định `now = performance.now`, `visibility` từ `document.visibilityState` + `visibilitychange` khi có `document`, không có thì luôn hiện; `maxMs = 14_400_000`. Đếm chỉ lúc hiện; kết quả số nguyên ms, chặn trần `maxMs`; `stop()` hủy đăng ký, gọi lại trả cùng giá trị.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → xanh
- **AC:** 2 (phút học)

### Bước 5 — Sentry và khởi tạo

- [x] Xong
- **File:** `src/lib/observability/sentry-options.ts` + test, `src/instrumentation-client.ts`, `src/instrumentation.ts`, `src/app/global-error.tsx`
- **Tạo ra:** `buildSentryOptions(env: TelemetryEnv): { dsn: string | undefined; enabled: boolean; release: string; environment: AppEnv; sendDefaultPii: false; tracesSampleRate: 0; beforeSend; beforeBreadcrumb }`. `scrubSentryEvent(event)` xóa `request.data`, `request.cookies`, `request.headers.cookie`, `request.headers.authorization`, `user` trừ `user.id`. `beforeBreadcrumb` bỏ category `console` và `ui.input`.
- **instrumentation-client.ts:** `getTelemetryEnv()`; có DSN → `Sentry.init(buildSentryOptions(env))`; có key → `posthog.init(key, buildPostHogConfig(env))` rồi `initAnalytics(posthog)`; mỗi khối bọc `try/catch`. `export const onRouterTransitionStart = Sentry.captureRouterTransitionStart`.
- **instrumentation.ts:** `register()` async: `NEXT_RUNTIME === "nodejs"` hoặc `"edge"` → `Sentry.init(buildSentryOptions(getTelemetryEnv()))` (cùng một lời gọi, không cần file riêng). `export const onRequestError = Sentry.captureRequestError`.
- **global-error.tsx:** `"use client"`, `useEffect(() => Sentry.captureException(error), [error])`, UI theo mục 6.
- **Skill:** `react-best-practices`: `rerender-dependencies` (effect chỉ phụ thuộc `error`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types lint` → xanh
- **AC:** 3, 4

### Bước 6 — Nút dùng chung và trang `/dev/telemetry`

- [x] Xong
- **File:** `src/components/ui/button-tones.ts` (chuyển object `tones` từ `button-link.tsx` sang, export `buttonTones`, `type ButtonTone`, `buttonBase` = chuỗi lớp chung hiện có của `ButtonLink` cộng `motion-reduce:transition-none motion-reduce:hover:translate-y-0`), `button-link.tsx` dùng lại (giao diện không đổi), `src/components/ui/button.tsx` (`export function Button(props: { tone?: ButtonTone; onClick?: () => void; disabled?: boolean; className?: string; children: ReactNode })`, luôn `type="button"`, disabled theo mục 6).
- `src/app/dev/telemetry/samples.ts`: `SAMPLE_LESSON = { lesson_slug: "dev-sample", lesson_version: 1 }`; `sampleEvent(name)` trả một cặp hợp lệ cho từng sự kiện; `FULL_SESSION` (theo thứ tự: `lesson_started`, `vocab_saved` pre_listen, `step_completed` vocab 120000, `listen_pass_completed` 1/2/3, `step_completed` listen 480000, `test_submitted` mcq 80 + dictation 65, `step_completed` test 300000, `sentence_recorded` repeat 72 + shadow_text 68, `step_completed` shadowing 360000, `lesson_completed` 1260000); `ABANDONED_SESSION` (đến hết `step_completed` listen). Kiểu là danh sách `{ name, props }` hợp lệ theo `EventProps`.
- `page.tsx` (server): `if (!isDevToolsEnabled(getTelemetryEnv().appEnv)) notFound();` `metadata.title = "Công cụ đo lường · NóiĐi"`, `robots: { index: false }`; render khung + `<TelemetryPanel release appEnv sentryEnabled />`.
- `telemetry-panel.tsx` (`"use client"`): đọc `isAnalyticsEnabled()` sau mount (`useSyncExternalStore` hoặc state trong effect) để không lệch hydrate; nút gọi `track`; "Gây lỗi client" **ném lỗi trong `onClick`** (`Error("NóiĐi: lỗi client thử từ /dev/telemetry")`) — đặt dòng kết quả trước khi ném; "Gây lỗi server" `fetch("/dev/telemetry/server-error", { method: "POST" })`.
- `server-error/route.ts`: chỉ `POST` theo mục 5.
- **Skill:** `react-best-practices`: `rendering-hydration-no-flicker`, `rerender-functional-setstate`; `composition-patterns`: `architecture-avoid-boolean-props` (tone là enum, không thêm cờ boolean mới).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test build` → xanh, build không có biến môi trường PostHog/Sentry
- **AC:** 1, 3

### Bước 7 — Dashboard

- [x] Xong
- **File:** `scripts/analytics/dashboard-spec.mjs`, `scripts/analytics/posthog-dashboard.mjs`, `src/lib/analytics/dashboard-spec.test.ts` (import `../../../scripts/analytics/dashboard-spec.mjs`), `package.json` thêm `"analytics:dashboard": "node --env-file-if-exists=.env.local scripts/analytics/posthog-dashboard.mjs"`
- **Tạo ra:** `DASHBOARD_NAME = "NóiĐi · Học tập"`; `buildInsights(): Array<{ name: string; description: string; query: object }>` gồm đúng 3 insight (định dạng `{ kind: "InsightVizNode", source: … }`):
  1. `Phút học theo ngày` — `TrendsQuery`, series `EventsNode` `step_completed` `math: "sum"`, `math_property: "active_ms"`; `interval: "day"`; `trendsFilter: { formula: "A / 60000", display: "ActionsBar" }`; `dateRange: { date_from: "-30d" }`.
  2. `Phễu các bước trong bài` — `FunnelsQuery`, series: `lesson_started`, rồi 4 `step_completed` lọc `properties: [{ key: "step", value: ["<bước>"], operator: "exact", type: "event" }]` theo đúng thứ tự `LESSON_STEPS`, rồi `lesson_completed`; `funnelsFilter: { funnelOrderType: "ordered", funnelWindowInterval: 7, funnelWindowIntervalUnit: "day" }`; `-30d`.
  3. `Điểm trung bình theo tuần` — `TrendsQuery`, 2 series `test_submitted` và `sentence_recorded`, `math: "avg"`, `math_property: "score"`; `interval: "week"`; `-90d`.
- **posthog-dashboard.mjs:** thiếu `POSTHOG_PERSONAL_API_KEY`/`POSTHOG_PROJECT_ID` → in `Thiếu POSTHOG_PERSONAL_API_KEY hoặc POSTHOG_PROJECT_ID (xem docs/context/analytics.md)` và `exit 1`. Host `POSTHOG_API_HOST` mặc định `https://eu.posthog.com`; header `Authorization: Bearer <key>`. Luồng idempotent: `GET /api/projects/:id/dashboards/?limit=200` tìm tên trùng (bỏ `deleted`) → không có thì `POST`; `GET` dashboard chi tiết lấy `tiles[].insight`; mỗi insight trùng tên → `PATCH /api/projects/:id/insights/:insightId/` `{ query, description }`, không có → `POST /api/projects/:id/insights/` `{ name, description, query, dashboards: [dashboardId] }`. Phản hồi không ok → in method, đường dẫn, status, 300 ký tự đầu của body, `exit 1`. Cuối in `Dashboard: <host>/project/<id>/dashboard/<dashboardId>`. Không in khóa.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test lint` → xanh; `node scripts/analytics/posthog-dashboard.mjs` (không biến) → thông báo thiếu biến, mã thoát 1
- **AC:** 2

### Bước 8 — Tài liệu

- [x] Xong
- **File:** `docs/context/analytics.md` (tạo, ≤ 5 KB): tạo tài khoản PostHog EU + Sentry; cài đặt dự án PostHog "Discard client IP data"; biến môi trường; chạy `npm run analytics:dashboard` và scope khóa cần (`dashboard:write`, `insight:write`, `project:read`); cách gắn sự kiện ở story sau (gọi `track` + `createActiveTimer`, không bao giờ truyền chữ người học); lọc `app_env` khi có production; `proxy.ts` sau này phải loại `/ingest` và `/monitoring` khỏi `matcher`; luật dữ liệu cá nhân trước beta (E08). Không chép lại bảng sự kiện — trỏ tới `catalog.ts`.
- `docs/context/architecture.md`: mục "Hiện trạng repo" thêm 1 dòng PostHog/Sentry + `src/lib/analytics/`; mục "Bí mật và môi trường" thêm tên biến. `docs/context/design-system.md` bảng component thêm `Button` (`src/components/ui/button.tsx`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint` → xanh

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1 | unit | `catalog.test.ts` | mỗi sự kiện với props mẫu hợp lệ → trả đúng object; enum sai / thiếu khóa bắt buộc / `score` 101 / `active_ms` âm hoặc thập phân → `null`; `score` 72.345 → 72.3 |
| AC1 | unit | `track.test.ts` | client giả: `track` gọi `capture(name, props đã lọc)`; trước `initAnalytics` không gọi gì; client ném lỗi → `track` không ném |
| AC2 | unit | `dashboard-spec.test.ts` | 3 insight đúng tên; mọi `event` thuộc `EVENT_NAMES`; phễu: `lesson_started`, 4 bước đúng thứ tự `LESSON_STEPS`, `lesson_completed`; công thức `A / 60000`; interval `day`/`week`; math `sum`/`avg` |
| AC2 | unit | `active-timer.test.ts` | đồng hồ + visibility giả: hiện 1000 → ẩn 5000 → hiện 500 → `stop()` = 1500; `stop()` lần 2 cùng giá trị và đã hủy đăng ký; vượt `maxMs` → `maxMs`; kết quả là số nguyên |
| AC3 | unit | `release.test.ts`, `sentry-options.test.ts` | `buildRelease("0.1.0","abcdef1234")` = `noidi@0.1.0+abcdef1`; sha undefined → `+local`; `resolveAppEnv` 4 giá trị + lạ; options: `sendDefaultPii false`, release/environment từ env, `enabled false` khi không DSN |
| AC4 | unit | `catalog.test.ts`, `posthog-config.test.ts`, `sentry-options.test.ts` | props có `summary_text`, `answer`, `audio`, `transcript` → bị bỏ; `posthogBeforeSend` chặn `$autocapture`, `$exception`, sự kiện lạ, bỏ khóa lạ của sự kiện hợp lệ và giữ `$current_url`, `app_env`; config có đủ giá trị tắt ở bước 3; `scrubSentryEvent` xóa `request.data`, cookie, `user.email` |
| Trọng tâm 1: thiếu khóa | unit + build | `track.test.ts`, bước 6 | không init → no-op; `getTelemetryEnv` với biến rỗng → `null`; build xanh không biến |
| Trọng tâm 2: cast `as never` | unit | `catalog.test.ts` | `sanitizeEventProps("step_completed", { …, transcript: "x" } as never)` → không có `transcript`; `step: "free text"` → `null` |
| Trọng tâm 3: `active_ms` | unit | `active-timer.test.ts` | như AC2 |
| Trọng tâm 4: trang dev ở production | unit | `env.test.ts` | `isDevToolsEnabled("production") === false`, 3 giá trị còn lại `true` |
| Trọng tâm 5: lộ khóa bí mật | tay (điều phối viên) | — | sau build: `grep -r "SENTRY_AUTH_TOKEN\|POSTHOG_PERSONAL_API_KEY" .next/static` → rỗng |
| AC1–3 thật | tay (điều phối viên + bạn) | — | có khóa thật: bấm 7 nút + 2 phiên → PostHog Activity; 2 nút lỗi → 2 issue Sentry có `release`; chạy script 2 lần → 1 dashboard, 3 insight |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên): `npm run build` với và không có biến; kiểm UI `/dev/telemetry` bằng `ui-verifier`; kiểm tay với tài khoản thật.

## 10. Không được làm

- Không thêm thư viện ngoài hai gói đã cài; không chạy `npx @sentry/wizard`.
- Không tạo `sentry.*.config.ts` ở gốc, không sửa `src/app/layout.tsx`, không đổi giao diện landing.
- Không gửi thuộc tính chuỗi tự do nào, không bật autocapture/replay/tracing.
- Không ghi khóa thật vào bất kỳ file nào; không sửa `.env.local`.
- Không đổi DB, `supabase/`, `packages/`, `pipeline/`.

## 11. Câu hỏi còn mở

(rỗng)
