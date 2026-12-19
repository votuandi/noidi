---
id: E04-US06
verdict: approved
round: 2
reviewer: story-reviewer
updated: 2026-12-18
---

# Review · E04-US06 · vòng 2

## Tóm tắt

Cả 7 phát hiện từ vòng 1 (2 `major`, 4 `minor`, 1 `nit`) đều đã được sửa đầy đủ và kiểm chứng sạch qua diff `9706ff1..a4ca0eb` cùng các lệnh xác minh (`lint`, `types`, `test`, `db` đều ĐẠT). Không phát sinh lỗi mới về bảo mật/RLS, đồng bộ fallback nhà cung cấp/model, concurrency benchmark hay a11y/UI. Story `E04-US06` đạt đủ toàn bộ tiêu chí chấp nhận và đủ điều kiện **approved**.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Cài đặt lưu trong DB, chỉ admin đọc/ghi (RLS hoặc kiểm tra server); có giá trị mặc định khi bảng trống | đạt | `db/migrations/20261218213000_ai_settings.sql:4-13,60-80` (RLS `is_admin()`, `id = 1`); `db/tests/14_ai_settings.test.sql:4-8` (dọn 4 bảng đầu transaction, `verify.mjs db` ĐẠT); `src/features/admin/ai-settings.ts:88-174` (`defaultAiSettings` và `getActiveSummaryLlmConfig` đồng bộ fallback theo `listAvailableAiProviders`); `src/features/admin/components/ai-settings-client.tsx:146-154,561-570`; unit test `src/features/admin/ai-settings.test.ts:81-93,216-229`. |
| Chỉ hiện nhà cung cấp có khóa ở môi trường đang chạy; không bao giờ hiện hay gửi giá trị khóa | đạt | `src/lib/llm/providers.ts:56-76` (`listAvailableAiProviders`, `fake` chỉ bật khi `NOIDI_LLM_FAKE === "1"`, không trả `apiKey`); kiểm tra lại phía server ở `src/app/api/admin/ai-settings/benchmark/route.ts:142-148` & `src/app/admin/settings/ai/actions.ts:42-48,122-128`; `executeBenchmarkRun` tại `benchmark/route.ts:84-101` không lưu raw error/header. Unit test `src/lib/llm/providers.test.ts:227-251`, `benchmark/route.test.ts:123-124,189-206`, `actions.test.ts:81-90`. |
| Bộ kiểm thử dùng 20 bài tóm tắt mẫu trong repo, chạy nền, lưu kết quả từng lần chạy kèm model | đạt | `src/features/tests/summary-benchmark.ts:48-182` (`loadDefaultBenchmark`, `concurrency` 4, giữ thứ tự `results`, `onCaseDone`); `db/migrations/20261218213000_ai_settings.sql:35` (partial unique index `summary_benchmark_running_uidx`); `POST /api/admin/ai-settings/benchmark` (`src/app/api/admin/ai-settings/benchmark/route.ts:48,188-209`) dùng `after()`, `greatest(completed_cases, $1)`, bắt `23505` trả `409 already_running`. Unit test `src/features/tests/summary-benchmark.test.ts:44-63`, `benchmark/route.test.ts:130-212`. |
| Đổi model chấm ghi lịch sử (ai, khi nào, từ model nào sang model nào) | đạt | `activateSummaryModelAction` (`src/app/admin/settings/ai/actions.ts:108-239`) xác minh `benchmarkRunId` trong DB (`completed`, `passed`, `max_diff <= 5`, `schema_errors === 0`, khớp `provider`/`model`), upsert `ai_setting` và ghi `ai_setting_event`. Unit test `src/app/admin/settings/ai/actions.test.ts:136-322` (đã bổ sung đủ ca non-admin, UUID lỗi, `null`, `failed`). |
| Thống kê không chứa nội dung người học viết | đạt | `db/migrations/20261218213000_ai_settings.sql:49-58` (`summary_grade_log` chỉ có `id, provider, model, status, latency_ms, attempts, created_at`); `src/app/api/summary-grade/route.ts:204-219` & `src/features/admin/ai-settings.ts:222-244,336-347,407-421`. Kiểm chứng bởi `db/tests/14_ai_settings.test.sql:30-36`, `src/app/api/summary-grade/route.test.ts:189-200` và `src/features/admin/ai-settings.test.ts:231-242,271-276`. |
| Kỳ vọng & hành trình: menu trái **Cài đặt AI**; mặc định **Sinh nội dung** áp dụng cho pipeline; người học nộp tóm tắt dùng model mới và lưu `summary_attempt.model` | đạt | `src/features/admin/nav.ts:9` & `src/features/admin/nav.test.ts:10-12`; `src/features/admin/data.ts:153-168,240,259` (`withContentAiDefaults` trong `getPipelineContext`/`getCaptionsTab`/`getTestsTab`); `src/app/api/summary-grade/route.ts:194-202,243-255` & `src/app/api/admin/summary-grade/route.ts:65-73`. Unit test `src/app/api/summary-grade/route.test.ts:202-225`, `src/app/api/admin/summary-grade/route.test.ts:138-143`. |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | Đạt (`node scripts/agents/verify.mjs lint types test` · vòng 2) |
| types | Đạt (`node scripts/agents/verify.mjs lint types test` · vòng 2) |
| test | Đạt (`node scripts/agents/verify.mjs lint types test` · vòng 2) |
| db | Đạt (`node scripts/agents/verify.mjs db` · vòng 2, `14_ai_settings.test.sql` xanh) |
| schema / seed / skills / pipeline / build | Đạt (đã xác minh ở vòng 1; vòng 2 chỉ bổ sung partial unique index, dọn bảng đầu transaction test và sửa logic/test TS đã qua `lint`/`types`/`test`/`db`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `db/tests/14_ai_settings.test.sql:11-21,70-71` | File test pgTAP chèn thẳng `id = 1` vào `public.ai_setting` và kiểm tra `count(*) = 1` trên `ai_setting_event` / `summary_grade_log`, gây lỗi duplicate key trên DB local đã có dữ liệu. | Dọn dữ liệu 4 bảng ở đầu transaction test (`begin; ... rollback;`) hoặc upsert & đếm theo ID. | implementer | đã sửa (`db/tests/14_ai_settings.test.sql:4-8`, `verify.mjs db` ĐẠT) |
| 2 | major | `src/features/admin/ai-settings.ts:88-158` · `src/features/admin/components/ai-settings-client.tsx:146-151,556-563` | Lệch fallback giữa `defaultAiSettings()` / `AiSettingsClient` và `getActiveSummaryLlmConfig()` khi bảng `ai_setting` trống hoặc provider mặc định trong env thiếu khóa API. | Đồng bộ kiểm tra `listAvailableAiProviders(env)` và model mặc định tương ứng ở `defaultAiSettings()`, `getActiveSummaryLlmConfig()`, `ContentAiSection` và `AiSettingsClient`. | implementer | đã sửa (`ai-settings.ts:89-174`, `ai-settings-client.tsx:146-154,561-570`, `ai-settings.test.ts:81-93,216-229`) |
| 3 | minor | `src/app/admin/settings/ai/actions.test.ts:136-260` | Thiếu unit test cho `activateSummaryModelAction`: non-admin (`requireAdmin` redirect), UUID không hợp lệ, benchmark `null`, benchmark `status = 'failed'`. | Bổ sung các ca test tương ứng. | implementer | đã sửa (`actions.test.ts:137-197`) |
| 4 | minor | `src/features/admin/components/ai-settings-client.tsx:37,369` | Dùng `min-w-[640px]` (px rời) và `focus:outline-none` trong `inputClass`. | Đổi thành `min-w-160` và bỏ `focus:outline-none`. | implementer | đã sửa (`ai-settings-client.tsx:37,373`) |
| 5 | minor | `db/migrations/20261218213000_ai_settings.sql:34` · `src/app/api/admin/ai-settings/benchmark/route.ts:46-51,166-179` | Thiếu partial unique index ngăn 2 request `POST` chạy song song và cập nhật `completed_cases = $1` có thể ghi đè lùi tiến độ khi `concurrency: 4`. | Thêm partial unique index `summary_benchmark_running_uidx`, bắt `23505` trả `409`, và dùng `greatest(completed_cases, $1)`. | implementer | đã sửa (`20261218213000_ai_settings.sql:35`, `benchmark/route.ts:48,189-209`) |
| 6 | minor | `src/features/admin/components/ai-settings-client.tsx:583-602,657-665` | Polling tiếp tục vô hạn khi `GET` trả `401`/`403`/`404`; khi `POST` trả `409` cho `runId` chưa có trong `runs` thì polling không tự gắn vào lượt đang chạy đó. | Dừng polling + báo lỗi khi `401`/`403`/`404`; khi `409` kèm `runId`, nạp qua `GET` và gắn `runningRunId`. | implementer | đã sửa (`ai-settings-client.tsx:573-575,601-623,686-727`) |
| 7 | nit | `src/features/admin/components/ai-settings-client.tsx:246,530,759,791` · `src/app/api/admin/ai-settings/benchmark/route.ts:247,250` | Thiếu `motion-reduce:active:scale-100` cạnh `active:scale-[0.98]` và thiếu `aria-pressed={isSelected}` trên nút Xem chi tiết / Đang xem. | Bổ sung `motion-reduce:active:scale-100` và `aria-pressed={isSelected}`. | implementer | đã sửa (`ai-settings-client.tsx:250,536,817,849`) |

Mốc diff của vòng này: `9706ff107693cf02ab6e5619d911464e3a20adb6..a4ca0eb4c97cff77d5c9511599325264a42b12ed`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Menu trái & `/admin/settings/ai` (mặc định, đang chạy benchmark, đạt ngưỡng, lịch sử) | Đạt (theo ảnh chụp vòng 1 & diff vòng 2) | Đạt (theo ảnh chụp vòng 1 & diff vòng 2) | Đạt (theo ảnh chụp vòng 1 & diff vòng 2) | Đã dọn `min-w-[640px]` → `min-w-160`, bỏ `focus:outline-none`, thêm `motion-reduce:active:scale-100` và `aria-pressed={isSelected}`; không còn phát hiện UI/a11y. |
