---
id: E00-US04
status: approved
updated: 2026-11-04
---

# Plan · E00-US04 · Đo lường hành vi và theo dõi lỗi

## 1. Hiểu story

Bạn (người làm sản phẩm, đồng thời là người học chính) cần trả lời trong 1 phút: tuần này học bao nhiêu phút, bước nào hay bị bỏ, lỗi nào xảy ra nhiều nhất. Story dựng **hạ tầng** cho việc đó: PostHog nhận 7 sự kiện học có kiểu chặt và chỉ chứa thuộc tính được phép; Sentry nhận lỗi client + server kèm phiên bản phát hành; một dashboard PostHog 3 biểu đồ tạo bằng script. App chưa có luồng học, nên các story sau (E03–E05) gọi `track()` ở luồng thật — DoD đã yêu cầu "sự kiện của story hiện trong PostHog". Trang `/dev/telemetry` (tắt ở production) bắn sự kiện mẫu và lỗi thử để kiểm thử ngay bây giờ.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/app/layout.tsx` | Root layout, font, `MotionProvider` | Không cần sửa: khởi tạo nằm ở `instrumentation-client.ts` |
| `src/app/` | Chỉ có landing (`page.tsx`), chưa có `global-error.tsx`, chưa có `instrumentation*.ts` | Thêm `instrumentation.ts`, `instrumentation-client.ts` ở `src/`, `global-error.tsx`, trang dev |
| `next.config.ts` | `cacheComponents`, `partialPrefetching`, rule Turbopack cho CSS | Bọc `withSentryConfig`, thêm rewrites `/ingest`, biến release |
| `.env.example` | Biến Supabase | Thêm biến PostHog, Sentry |
| `package.json` | Version `0.1.0`; chưa có thư viện đo lường | Thêm `posthog-js`, `@sentry/nextjs` (peer `next ^16` hợp lệ); script `analytics:dashboard` |
| `supabase/migrations/…core_schema.sql` | `lesson_progress.step` (text), `test_attempt.type in (mcq, gap, dictation)`, `speech_attempt.mode` (text) | Enum sự kiện khớp với các giá trị này |
| `node_modules/next/dist/docs/…/instrumentation*.md` | `register`, `onRequestError`, `onRouterTransitionStart` | API Next 16.4 dùng cho Sentry |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Tài khoản PostHog/Sentry | Tạo mới khi tới bước kiểm tay; PostHog Cloud **EU** (`eu.i.posthog.com`), Sentry gói free. Thiếu khóa → code no-op, không lỗi | Bạn |
| 2 | Ghi 7 sự kiện khi app chưa có luồng học | Module `track()` kiểu chặt + lọc thuộc tính; trang `/dev/telemetry` bắn sự kiện mẫu và lỗi thử, tắt ở production. Story sau gắn vào luồng thật | Bạn |
| 3 | "Phút học" tính từ đâu | `active_ms` trên `step_completed` (thời gian thực học của bước, dừng khi tab ẩn); phút/ngày = tổng `active_ms` ÷ 60000. Story này cung cấp sẵn bộ đếm `createActiveTimer()` | Bạn |
| 4 | Dashboard tạo thế nào | Script `scripts/analytics/posthog-dashboard.mjs` dùng personal API key (chỉ `.env.local`), tạo hoặc cập nhật (idempotent theo tên) | Bạn |
| 5 | Autocapture, session replay, heatmap | **Tắt hết**: autocapture ghi chữ của phần tử được bấm (có thể là đáp án), replay ghi DOM (transcript, tóm tắt). Chỉ gửi 7 sự kiện + `$pageview`/`$pageleave` | Suy ra từ AC 4 |
| 6 | Bị trình chặn quảng cáo chặn | Proxy PostHog qua rewrites `/ingest/*` của Next; Sentry qua `tunnelRoute: "/monitoring"` | Suy ra (hướng dẫn chuẩn của PostHog/Sentry cho Next) |
| 7 | Chuỗi phiên bản phát hành | `noidi@<package.version>+<sha7>`; sha lấy từ `VERCEL_GIT_COMMIT_SHA`, không có thì `git rev-parse`, không có git thì `local`. Tính một lần trong `next.config.ts`, đưa ra `NEXT_PUBLIC_APP_RELEASE`, dùng chung cho Sentry client/server và super property PostHog | Suy ra |
| 8 | Môi trường | `app_env` = `VERCEL_ENV` (`production`/`preview`/`development`) hoặc `local`. Gắn vào mọi sự kiện PostHog và `environment` của Sentry. Trang dev tắt khi `app_env = production` | Suy ra |
| 9 | Danh tính người dùng | Chưa có đăng nhập: ẩn danh, `person_profiles: "identified_only"`. Cung cấp `identifyUser(userId)` / `resetUser()` (chỉ UUID Supabase, không email) cho E00-US02 gắn vào | Suy ra |
| 10 | Tracing / performance Sentry | Không bật (`tracesSampleRate: 0`); story chỉ cần lỗi, giữ trong hạn mức free | Suy ra |
| 11 | Source map | Upload chỉ khi có `SENTRY_AUTH_TOKEN` lúc build (Vercel ở E08); local build không cần token, không lỗi | Suy ra |

## 4. Phạm vi

**Trong phạm vi:**

- Cài và khởi tạo PostHog (client) + Sentry (client, server Node, edge) theo `instrumentation*.ts` của Next 16.4; `global-error.tsx` báo lỗi render.
- Danh mục 7 sự kiện có kiểu + bộ lọc thuộc tính chạy lúc runtime; super property `app_env`, `app_release`.
- Bộ đếm `createActiveTimer()` cho `active_ms`.
- Trang `/dev/telemetry`: bắn từng sự kiện mẫu, bắn "một phiên học mẫu" (đủ phễu), gây lỗi client, gây lỗi server.
- Script tạo dashboard "NóiĐi · Học tập" 3 insight.
- Biến môi trường mới trong `.env.example`; hướng dẫn tạo tài khoản, cài đặt dự án PostHog (bỏ IP) trong `docs/context/analytics.md`; cập nhật `architecture.md`.
- Unit test cho catalog/bộ lọc, release, no-op khi thiếu khóa, active timer.

**Ngoài phạm vi:**

- Gắn `track()` vào luồng học thật (E03–E05 làm khi có màn hình).
- Gọi `identifyUser` khi đăng nhập (E00-US02).
- Lọc dashboard theo môi trường production, banner đồng ý cookie cho beta (E08).
- Gửi sự kiện từ server (`posthog-node`), tracing hiệu năng, session replay.
- Bảng `daily_activity` (Supabase) — nguồn khác cho streak, không đụng.

**Anti-goal:** Dashboard có số nhưng không trả lời được 3 câu hỏi trong 1 phút (ví dụ phút học bị đếm cả lúc tab ẩn, phễu không theo đúng thứ tự bước), hoặc bất kỳ chữ nào người học gõ/nói lọt vào PostHog/Sentry.

## 5. Giải pháp

Một module `src/lib/analytics/` là lối duy nhất để gửi sự kiện: `track(name, props)` có kiểu theo từng sự kiện (TypeScript bắt sai lúc compile), và bộ lọc runtime chỉ giữ các khóa nằm trong danh sách cho phép của sự kiện đó, kiểm giá trị (enum, số nguyên trong khoảng, slug). Khóa lạ hoặc giá trị sai bị bỏ (dev: `console.warn`). PostHog khởi tạo trong `src/instrumentation-client.ts` khi có `NEXT_PUBLIC_POSTHOG_KEY`; `before_send` của PostHog chặn thêm một lớp: chỉ cho qua 7 sự kiện + `$pageview`/`$pageleave` (+ sự kiện nội bộ cần thiết như `$identify`).

Sentry dùng `@sentry/nextjs`: client init trong `instrumentation-client.ts` (cùng `onRouterTransitionStart`), server/edge init trong `instrumentation.ts` `register()`, `onRequestError = Sentry.captureRequestError`, `global-error.tsx` gọi `captureException`. `sendDefaultPii: false`, không replay, không tracing; `beforeSend` xóa `request.data`/cookies. `release` và `environment` lấy từ quyết định 7–8. Thiếu DSN → không init.

Dashboard tạo bằng script Node gọi PostHog REST API (`/api/projects/:id/dashboards`, `/insights`), tìm theo tên để cập nhật thay vì tạo trùng.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Autocapture của PostHog | Ghi chữ của nút/ô được bấm, dễ lọt đáp án; sự kiện không có thuộc tính học (bước, điểm) |
| PostHog thay luôn Sentry (error tracking của PostHog) | Plan gốc chốt Sentry; Sentry có release/source map, nhóm lỗi tốt hơn |
| Gửi sự kiện qua route handler server (`posthog-node`) | Mọi sự kiện phát sinh ở client; thêm route, thêm độ trễ, không lợi gì lúc này |
| Tính phút học từ `daily_activity` | Bạn chọn PostHog; `daily_activity` vẫn dùng cho streak ở story khác |
| Khởi tạo trong một `Provider` client ở `layout.tsx` | Next 16 có `instrumentation-client.ts` chạy trước khi app tương tác, không cần biến layout thành client boundary |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** Không đổi DB. Danh mục sự kiện (mọi sự kiện có `lesson_slug`, `lesson_version` trừ khi ghi khác):

  | Sự kiện | Thuộc tính riêng |
  | --- | --- |
  | `lesson_started` | — |
  | `step_completed` | `step` ∈ `vocab`, `listen`, `test`, `shadowing`; `active_ms` (số nguyên ≥ 0, ≤ 4 giờ) |
  | `listen_pass_completed` | `pass` ∈ 1, 2, 3 |
  | `test_submitted` | `type` ∈ `mcq`, `gap`, `dictation`, `summary`; `score` 0–100 |
  | `sentence_recorded` | `mode` ∈ `repeat`, `shadow_text`, `shadow_blind`, `shadow_passage`; `score` 0–100 |
  | `lesson_completed` | `active_ms` (tổng bài, để đối chiếu) |
  | `vocab_saved` | `source` ∈ `pre_listen`, `tap` — **không** gửi chữ của từ |

  Super property: `app_env`, `app_release`. Không có thuộc tính chuỗi tự do nào.
- **API / server:** `src/instrumentation.ts` (Sentry server/edge, `onRequestError`); Sentry tunnel `/monitoring`; rewrites `/ingest/*` → `eu.i.posthog.com`, `/ingest/static/*` → `eu-assets.i.posthog.com`; route `GET /dev/telemetry/server-error` ném lỗi (404 ở production).
- **UI:** `/dev/telemetry` — một trang công cụ đơn giản theo `design-system.md`: trạng thái kết nối (PostHog bật/tắt, Sentry bật/tắt, release, env), lưới nút "Gửi <sự kiện>", nút "Gửi phiên học mẫu", nút "Gây lỗi client", "Gây lỗi server"; mỗi nút báo kết quả ngắn ("Đã gửi lesson_started"). Production → `notFound()`.
- **Dịch vụ ngoài, biến môi trường** (chưa có, bạn tạo ở bước kiểm tay):
  - `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` (`/ingest`), `NEXT_PUBLIC_SENTRY_DSN` — công khai.
  - `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` — chỉ lúc build, để upload source map.
  - `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST` (`https://eu.posthog.com`) — chỉ cho script dashboard.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Ghi 7 sự kiện với thuộc tính (bước, loại + điểm, chế độ + điểm) | Catalog + `track()` có kiểu; trang dev bắn từng sự kiện và phiên mẫu | Unit: mỗi sự kiện hợp lệ qua được, gọi `posthog.capture` đúng tên/thuộc tính (mock). Tay: Activity của PostHog thấy đủ 7 sự kiện |
| Dashboard: phút học theo ngày, phễu bước, điểm TB theo tuần | Script tạo 3 insight: Trends ngày sum(`active_ms`)÷60000; Funnel `lesson_started` → `step_completed` (vocab → listen → test → shadowing) → `lesson_completed`; Trends tuần avg(`score`) của `test_submitted` và `sentence_recorded` | Unit: hàm dựng payload insight (không gọi mạng). Tay: chạy script 2 lần → 1 dashboard, 3 insight có số từ phiên mẫu |
| Lỗi client và server trong Sentry kèm release | Sentry client/server init với `release`; `onRequestError`; `global-error.tsx` | Unit: `buildRelease()`. Tay: 2 nút lỗi trên trang dev → 2 issue trong Sentry, tag `release = noidi@0.1.0+<sha>`, `environment` đúng |
| Không gửi audio, tóm tắt, đáp án | Không thuộc tính chuỗi tự do; bộ lọc runtime bỏ khóa lạ; `before_send` PostHog chặn sự kiện ngoài danh mục; autocapture/replay tắt; Sentry không PII, xóa `request.data` | Unit: truyền `summary_text`, `answer`, `audio` → bị bỏ; sự kiện lạ bị chặn; cấu hình init có `autocapture: false`, `disable_session_recording: true` |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Không có khóa PostHog/Sentry (CI, máy mới) | Không init, `track()` no-op, build và test xanh, không lỗi console | Unit no-op; `npm run build` không có biến |
| Code sau gọi `track()` kèm cast `as never`/`as any` để nhét chuỗi tự do (vd. `transcript`) | Bộ lọc runtime vẫn bỏ khóa và chuỗi không thuộc enum | Unit với cast |
| `active_ms` khi tab ẩn, khi bước kéo dài qua đêm, hoặc gọi `stop()` hai lần | Không đếm lúc ẩn; chặn trần 4 giờ; `stop()` lần hai trả cùng giá trị | Unit active timer với `document.visibilityState` giả |
| Trang `/dev/telemetry` và route lỗi server lộ ở production | `notFound()` / 404 khi `app_env = production` | Unit/test hàm gate; xem lại ở review |
| Khóa bí mật lọt ra client (`SENTRY_AUTH_TOKEN`, `POSTHOG_PERSONAL_API_KEY`) | Chỉ đọc trong `next.config.ts`/script, không có tiền tố `NEXT_PUBLIC_`, không có trong bundle | `grep` thư mục `.next/static` sau build |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| `withSentryConfig` chưa hợp với Turbopack/`cacheComponents` của Next 16.4 | Đọc docs Sentry bản 11 trước khi code; build local là cổng; nếu vướng thì bỏ `withSentryConfig` (chỉ mất upload source map/tunnel), vẫn giữ init thủ công |
| posthog-js + Sentry làm nặng landing | Đo kích thước First Load trước/sau trong `implement-report.md`; chấp nhận nếu tăng ≤ khoảng 80 KB gzip, vượt thì tải PostHog lười |
| Sự kiện từ trang dev lẫn vào số thật | Mọi sự kiện có `app_env`; lọc theo production khi có production (E08) |
| API PostHog (insight query) đổi định dạng | Script dùng định dạng `query` (InsightVizNode) hiện hành, ghi phiên bản API đã thử trong docs; lỗi API in rõ thông báo |
| Beta 10–20 người: luật dữ liệu cá nhân VN cần thông báo/đồng ý | Ghi vào `docs/context/analytics.md` như việc của E08; hiện chỉ bạn dùng |

## 10. Chia bước lớn

1. Cài `posthog-js`, `@sentry/nextjs`; `next.config.ts`: release, rewrites, `withSentryConfig`; `.env.example`.
2. `src/lib/analytics/`: catalog, bộ lọc, `track`/`identifyUser`/`resetUser`, active timer, env/release + unit test.
3. `instrumentation-client.ts`, `instrumentation.ts`, cấu hình Sentry, `global-error.tsx`.
4. Trang `/dev/telemetry` + route lỗi server.
5. Script dashboard + `docs/context/analytics.md`, cập nhật `architecture.md`.
6. Kiểm tay với tài khoản thật: sự kiện trong PostHog, 2 issue trong Sentry, dashboard.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (chỉ trang dev)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — chưa có, bạn tạo ở bước 6
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
