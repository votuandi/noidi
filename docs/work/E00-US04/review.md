---
id: E00-US04
verdict: approved
round: 3
reviewer: claude
updated: 2026-11-05
---

# Review · E00-US04 · vòng 3

## Tóm tắt

Bản sửa vòng 1 đúng hướng. Tám phát hiện đã sửa và có test, #6 được hoãn. Nhưng khi đọc lại pipeline `capture` của posthog-js 1.438.13, reviewer thấy một **blocker** có từ vòng 1 mà vòng 1 bỏ sót (#11). Với 7 sự kiện catalog, `before_send` vứt `token` và `distinct_id`, hai thuộc tính không bắt đầu bằng `$` mà SDK tự thêm vào `properties`. Khi có khóa thật, PostHog sẽ từ chối các sự kiện học tập, và có thể từ chối cả batch chứa chúng. Vì vậy AC1 không đạt khi chạy thật. Các test hiện tại lại khóa đúng hành vi sai này. Bản sửa chỉ khoảng 2 dòng cộng test. Ngoài ra còn 3 minor mới và 1 nit.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Ghi 7 sự kiện | **chưa đạt khi chạy thật** (#11); ở mức unit vẫn đạt | `track.ts:26-31`; `posthog-config.ts:28-33` bỏ `token`/`distinct_id`; posthog-js `lib/src/posthog-core.js:1811` (`properties['token'] = this.config.token`), `:1922` (gộp `persistence.properties()`, trong đó có `distinct_id` đã `register`), `lib/src/request.js:545` (`api_key` = `batch[0].properties.token`) |
| 2. Dashboard | đạt ở mức code/unit; chưa kiểm thật (#6 hoãn) | như vòng 1; `posthog-dashboard.mjs:20` có timeout |
| 3. Sentry kèm phiên bản | đạt ở mức code/unit; chưa kiểm thật (#6 hoãn) | như vòng 1; `sentry-options.ts` không còn `tracesSampleRate` |
| 4. Không gửi audio, tóm tắt, đáp án | đạt; lớp thứ hai đã kiểm cả giá trị | `posthog-config.ts:27-33`; test "validates values of catalog events sent directly…", "strips query and hash…". Còn khe hở nhỏ ở #13 |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (reviewer chạy lại) |
| types | đạt (reviewer chạy lại) |
| test | đạt (reviewer chạy lại) |
| build | đạt (điều phối viên chạy ngoài sandbox; `.next/server/app/dev/telemetry.meta` → 404 với build local) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/instrumentation-client.ts` | `posthog-js` được import tĩnh nên landing tải 223 KB gzip. | Import động khi có khóa, thêm `subscribeAnalytics`, panel dùng `useSyncExternalStore`. | implementer | **đã sửa**. `instrumentation-client.ts:15-23`: `import("posthog-js")` chỉ chạy khi có khóa, `init` và `buildPostHogConfig` nằm trong `.then`, `.catch` nuốt lỗi. `track.ts:10-20,59`; `telemetry-panel.tsx:28`; 2 test mới trong `track.test.ts`. Số đo: 413.652 → 309.642 byte gzip. Plan §9 ghi "vượt thì tải PostHog lười", việc này đã làm. Sentry vẫn import tĩnh theo quyết định #1, và mức tăng so với bản chưa có telemetry chưa được đo. Reviewer chấp nhận. |
| 2 | minor | `posthog-config.ts` | `before_send` chỉ lọc khóa, không lọc giá trị, và còn giữ `$set`. | `sanitizeEventProps`, bỏ `$set*`. | điều phối viên | **đã sửa** (`:27-33`, test "validates values…"). Còn khe hở ở top-level `cr.$set` / `cr.$set_once`, xem #13. |
| 3 | minor | `posthog-config.ts` | URL giữ query và hash. | Cắt `?`/`#` ở 5 thuộc tính URL. | điều phối viên | **đã sửa** (`:9-20,24`, test "strips query and hash…", `$direct` giữ nguyên). Còn thiếu `$session_entry_referrer`, xem #13. |
| 4 | minor | `env.ts` | Cổng chặn trang dev fail-open. | Fail-closed theo `NODE_ENV`. | điều phối viên | **đã sửa** (`env.ts:23-25`, test 8 tổ hợp, `analytics.md:33`). `process.env.NODE_ENV` được Next thay bằng hằng lúc build cho cả bundle server lẫn client. Hàm chỉ được gọi ở server (`page.tsx:13`, `route.ts:4`), còn vitest chạy với `NODE_ENV=test` nên vẫn mở. Đúng ý đồ. |
| 5 | minor | `sentry-options.ts` | `tracesSampleRate: 0` vẫn bật span. | Bỏ khóa này. | điều phối viên | **đã sửa** (test `"tracesSampleRate" in … === false`). |
| 6 | minor | cooking §8 | Chưa kiểm với tài khoản thật. | Kiểm trước khi merge. | điều phối viên | **hoãn** (chờ khóa thật). Lần kiểm này sẽ làm lộ #11 nếu #11 chưa được sửa. |
| 7 | nit | `package.json` | Cảnh báo `MODULE_TYPELESS_PACKAGE_JSON`. | `--disable-warning`. | điều phối viên | **đã sửa** |
| 8 | nit | `posthog-dashboard.mjs` | `fetch` không có timeout. | `AbortSignal.timeout(30_000)`. | điều phối viên | **đã sửa** (`:20`) |
| 9 | nit | `global-error.tsx` | `min-h-full` không có tác dụng. | `min-h-dvh`. | điều phối viên | **đã sửa** (`:14`) |
| 10 | nit | `telemetry-panel.tsx` | Thông báo lỗi mạng dễ hiểu nhầm. | "Không gọi được server". | điều phối viên | **đã sửa** (`:49`) |
| 11 | **blocker** | `src/lib/analytics/posthog-config.ts:30-32`; test `posthog-config.test.ts:30,39` | Với sự kiện catalog, `system` chỉ giữ khóa bắt đầu bằng `$` cùng `app_env`/`app_release`. Hai thuộc tính SDK tự thêm vào `properties` vì thế bị vứt: `token` (`posthog-core.js:1811`) và `distinct_id` (super-property được `register`, `posthog-core.js:1922`; `persistence-key-policy` không loại nó). posthog-js lấy `api_key` của batch từ `batch[0].properties.token` (`request.js:545`). Nếu sự kiện đầu batch là sự kiện catalog thì cả batch không có khóa, kể cả `$pageview` đi cùng. Còn lại thì sự kiện catalog thiếu `distinct_id`. Cả hai trường hợp đều bị endpoint capture từ chối. Lỗi đã có từ vòng 1 (bộ lọc khóa cũ cũng như vậy) và vòng 1 bỏ sót. Test "strips custom free text…" và "validates values…" dùng `toEqual` chính xác nên đang khóa hành vi sai. | Trong filter `system`, thêm `key === "token" \|\| key === "distinct_id"`. Hai giá trị này do SDK đặt, không phải dữ liệu người học. Sửa 2 test: thêm `token: "phc_test", distinct_id: "anon-1"` vào input và kỳ vọng. Thêm 1 assert: sự kiện catalog giữ nguyên `token` và `distinct_id`. Khi làm #6, xác nhận trong PostHog Activity rằng 7 sự kiện đều có mặt. | điều phối viên | mới |
| 12 | minor | `src/lib/analytics/track.ts:26-27`, `src/instrumentation-client.ts:15-23` | Từ khi PostHog tải lười, mọi `track()` gọi trước khi `import()` xong đều bị bỏ im lặng. Hiện chưa có luồng nào bị ảnh hưởng. Story gắn `lesson_started` sẽ bị: sự kiện đó gọi lúc trang bài học mount, nên khi người dùng vào thẳng bài học thì dễ rơi trước lúc PostHog sẵn sàng, và mất bước đầu của phễu (AC2). `$pageview` không bị ảnh hưởng, vì SDK tự bắn sau `init`. | Thêm hàng đợi ngắn trong `track.ts`: `expectAnalytics()` được gọi đồng bộ trong `instrumentation-client.ts` khi có khóa. Khi đã "expect" mà chưa có client thì đẩy `{ name, props đã sanitize }` vào mảng (tối đa 20 phần tử), rồi `initAnalytics` xả hàng đợi. Không có khóa thì vẫn no-op, không tích lũy. Thêm 1 test. Hoặc tối thiểu ghi vào `docs/context/analytics.md` mục "Gắn vào luồng học" rằng sự kiện trước khi tải xong sẽ mất. | điều phối viên | mới |
| 13 | minor | `src/lib/analytics/posthog-config.ts:9-10,24-33` | Còn hai khe hở của #2 và #3. (a) `URL_PROPERTIES` thiếu `$session_entry_referrer`: SDK sinh khóa này bằng tiền tố `$session_entry_` + `$referrer` (`session-props.js` `getSessionProps`), và nó giữ nguyên query của trang trước. (b) `before_send` chỉ sửa `cr.properties`. Top-level `cr.$set` (từ `posthog.capture(name, props, { $set })`) và `cr.$set_once` thì đi qua nguyên vẹn. Khi đã `identify`, `$set_once` mang các thuộc tính person ban đầu (`$initial_current_url`… lấy từ `$initial_person_info.u`, URL đầy đủ). Hiện chưa có `identifyUser` nào được gọi. | (a) Cắt theo mẫu khóa thay vì danh sách: mọi khóa chuỗi khớp `/(_url\|referrer)$/`. (b) Với sự kiện catalog thì `delete` top-level `$set`, `$set_once`, `$unset`. Với mọi sự kiện, chạy `stripUrlProperties` trên `cr.$set` và `cr.$set_once` nếu có. Thêm 1 ca test. Có thể dời sang story đăng nhập, nhưng nếu dời thì phải ghi vào `analytics.md`. | điều phối viên | mới |
| 14 | nit | `src/lib/analytics/posthog-config.test.ts:15-19` | Test "allows only catalog and required system events" bị nới lỏng. Trước đây nó cho cả 7 sự kiện catalog đi qua, nay chỉ còn `EVENT_NAMES[0]` với props tối thiểu. Lý do là sự kiện catalog với props rỗng giờ bị chặn, và việc chặn đó đúng. Nhưng 6 sự kiện còn lại không còn test nào chứng minh `before_send` cho qua dữ liệu hợp lệ. | Lặp `for (const name of EVENT_NAMES) { const { props } = sampleEvent(name); expect(posthogBeforeSend(capture(name, { ...props, token: "t", distinct_id: "d" }))?.properties).toMatchObject(props); }` (import `sampleEvent` từ `@/app/dev/telemetry/samples`). Gộp chung với lần sửa #11. | điều phối viên | mới |

Đã kiểm và **không** thành phát hiện:

- `$pageview`, `$pageleave`, `$identify`, `$set`, `$create_alias` đi qua với toàn bộ thuộc tính, chỉ bị cắt query/hash ở các khóa URL. `$pathname`, `$host`, `$session_id`, `$window_id`, `token`, `distinct_id` vẫn còn (`posthog-config.ts:25`).
- `sanitizeEventProps` nhận cả `properties` (đã có khóa `$…`) và chỉ trả khóa thuộc schema. `score` được làm tròn và `clean` ghi đè `system`, nên giá trị đã chuẩn hóa thắng.
- `useSyncExternalStore(subscribeAnalytics, isAnalyticsEnabled, () => false)`: `subscribeAnalytics` là hàm cấp module nên ổn định giữa các lần render, snapshot là boolean. Lúc hydrate dùng server snapshot `false`, rồi render lại khi listener chạy. Không có lệch hydration.
- `import()` động trong `instrumentation-client.ts`: lỗi `init` hoặc `buildPostHogConfig` ném ra trong `.then` đều được `.catch` bắt.

Mốc diff của vòng này: `99ede95..c0e569f`.

## Kiểm tra UI

Vòng này không chạy lại Playwright. Thay đổi UI chỉ gồm một chuỗi thông báo (`telemetry-panel.tsx:49`) và lớp `min-h-dvh` (`global-error.tsx:14`).

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/dev/telemetry` (không có khóa) | đạt | đạt | đạt | kết quả vòng 1, chưa đổi bố cục |

## Điều phối viên sửa sau vòng 2

Đã kiểm chứng #11 trong mã nguồn posthog-js (`posthog-core.js:1811` đặt `properties.token`, `:1819` đặt `properties.distinct_id`; `request.js:545` lấy `api_key` từ `batch[0].properties.token`) — đúng là blocker.

| # | Đã sửa |
| --- | --- |
| 11 | `posthog-config.ts`: `SDK_PROPERTIES` giữ `token`, `distinct_id`, `app_env`, `app_release`. Test lặp cả 7 sự kiện catalog (qua `sampleEvent`) assert `token`, `distinct_id` còn nguyên; 2 test `toEqual` cũ cập nhật. |
| 12 | `track.ts`: `expectAnalytics()` (gọi trong `instrumentation-client.ts` trước `import("posthog-js")`) bật hàng đợi tối đa `PENDING_LIMIT = 20`; `initAnalytics` gửi theo thứ tự rồi xóa. Không có khóa → không xếp hàng. 2 test mới. Ghi vào `docs/context/analytics.md`. |
| 13 | Cắt query/hash theo mẫu `/^\$.*(_url\|referrer)$/` (gồm `$session_entry_referrer`), giữ `$direct`; áp cả cho `properties.$set`/`$set_once` và top-level `cr.$set`/`cr.$set_once`; sự kiện catalog bỏ top-level `$set`/`$set_once`. Test với `$identify` + `$set_once`. |
| 14 | Gộp vào #11: test hệ thống lặp đủ 7 sự kiện catalog. |

Xác minh: lint, types, test (71 ca), build đạt; gzip landing 302,7 KB. Đã hết 2 vòng review theo playbook — vòng kiểm lại bản sửa này chờ người dùng quyết.

## Vòng 3

Mốc diff: `c0e569f..HEAD`. `node scripts/agents/verify.mjs lint types test`: lint, types, test đều ĐẠT.

| # | Mức | Trạng thái | Bằng chứng |
| --- | --- | --- | --- |
| 11 | blocker | Đã sửa | `posthog-config.ts` `SDK_PROPERTIES` giữ `token`, `distinct_id`, `app_env`, `app_release`; test lặp 7 sự kiện catalog qua `sampleEvent`. |
| 12 | minor | Đã sửa | `track.ts` `expectAnalytics()` + `PENDING_LIMIT = 20`, xả một lần trong `initAnalytics` rồi `pending = null` nên không gửi trùng; `instrumentation-client.ts` gọi trước `import()`. Nếu import thất bại, chỉ giữ ≤ 20 phần tử trong bộ nhớ (chấp nhận). 2 test. |
| 13 | minor | Đã sửa | Regex `/^\$.*(_url\|referrer)$/` chỉ khớp khóa `$...` kết thúc bằng `_url` hoặc `referrer`, bỏ qua `$direct`; áp dụng cả trong `$set`/`$set_once` lồng và top-level. Không cắt nhầm `$title`, `$referring_domain`, `$pathname`. |
| 14 | nit | Đã sửa | Gộp vào #11. |

Hồi quy: không có. `$pageview` không thuộc `EVENT_SCHEMA` nên đi đường `{ ...base, properties }`, giữ nguyên `token`, `distinct_id`, `title`. Sự kiện catalog bỏ `$set`/`$set_once` top-level theo ý định.

Phát hiện mới: không có blocker, major, minor. Nit: thuộc tính tùy ý kết thúc bằng `_url` có tiền tố `$` bị cắt query, hợp lý cho đo lường riêng tư.

Verdict: approved.
