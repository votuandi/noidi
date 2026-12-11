---
id: E04-US01
verdict: approved
round: 1
reviewer: story-reviewer
updated: 2026-12-11
---

# Review · E04-US01 · vòng 1

## Tóm tắt

Đạt — toàn bộ 4 tiêu chí chấp nhận, 5 mục Trọng tâm review, bảo mật chấm điểm phía server và toàn bộ lệnh xác minh (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`) đều đạt. Không có phát hiện mức `blocker` hay `major`; chỉ có 2 lỗi nhỏ (`minor`) về focus heading khi chuyển bước và thông báo khi thiếu mốc thời gian đoạn bằng chứng, cùng 1 góp ý tối ưu nhỏ (`nit`).

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Thứ tự phương án được xáo trộn mỗi lần làm | đạt | `src/features/tests/mcq.ts:133-153` (`shuffleIndices`, `createShuffleMap`), `src/features/tests/components/mcq-test.tsx:45-52,96-103`, unit test `src/features/tests/mcq.test.ts:85-100` |
| Không được nghe lại audio trong lúc làm (tùy chọn bật "chế độ luyện" thì được) | đạt | `src/features/tests/components/mcq-test.tsx:37,136-161` (mặc định `practiceMode = false`, tắt khi nộp), `src/features/tests/components/practice-audio-bar.tsx:15-145` (không phụ đề, tự dừng khi `!active`/unmount), kiểm tra UI `docs/work/E04-US01/implement-report.md:45-46` |
| Sau khi nộp, mỗi câu có giải thích ngắn bằng tiếng Việt và nút phát đoạn bằng chứng | đạt | `packages/lesson-schema/lesson.schema.json:363-366`, `pipeline/src/noidi_pipeline/lesson/{tests_workflow.py,package.py}`, pytest `pipeline/tests/test_lesson_tests_workflow.py:137-168`, `src/features/tests/mcq.ts:171-196` (ưu tiên `explanation`, fallback `segment.vi`), `src/features/tests/mcq.test.ts:103-148`, `src/features/tests/components/mcq-test.tsx:315-371` (`useClipPlayer`) |
| Lưu `test_attempt` với từng đáp án và điểm (chỉ với người học, không với chế độ làm thử của admin) | đạt | `src/app/api/test-attempt/route.ts:17-109` (Origin/session/4096 B/chấm ở server theo phiên bản ghim/ghi `public.test_attempt` qua `withUser`), `src/app/api/test-attempt/route.test.ts:102-201`, `src/features/listening/components/lesson-flow.tsx:55-75` (`mode === "preview"` chấm cục bộ không `fetch`/không `track`), `src/features/admin/components/tests-editor.tsx:58-64` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | ĐẠT |
| schema | ĐẠT |
| seed | ĐẠT |
| skills | ĐẠT |
| pipeline | ĐẠT |
| build | ĐẠT (lần chạy đầu dừng do thông báo security nudge của Next.js 16.4, chạy lại đạt) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/features/tests/components/mcq-test.tsx:120` | Thẻ `<h2>` tiêu đề phần Trắc nghiệm thiếu `tabIndex={-1}`, nên khi người học chuyển sang bước Bài test, lời gọi `region.current?.querySelector<HTMLElement>("h2")?.focus()` trong `src/features/listening/components/lesson-flow.tsx:29` không chuyển được focus (khác với `SoonStep` và `VocabStep`). | Thêm `tabIndex={-1}` vào `<h2 tabIndex={-1} className="font-display text-2xl font-bold text-ink focus:outline-none">`. | điều phối viên | đã sửa |
| 2 | minor | `src/features/tests/components/mcq-test.tsx:340-361` | Khi có `audioUrl` nhưng `itemResult.endMs <= itemResult.startMs` (ví dụ admin sửa `segmentId` chưa khớp transcript trong chế độ Làm thử), `canPlayEvidence` là `false` nhưng nhánh fallback chỉ kiểm `!audioUrl`, dẫn đến ẩn nút phát mà không hiện thông báo. | Hiển thị `<p className="text-xs text-ink-soft">{testsCopy.noAudioNotice}</p>` cho mọi trường hợp `!canPlayEvidence` (hoặc bổ sung chuỗi thông báo riêng khi thiếu mốc thời gian đoạn bằng chứng). | điều phối viên | đã sửa |
| 3 | nit | `src/features/admin/components/tests-editor.tsx:43-56` | `fullQuestions` được tính lại mỗi lần render của `McqSection` kể cả khi `trying === false`. | Chỉ tính `fullQuestions` khi `trying` bật (hoặc bọc `useMemo`). | điều phối viên | hoãn (3–5 câu, chi phí không đáng kể) |

Mốc diff của vòng này: `57d122b..e1a3051`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/lesson/standup-delay-b1/learn` — Bài test (mặc định & Chế độ luyện) | đạt | đạt | đạt | Đã kiểm trong `implement-report.md`; ẩn audio mặc định, thanh 4 phần cuộn ngang, vùng chạm ≥ 44 px, không tràn ngang |
| `/lesson/standup-delay-b1/learn` — Sau khi nộp bài | đạt | đạt | đạt | Đã sửa layout nhãn `Đáp án đúng` / `Bạn chọn` xuống dòng riêng ở 375 px (`mcq-test.tsx:292-309`); ghi đúng `test_attempt` |
| `/admin/lessons/standup-delay-b1/preview` — Bài test | đạt | đạt | đạt | Hiện nhãn làm thử, 0 request `/api/test-attempt`, 0 request `/api/events` |
| `/admin/lessons/[slug]/tests` — Tab Bài test (Làm thử) | không kiểm được trực tiếp | — | — | Chưa có bài local có sẵn `tests.json` trong repo; đã đối chiếu code `tests-editor.tsx:41-80` khớp spec |
