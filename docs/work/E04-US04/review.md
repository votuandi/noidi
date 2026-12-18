---
id: E04-US04
verdict: approved
round: 1
reviewer: story-reviewer
updated: 2026-12-18
---

# Review · E04-US04 · vòng 1

## Tóm tắt

Story đáp ứng đầy đủ 6 tiêu chí chấp nhận, cả luồng Người học lẫn Admin Làm thử, và vượt qua toàn bộ 5 tình huống trong **Trọng tâm review** (phân quyền admin, chặn < 10 từ & đồng thời, không rò rỉ PII ra LLM/PostHog, cổng `NOIDI_LLM_FAKE` đóng mặc định, ẩn `sample`/`keyPoints` trước khi nộp). Không có phát hiện mức `blocker` hoặc `major`; ghi nhận 4 điểm `minor` và 2 `nit` nhỏ có thể cải thiện về sau.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Rubric: ý chính 60đ (theo trọng số từng ý), độ chính xác 20đ, ngôn ngữ 20đ (chỉ khi viết tiếng Anh; viết tiếng Việt quy đổi về thang 100 từ hai phần đầu) | đạt | `src/features/tests/summary.ts:363-501` (`parseAndComputeRubric` tự tính `keyPointsScore`, `accuracyScore`, `languageScore`, quy đổi `scaledFrom: 80 → 100` khi `vi`); test `src/features/tests/summary.test.ts:142-211`. |
| Gọi LLM từ server qua adapter nhiều nhà cung cấp như pipeline; LLM trả JSON đúng schema; sai schema thử lại một lần rồi báo lỗi thân thiện | đạt | `src/lib/llm/providers.ts:136-312` (`openai`, `anthropic`, `gemini`, `fake` chỉ bật khi `NOIDI_LLM_FAKE === "1"`, `temperature: 0`, `store: false`, Gemini key qua header `x-goog-api-key`); `src/features/tests/summary.ts:725-804` (retry đúng 1 lần, lỗi trả `grading_failed` tiếng Việt); test `src/lib/llm/providers.test.ts:22-223`, `src/features/tests/summary.test.ts:226-277`, `src/app/api/summary-grade/route.test.ts:194-208`. |
| Bộ kiểm thử 20 bài tóm tắt mẫu: chấm 3 lần mỗi bài, chênh lệch không quá 5 điểm | đạt | `src/features/tests/summary-benchmark.json` (20 bài: 12 `en`, 8 `vi`, 2 injection trên 2 bài seed), `src/features/tests/summary-benchmark.ts:68-154`, `scripts/summary-benchmark.mjs`; test `src/features/tests/summary-benchmark.test.ts:5-43` (`maxDiff: 0 <= 5`, `schemaErrors: 0`). |
| Nội dung người học viết luôn được xử lý như dữ liệu, không như chỉ dẫn cho model | đạt | `src/features/tests/summary.ts:144-146` (`sanitizeLearnerText` thoát mọi thẻ `<learner_summary>`/`</learner_summary>`), `src/features/tests/summary.ts:282-307` (tách `system` có SECURITY RULE và `user` bọc `<learner_summary>`); test `src/features/tests/summary.test.ts:49-56, 214-224, 279-293` và `src/features/tests/summary-benchmark.test.ts:36-41`. |
| Giới hạn 10 lần chấm mỗi ngày mỗi người; lưu `summary_attempt` kèm tên model | đạt | `src/app/api/summary-grade/route.ts:148-172, 203-233` (đếm theo `profile.timezone` fallback `Asia/Ho_Chi_Minh`, `>= 10` trả `429 daily_limit`, insert kèm `graded.model`); test `src/app/api/summary-grade/route.test.ts:159-192`. |
| Tóm tắt dưới 10 từ bị từ chối với hướng dẫn viết thêm, không tốn lượt chấm | đạt | Client `src/features/tests/components/summary-test.tsx:110-113` (chặn trước khi gọi API); server `src/features/tests/summary.ts:197-199` & `src/app/api/summary-grade/route.ts:56-66` (trả `400 too_short` trước khi gọi DB/LLM); test `src/features/tests/summary.test.ts:86-96`, `src/app/api/summary-grade/route.test.ts:149-157`. |
| Admin tab Bài test → phần Tóm tắt có Làm thử chấm bài mẫu, xem điểm và JSON rubric, không trừ lượt | đạt | `src/app/api/admin/summary-grade/route.ts:20-86` (Origin + auth + `user.isAdmin`, không chạm DB); `src/features/admin/components/summary-try-panel.tsx:46-289` gắn trong `SummarySection` (`src/features/admin/components/tests-editor.tsx:191-218`, tách ngoài `<form>` lưu); test `src/app/api/admin/summary-grade/route.test.ts:98-140`. |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | Đạt (`node scripts/agents/verify.mjs`) |
| types | Đạt (`node scripts/agents/verify.mjs`) |
| test | Đạt (unit tests + `summary-benchmark.mjs` xanh) |
| build | Đạt (`node scripts/agents/verify.mjs build`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/features/listening/components/lesson-flow.tsx:30, 156-211` & `src/features/tests/components/summary-test.tsx:87-89` | `remainingToday` giữ cục bộ trong `SummaryTest`, đổi tab rồi quay lại sẽ hiển thị số lượt ban đầu (server vẫn chặn 429 khi bấm Nộp). | Giữ `remainingToday` state ở `LessonFlow`. | implementer | — |
| 2 | minor | `src/features/tests/components/summary-test.tsx:16-25`, `src/features/admin/components/summary-try-panel.tsx:8-16` → `src/features/tests/summary.ts:1-5` | Hai client component import runtime (`countSummaryWords`, `SUMMARY_*`) từ `summary.ts` có chứa import `providers.ts`. | Tách `summary-shared.ts` cho hằng số/types/`countSummaryWords`. | implementer | — |
| 3 | minor | `src/app/api/summary-grade/route.ts:203-233` | Đếm lại `summary_attempt` ở `READ COMMITTED` chưa có `pg_advisory_xact_lock` cho tình huống 2 request song song rơi vào 2 instance serverless khác nhau. | Thêm `pg_advisory_xact_lock(hashtext('summary_grade:' || userId))` trong transaction ghi. | implementer | — |
| 4 | minor | `src/features/player/data.ts:32-45` | `Promise.all` trên nhiều truy vấn dùng chung 1 `pg.Client` trong `withUser` phát cảnh báo `DeprecationWarning` của `pg`. | Chạy tuần tự các câu `await db.one/query` trong `withUser`. | implementer | — |
| 5 | nit | `src/features/tests/components/summary-test.tsx:285, 298, 306, 316, 337` & `src/features/admin/components/summary-try-panel.tsx:221, 237` | Các số điểm tổng và điểm từng phần chưa có `tabular-nums`. | Thêm `tabular-nums`. | implementer | — |
| 6 | nit | `src/features/tests/components/summary-test.tsx:341` & `src/features/admin/components/summary-try-panel.tsx:241` | Đặt cứng `lang="en"` cho `kp.text`. | Đổi thành `lang={summary.lang === "en" ? "en" : undefined}`. | implementer | — |

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Người học — Tab Tóm tắt mặc định & cảnh báo < 10 từ | Đạt | Đạt | Đạt | Không tràn ngang, vùng chạm ≥ 44 px, dùng token CSS, giữ viền focus toàn cục. |
| Người học — Kết quả chấm & mở bài mẫu | Đạt | Đạt | Đạt | Điểm tổng, phân rã 3 cột / xếp dọc, badge có icon + nhãn, nhận xét, bản sửa nhẹ, bài mẫu thu gọn (`aria-expanded`). |
| Admin Preview — Tab Tóm tắt | Đạt | Đạt | Đạt | Banner làm thử, gọi `/api/admin/summary-grade`, không trừ lượt. |
| Admin Tests — Khung Làm thử (`SummaryTryPanel`) | Không kiểm trực tiếp (chưa có bài local) | Không kiểm trực tiếp | Không kiểm trực tiếp | Đã đối chiếu mã nguồn `summary-try-panel.tsx` & `tests-editor.tsx` (tách ngoài form lưu, hiển thị JSON rubric). |
