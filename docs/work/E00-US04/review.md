---
id: E00-US04
verdict: changes-requested
round: 1
reviewer: claude
updated: 2026-11-05
---

# Review · E00-US04 · vòng 1

## Tóm tắt

Code đúng spec ở hầu hết các điểm. Danh mục sự kiện có lọc runtime chặt, PostHog đã tắt mọi chế độ thu tự động, Sentry xóa body/cookie/authorization (header IP đã được SDK bỏ vì `sendDefaultPii: false`). `/dev/telemetry` và route POST đóng ở production nhờ `env` trong `next.config.ts`, giá trị này được inline lúc build cho cả server lẫn client. Không có khóa bí mật trong `.next/static`, và tunnel `/monitoring` cùng rewrite `/ingest` có mặt trong `routes-manifest.json`. Còn **1 major**: chunk telemetry nạp ở mọi trang, kể cả landing, nặng khoảng 223 KB gzip, vượt xa ngân sách 80 KB mà plan đặt ra, và implement-report không có số đo. Ngoài ra có vài minor về lớp phòng thủ thứ hai của `before_send` và URL trong `$pageview`. Việc kiểm tay với tài khoản thật (AC1–3) vẫn chưa có bằng chứng.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Ghi 7 sự kiện (`step_completed` có bước, `test_submitted` có loại + điểm, `sentence_recorded` có chế độ + điểm…) | đạt (mức thư viện + trang dev; việc gắn vào luồng học nằm ngoài phạm vi theo cooking §1) | `src/lib/analytics/catalog.ts:1-41` (`EVENT_NAMES`, `EVENT_SCHEMA`); `track.ts:19-31`; test `catalog.test.ts` "accepts %s and strips arbitrary learner data", "rejects invalid enums, durations and scores"; `track.test.ts` "sanitizes events…", "is a no-op before initialization"; `src/app/dev/telemetry/samples.ts` |
| 2. Dashboard: phút học theo ngày, phễu các bước, điểm TB theo tuần | đạt ở mức code/unit; **chưa kiểm** với PostHog thật | `scripts/analytics/dashboard-spec.mjs:5-56`; `posthog-dashboard.mjs:27-43` (luồng idempotent); `dashboard-spec.test.ts` (4 ca); `active-timer.test.ts` (4 ca); script không có biến → thông báo đúng, `exit=1` (đã chạy lại) |
| 3. Lỗi client và server vào Sentry kèm phiên bản | đạt ở mức code/unit; **chưa kiểm** với Sentry thật | `next.config.ts:4-20,24,52-61` (release là một chuỗi, dùng chung cho `env` và `withSentryConfig`); `instrumentation.ts:5-11` (`onRequestError`); `instrumentation-client.ts:10-25`; `global-error.tsx:9`; `sentry-options.ts:22-34`; test `release.test.ts`, `sentry-options.test.ts` "…preserves release and environment" |
| 4. Không gửi audio, tóm tắt, đáp án | đạt (lớp chính là `track` + `sanitizeEventProps`; lớp phụ `before_send` còn hở, xem #2 và #3) | `catalog.ts:52-65`; `posthog-config.ts:9-48`; `sentry-options.ts:4-20,32-33`; test `catalog.test.ts` (cast `as never` với `summary_text/answer/audio/transcript`), `posthog-config.test.ts` (3 ca), `sentry-options.test.ts` (3 ca) |

Trọng tâm review trong plan §8:

| Trọng tâm | Kết quả | Bằng chứng |
| --- | --- | --- |
| Không có khóa | đạt | `track.test.ts` "is a no-op…"; `env.test.ts` "disables unconfigured clients…"; build xanh khi không có biến (điều phối viên) |
| Cast `as never` | đạt | `catalog.test.ts:22-31`, `track.test.ts:20-21` |
| `active_ms` | đạt | `active-timer.test.ts` (ẩn/hiện, chặn trần 4 giờ, `stop()` gọi hai lần) |
| Trang dev ở production | đạt | `env.test.ts` "hides dev tools only in production"; `page.tsx:13`, `route.ts:4-6`; `NEXT_PUBLIC_APP_ENV` lấy từ `VERCEL_ENV` lúc build, inline qua `env` (docs `01-next-config-js/env.md`: "replace … at build time"). Mặc định fail-open, xem #4 |
| Lộ khóa bí mật | đạt | reviewer đã chạy `grep -rl "SENTRY_AUTH_TOKEN\|POSTHOG_PERSONAL_API_KEY\|sntrys_\|phx_" .next/static` → rỗng; `env` chỉ chứa `NEXT_PUBLIC_APP_RELEASE`, `NEXT_PUBLIC_APP_ENV` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (reviewer chạy lại) |
| types | đạt (reviewer chạy lại) |
| test | đạt (reviewer chạy lại) |
| build | đạt (điều phối viên chạy ngoài sandbox; reviewer không build lại, chỉ soi `.next/` hiện có) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa |
| --- | --- | --- | --- | --- | --- |
| 1 | major | `src/instrumentation-client.ts:1-2,16-22` | `posthog-js` (bản `dist/module.mjs` đầy đủ, khoảng 108 KB gzip, gồm cả code surveys/recorder) và `@sentry/nextjs` được import tĩnh, nên được gói vào `static/chunks/0dynz766n1c40.js`, **223 KB gzip**, có trong `index.html` của landing. Bản build này không có khóa nào, nên người dùng vẫn tải chunk dù PostHog/Sentry đang tắt. Plan §9 cho phép tăng tối đa khoảng 80 KB gzip, "vượt thì tải PostHog lười"; implement-report không có số đo First Load. | Chỉ tải PostHog khi có khóa và tải lười: `if (env.posthogKey) void import("posthog-js").then(({ default: posthog }) => { posthog.init(…); initAnalytics(posthog); })` (bọc `catch`). Khi đó `TelemetryPanel` không còn dựa được vào việc init đồng bộ (`telemetry-panel.tsx:11-13`): cho `track.ts` một `subscribe` (listener khi `initAnalytics` chạy) và dùng nó trong `useSyncExternalStore`. Cân nhắc thêm `posthog-js/dist/module.slim` (khoảng 52 KB gzip), nhưng phải kiểm xem bản slim có đủ capture/pageview không. Ghi số đo First Load trước/sau vào implement-report. | implementer |
| 2 | minor | `src/lib/analytics/posthog-config.ts:11-19` | Với 7 sự kiện catalog, `before_send` chỉ lọc **khóa**, không lọc **giá trị**. Nó cũng giữ mọi khóa bắt đầu bằng `$`, kể cả `$set`/`$set_once`. Một lời gọi thẳng `posthog.capture("test_submitted", { …, type: "<câu trả lời>" })` hoặc `{ $set: { email } }`, không qua `track`, vẫn lọt. Lớp `track` vẫn đúng, nên đây chỉ là chỗ hở của lớp phòng thủ thứ hai. | Trong nhánh catalog: `const clean = sanitizeEventProps(name, cr.properties); if (!clean) return null;`, rồi ghép `clean` với các khóa `$` (trừ `$set`, `$set_once`, `$unset`) cùng `app_env`, `app_release`. Thêm ca test: enum sai đi thẳng vào `before_send` → `null`; `$set` bị bỏ. | điều phối viên |
| 3 | minor | `src/lib/analytics/posthog-config.ts:20` | `$pageview`/`$pageleave`/`$identify`/`$set` đi qua nguyên vẹn. `$current_url`, `$referrer`, `$initial_current_url` giữ cả query và hash. Khi có đăng nhập Supabase (`?code=…`, `#access_token=…`) hoặc trang tìm kiếm, mã và chuỗi người dùng nhập sẽ vào PostHog. Hiện chưa có route nào như vậy. | Trong `before_send`, cắt `?…`/`#…` khỏi các thuộc tính URL (`$current_url`, `$referrer`, `$initial_current_url`, `$initial_referrer`) cho mọi sự kiện, kèm 1 ca test. Không làm thì tối thiểu ghi vào `docs/context/analytics.md` như việc bắt buộc trước story đăng nhập. | điều phối viên |
| 4 | minor | `src/lib/analytics/release.mjs:10-18`, `src/lib/analytics/env.ts:22-24` | Cổng chặn trang dev **fail-open**: thiếu `VERCEL_ENV` lúc build (host không phải Vercel, hoặc tắt "expose system env vars") cho ra `local`, và khi đó `/dev/telemetry` cùng `POST /dev/telemetry/server-error` mở ở bản production. Ngoài ra preview của Vercel là URL công khai, ai cũng có thể bấm liên tục để đốt quota Sentry. | Kiến trúc đã chốt Vercel, nên chỉ cần ghi rõ vào checklist E08 ("kiểm `/dev/telemetry` trả 404 trên production"). Hoặc fail-closed: trong `next.config.ts`, khi `process.env.NODE_ENV === "production"` mà không có `VERCEL_ENV` thì chỉ coi là `local` nếu có cờ rõ ràng (ví dụ `NOIDI_ALLOW_DEV_TOOLS=1`). | điều phối viên |
| 5 | minor | `src/lib/observability/sentry-options.ts:28` | `tracesSampleRate: 0` **không** tắt tracing: `@sentry/core` `hasSpansEnabled` kiểm `tracesSampleRate != null`, nên vẫn tạo span (không lấy mẫu), vẫn gắn header `sentry-trace`/`baggage` vào fetch cùng origin, và `browserTracingIntegration` vẫn nằm trong bundle. Cách này lệch ý "không bật tracing" (cooking §10), dù trùng chữ của bước 5. | Bỏ hẳn khóa `tracesSampleRate` (để `undefined`) và sửa test `sentry-options.test.ts:13-16` cho khớp. Lưu ý `bundleSizeOptimizations.excludeTracing` chỉ có tác dụng với webpack, Turbopack không dùng được. | điều phối viên |
| 6 | minor | cooking §8 dòng "AC1–3 thật" | Chưa có bằng chứng kiểm với tài khoản thật: 7 sự kiện + 2 phiên trong PostHog Activity, 2 issue Sentry có `release`, script chạy 2 lần → 1 dashboard, 3 insight. Định dạng payload chưa được thử với API thật (`trendsFilter.formula` so với `formulaNodes` mới hơn; đường dẫn `/api/projects/:id/` so với `/api/environments/:id/`). | Bạn hoặc điều phối viên kiểm trước khi merge, rồi ghi kết quả vào `implement-report.md` hoặc `pr-body.md`. Script lỗi thì sửa `dashboard-spec.mjs`. | điều phối viên |
| 7 | nit | `scripts/analytics/dashboard-spec.mjs:1` | Import `catalog.ts` từ Node khiến mỗi lần chạy in cảnh báo `MODULE_TYPELESS_PACKAGE_JSON`. | Chấp nhận được. Muốn sạch thì đưa `LESSON_STEPS` vào một `.mjs` dùng chung, hoặc chạy script với `--disable-warning=MODULE_TYPELESS_PACKAGE_JSON` trong `package.json`. | điều phối viên |
| 8 | nit | `scripts/analytics/posthog-dashboard.mjs:16-20` | `fetch` không có timeout, nên script treo khi mạng nghẽn. | Thêm `signal: AbortSignal.timeout(30_000)`. | điều phối viên |
| 9 | nit | `src/app/global-error.tsx:14` | `min-h-full` trên `<body>` không có tác dụng vì `<html>` không có chiều cao, nên thẻ lỗi không được canh giữa theo chiều dọc. Cách viết này theo đúng spec. | Đổi thành `min-h-dvh`. | điều phối viên |
| 10 | nit | `src/app/dev/telemetry/telemetry-panel.tsx:50-52` | Khi lỗi mạng, panel báo `Server trả 0, không gây được lỗi`, câu này dễ hiểu nhầm (ruling đã ghi trong implement-report). | Giữ nguyên hoặc đổi thành `Không gọi được server`. | điều phối viên |

Đã kiểm và **không** thành phát hiện:

- Sentry tự bỏ các header IP (`X-Forwarded-For`…) khi `include.ip = false` (`@sentry/core` `requestdata.js:176-180`).
- Source map trình duyệt bị xóa sau upload: `getFinalConfigObjectBundlerUtils.js:123-147` tự đặt `deleteSourcemapsAfterUpload: true` cho Turbopack.
- `@sentry/nextjs/config` là export hợp lệ của 11.8.
- Props `{ error, retry }` của `global-error` khớp docs Next 16.4 (`error.md`).
- `env` của `next.config` inline cho cả bundle server, nên `route.ts` và `page.tsx` đọc được `NEXT_PUBLIC_APP_ENV`.
- Luồng idempotent của script: tìm dashboard theo tên (bỏ `deleted`) → `tiles[].insight` → `PATCH` bản trùng tên, `POST` kèm `dashboards: [id]` cho bản mới. Lỗi được che khóa và in tối đa 300 ký tự body.

Mốc diff của vòng này: `c68d581..99ede95`.

## Kiểm tra UI

Reviewer không chạy lại Playwright, vì điều phối viên đã kiểm (ảnh `docs/work/E00-US04/screens/dev-telemetry-{375,768,1280}.png`, kết quả trong implement-report §Kiểm tra UI). Đọc code: chữ tiếng Việt, cấu trúc h1/h2/`section aria-labelledby`, `role="status"`, lưới 1/2 cột, nút `type="button"` cao 52 px, reduced-motion đều khớp cooking §6.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/dev/telemetry` (không có khóa) | đạt | đạt | đạt | theo ui-verifier; chưa kiểm focus bằng bàn phím và `global-error` |

## Quyết định của điều phối viên (vòng 1)

Đã kiểm chứng: #1 đúng (chunk `0dynz766n1c40.js` 686 KB thô có trong landing); #5 đúng (`hasSpansEnabled` kiểm `!= null`). Giao implementer sửa **#1, #2, #3, #4, #5, #7, #8, #9, #10** theo đúng các quyết định sau; #6 là kiểm tay với tài khoản thật, làm sau khi bạn có khóa.

| # | Quyết định |
| --- | --- |
| 1 | `instrumentation-client.ts`: bỏ import tĩnh `posthog-js`; khi có `env.posthogKey` thì `import("posthog-js")` động, `init` + `initAnalytics` trong `.then`, `.catch` nuốt lỗi. **Không** dùng bản slim. `track.ts` thêm `subscribeAnalytics(listener: () => void): () => void` (gọi listener khi `initAnalytics` chạy; `__resetAnalyticsForTest` xóa listener); `TelemetryPanel` dùng `useSyncExternalStore(subscribeAnalytics, isAnalyticsEnabled, () => false)`. Test: listener được gọi sau `initAnalytics`, hủy đăng ký thì không. Sentry giữ import tĩnh. Ghi số đo vào implement-report: tổng byte gzip các chunk JS mà `.next/server/app/index.html` tham chiếu, trước (đo trên commit `99ede95`) và sau. |
| 2 | Theo đề xuất reviewer: trong `posthogBeforeSend`, sự kiện catalog → `sanitizeEventProps(name, props)`; `null` → bỏ sự kiện; ghép kết quả với khóa `$` (trừ `$set`, `$set_once`, `$unset`) + `app_env`, `app_release`. Thêm 2 ca test như đề xuất. |
| 3 | Với mọi sự kiện, các thuộc tính `$current_url`, `$referrer`, `$initial_current_url`, `$initial_referrer`, `$session_entry_url` nếu là chuỗi thì cắt phần từ `?` hoặc `#` đầu tiên trở đi (giữ nguyên `$direct` và chuỗi không có `?`/`#`). 1 ca test. |
| 4 | Fail-closed, không đổi nhãn `app_env`: `isDevToolsEnabled(appEnv: AppEnv, nodeEnv: string \| undefined = process.env.NODE_ENV)` = `appEnv === "preview" \|\| appEnv === "development" \|\| (appEnv === "local" && nodeEnv !== "production")`. Test 4 env × 2 nodeEnv. Ghi vào `docs/context/analytics.md`: bản `next build` local không có trang dev, dùng `npm run dev`. |
| 5 | Bỏ khóa `tracesSampleRate` khỏi options và kiểu trả về; test assert `"tracesSampleRate" in options === false`. |
| 7 | Script `analytics:dashboard` thêm `--disable-warning=MODULE_TYPELESS_PACKAGE_JSON`. |
| 8 | `fetch` thêm `signal: AbortSignal.timeout(30_000)`. |
| 9 | `global-error.tsx`: `min-h-full` → `min-h-dvh`. |
| 10 | Lỗi mạng (fetch ném) → `Không gọi được server`; vẫn giữ `Server trả <status>, không gây được lỗi` cho status khác 500. |
