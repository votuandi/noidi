---
id: E01-US06
verdict: approved
round: 1
reviewer: antigravity
updated: 2026-12-26
---

# Review · E01-US06 · vòng 1

## Tóm tắt

Story đạt toàn bộ 5 tiêu chí chấp nhận, giữ đúng kiến trúc pipeline cục bộ + Next.js Route Handler, và vượt qua toàn bộ kiểm tra bảo mật (phân quyền admin, Origin, fail-closed cho `NOIDI_ADMIN_PIPELINE` và `NOIDI_ASR_FAKE`, kiểm magic bytes + chuẩn hóa tên file chống path traversal, gitignore thư mục `consent/`). Bộ kiểm tra tự động (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`) và kiểm tra UI trên 3 kích thước 375/768/1280 px đều xanh. Không có phát hiện mức `blocker` hoặc `major`; 4 góp ý mức `minor` và 1 `nit` đã được điều phối viên kiểm chứng và xử lý gọn ngay trong nhánh.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Có script thì căn theo script; không có thì dùng transcript tự động để sửa | đạt | `pipeline/src/noidi_pipeline/lesson/asr.py:86-232`, `import_workflow.py:42-98`, `audio.py:114-171`, `src/app/api/admin/lessons/import/route.ts:89-151`, `pipeline/tests/test_import.py::test_import_with_script`, `test_import_free_speech`, `test_transcript_edit_recorded_add_remove_words_and_speaker`, `src/features/player/transcript-edit.test.ts` |
| Báo cáo các từ có độ tin cậy thấp để kiểm tra lại | đạt | `pipeline/src/noidi_pipeline/lesson/import_workflow.py:16,65-70,93-94`, `cli.py:459-467`, `src/features/admin/components/recorded-transcript-editor.tsx:66-76,217-291`, `pipeline/tests/test_import.py::test_import_with_script`, `test_import_free_speech`, ảnh kiểm tra UI tab Audio (`implement-report.md`) |
| Bắt buộc đính kèm file đồng ý của người nói trước khi xuất bản | đạt | `.gitignore:63`, `pipeline/src/noidi_pipeline/lesson/consent.py:47-118`, `package.py:49-53`, `src/app/api/admin/lessons/import/route.ts:71-87`, `src/app/api/admin/lessons/[slug]/consent/route.ts:55-80`, `src/app/admin/lessons/[slug]/publish/page.tsx:33-44,53`, `pipeline/tests/test_import.py::test_full_chain_and_consent_gate`, `src/app/api/admin/lessons/import/route.test.ts` |
| Gói bài sinh ra giống hệt định dạng bài TTS; `source` ghi rõ là bản thu thật | đạt | `pipeline/src/noidi_pipeline/lesson/package.py:90-101`, `src/features/library/data.ts:13,18`, `src/features/library/components/lesson-card.tsx:16-21`, `pipeline/tests/test_import.py::test_full_chain_and_consent_gate` (`validate_lesson == []`, `source == "original-recorded"`, `license == "consent"`), `src/features/library/components/lesson-card.test.tsx` |
| CLI `lesson import audio.wav [--script script.json]` vẫn chạy được | đạt | `pipeline/src/noidi_pipeline/lesson/cli.py:372-472`, `pipeline/tests/test_import.py::test_import_with_script`, `test_import_free_speech` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | ĐẠT (Vitest + pytest `pipeline`) |
| build | ĐẠT (`schema`, `seed`, `skills`, `build` đều ĐẠT; không thêm dependency npm mới) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/app/api/admin/lessons/import/route.test.ts:144-169` | Chưa có ca test cho file consent vượt quá 10 MB như nêu ở mục Trọng tâm review. | Bổ sung ca test gửi file consent > 10 MB kỳ vọng trả 400 và không tạo thư mục bài. | điều phối viên | đã sửa |
| 2 | minor | `src/features/admin/components/recorded-transcript-editor.tsx:64,110-124` & `src/app/admin/lessons/[slug]/audio/page.tsx:52` | `stopTimerRef` chưa cleanup khi unmount; thiếu `key={audio.createdAt}` khi import lại bài. | Thêm `useEffect` cleanup + truyền `key={audio.createdAt}`. | điều phối viên | đã sửa |
| 3 | minor | `src/app/api/admin/lessons/import/route.ts:169-198` | Ghi đè `source.wav` và `consent/` trước khi phát hiện lock 409. | Kiểm tra `readRunState` trước khi ghi file. | điều phối viên | đã sửa |
| 4 | minor | `pipeline/src/noidi_pipeline/lesson/asr.py:203-214` | `float(rw.get("start", ...))` có thể ném `TypeError` nếu WhisperX trả `"start": None`. | Kiểm tra `is not None` trước khi `float(...)`. | điều phối viên | đã sửa |
| 5 | nit | `src/features/admin/components/recorded-transcript-editor.tsx:142` | `Math.min(prev.wordIndex, 0)` luôn trả `0`. | Đơn giản hóa thành `setSelected({ segIndex, wordIndex: 0 })`. | điều phối viên | đã sửa |

Mốc diff của vòng này: `origin/main..a2f0767`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/lessons/new` (tab **Từ bản thu thật**) | ĐẠT | ĐẠT | ĐẠT | Khớp UI spec (2 tab `role="tablist"`, radio nói tự do / kịch bản duyệt, upload WAV + consent + tên người nói + bộ căn thời gian); không tràn ngang, chạm ≥ 44 px. |
| `/admin/lessons/[slug]/audio` (bài thu thật) | ĐẠT | ĐẠT | ĐẠT | Thẻ cảnh báo từ độ tin cậy thấp `< 70%` + nút nhảy từ kế tiếp, tô vàng kèm icon `TriangleAlert` + `aria-label` ghi `%`, sửa câu/thêm bớt từ/±10 ms/đổi người nói + thẻ file đồng ý. |
| `/admin/lessons/[slug]/publish` | ĐẠT | ĐẠT | ĐẠT | Hiện dòng kiểm tra `"Có file đồng ý của người nói"` cho bài `original-recorded` và khóa nút Đưa lên khi thiếu/chưa đạt. |
| `/library` (`LessonCard`) | ĐẠT | ĐẠT | ĐẠT | Bài TTS không hiện nhãn; bài `original-recorded` hiện huy hiệu `"Giọng thật"` kèm icon `Mic` (đã phủ bởi `lesson-card.test.tsx`). |
