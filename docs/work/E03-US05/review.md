---
id: E03-US05
verdict: approved
round: 2
reviewer: antigravity
updated: 2026-12-11
---

# Review · E03-US05 · vòng 2

## Tóm tắt

Đạt (`approved`). Toàn bộ 7 phát hiện từ vòng 1 (1 `blocker`, 3 `major`, 2 `minor`, 1 `nit`) đã được sửa triệt để trong `35e2a6c..f8f26e5` và không phát sinh lỗi mới: `vocab_item` đã lưu đúng khoảng thời gian audio toàn câu và chống trùng khác hoa/thường, tab Chú thích của admin luôn hiển thị bảng thống kê lượt tra kể cả khi chưa có gói local (kèm E2E kiểm chứng thật), `WordLookupCard` giữ `requestId` ổn định khi retry và có E2E đóng thẻ lúc đang tải, script đo độ trễ sinh đủ 30 mẫu `cache_miss` phân biệt có tôn trọng quota.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| AC1: Từ trong danh sách từ vựng hiện nghĩa đã duyệt; từ khác hiện IPA + nghĩa tra từ điển kèm nhãn "tự động" | đạt | `src/features/vocab/lookup.ts:91-115`, `src/features/vocab/lookup-data.ts:152-202`, `src/features/vocab/components/word-lookup.tsx:331-357`; unit `lookup.test.ts`, `lookup-provider.test.ts`, `api/vocab/lookup/route.test.ts`, E2E `e03-us05-word-lookup.spec.ts:23-62`. |
| AC2: Chạm giữ để chọn cụm nhiều từ (kèm bàn phím tương đương) | đạt | `src/features/player/components/captions.tsx:252-344,363`, `clampPhraseRange` (`:38-52`); E2E `e03-us05-word-lookup.spec.ts:102-128`. |
| AC3: Lưu vào `vocab_item` kèm câu ngữ cảnh và khoảng thời gian audio của câu | đạt | `src/app/api/vocab/route.ts:76-87,121-165` (lưu `sentenceStartMs`/`sentenceEndMs` và `seg.startMs`/`seg.endMs`, chuẩn hóa `saveTerm` + `DEDUP_CASE_SQL` chống trùng hoa/thường); unit `src/app/api/vocab/route.test.ts:102-201`; E2E `tests/e2e/e03-us05-word-lookup.spec.ts:46-99` (assert `start_ms`/`end_ms` khớp `segments[0]`). |
| AC4: Đóng thẻ thì audio tiếp tục từ đầu câu đang dở | đạt | `src/features/vocab/components/word-lookup.tsx:163,218-232`; `src/features/player/components/lesson-player.tsx:94-104`; E2E `e03-us05-word-lookup.spec.ts:23-44,221-230` (bao gồm đóng bằng `Escape` khi đang loading). |
| AC5: Số lần tra chỉ đếm theo từ, không lưu ai tra; admin xem cột "Số lần người học tra" | đạt | Schema/RLS/RPC ẩn danh `db/migrations/20261211140000_vocab_lookup.sql:30-36,134-173`, `db/tests/13_vocab_lookup.test.sql:32-39`; `src/features/admin/lookup-data.ts:53-94`, `src/features/admin/components/annotation-editor.tsx:49-120`, `src/app/admin/lessons/[slug]/captions/page.tsx:23-45,65-71`; E2E `tests/e2e/e03-us05-word-lookup.spec.ts:237-266` (assert bắt buộc thấy bảng, count ≥ 1, không chứa email học viên). |
| AC6 (kỳ vọng): Tra một từ dưới 2 giây | không kiểm được | `scripts/measure-lookup-latency.mjs:46-152` đã sửa sinh đủ 30 tổ hợp `cache_miss` phân biệt và xử lý quota 20 miss/phút (`LOOKUP_COOKIE_2` hoặc nghỉ sang phút mới); chưa có `OPENAI_API_KEY` thật trong môi trường để đo live p95 nhánh `cache_miss`. |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (`verify.mjs` sau `f8f26e5`, do điều phối viên xác nhận) |
| types | đạt (`verify.mjs` sau `f8f26e5`, do điều phối viên xác nhận) |
| test | đạt (`verify.mjs` gồm unit/schema/seed/skills/pipeline + 5/5 E2E Playwright `e03-us05-word-lookup.spec.ts` sau `f8f26e5`) |
| build | chưa chạy riêng trong vòng review này |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | blocker | `src/app/api/vocab/route.ts:145-146`, `:80-81`, `src/app/api/vocab/route.test.ts:109,160-161` | Sai AC3 & `plan.md:53` (*"Khoảng audio là toàn câu; nghe từ dùng biên từ đã chọn"*): biến thể `selection` đang lưu `selection.wordStartMs, selection.wordEndMs` vào `vocab_item.start_ms/end_ms` thay vì `selection.sentenceStartMs, selection.sentenceEndMs` (biến thể `card` cũng lưu `card.startMs, card.endMs` thay vì `seg.startMs, seg.endMs`). | Lưu `selection.sentenceStartMs, selection.sentenceEndMs` cho biến thể `selection` và `seg ? seg.startMs : card.startMs`, `seg ? seg.endMs : card.endMs` cho biến thể `card`; cập nhật assertion trong `src/app/api/vocab/route.test.ts` và kiểm tra khớp `sentenceStartMs/sentenceEndMs` trong `tests/e2e/e03-us05-word-lookup.spec.ts`. | điều phối viên | đã sửa (`route.ts:76-87,163-164`, `route.test.ts:102-179`, `e03-us05-word-lookup.spec.ts:64-99`) |
| 2 | major | `src/app/admin/lessons/[slug]/captions/page.tsx:21-22,37-41`, `tests/e2e/e03-us05-word-lookup.spec.ts:207-211` | Khi bài đã publish trong DB nhưng không có thư mục local `content/lessons/<slug>` (như production hoặc bài seed `standup-delay-b1` ở `implement-report.md:57-58`), `AnnotationEditor` không render nên toàn bộ `lookupCounts` biến mất khỏi tab Chú thích. Đồng thời E2E dùng `if (await heading.isVisible())` nên pass giả mà không kiểm tra gì. | Tách khối thống kê lượt tra thành component dùng chung và luôn hiển thị trên `/admin/lessons/[slug]/captions` khi bài tồn tại trong DB (kể cả lúc thiếu gói local / chưa `aligned`, tốt nhất đọc kèm vocab đã publish từ DB để hiện đủ 2 bảng). Bỏ `if (await heading.isVisible())` trong E2E và assert bắt buộc thấy bảng + số đếm > 0 + không chứa email học viên. | implementer | đã sửa (`lookup-data.ts:53-94`, `annotation-editor.tsx:49-120`, `captions/page.tsx:23-71`, `e03-us05-word-lookup.spec.ts:253-263`) |
| 3 | major | `src/app/api/vocab/route.ts:88,138-150`, `src/features/vocab/lookup-data.ts:146` | `vocab_item` có unique phân biệt hoa/thường `(user_id, lesson_id, term)`, trong khi `lookup-data.ts:146` và `vocab/route.ts:109` so khớp bằng `lower(term)`. Lưu `"Finished"` (đầu câu) trên transcript rồi lưu `"finished"` ở `VocabStep` sẽ tạo 2 dòng trùng nhau; bấm bỏ lưu `"finished"` ở `VocabStep` (`where ... and term = $3`) cũng không xóa được dòng `"Finished"`. | Ở biến thể `selection`, chuẩn hóa `term` lưu theo `card.term` khi khớp vocab duyệt, hoặc xóa/cập nhật dòng trùng `lower(term) = selection.termKey` trước khi upsert trong cùng transaction; ở biến thể `card` khi `saved: false`, dùng `lower(term) = lower($3)`. Thêm unit test cho trường hợp khác hoa/thường. | điều phối viên | đã sửa (`route.ts:13-14,78,94,121-136,155`, `route.test.ts:107-201`) |
| 4 | major | `tests/e2e/e03-us05-word-lookup.spec.ts:120-189`, `src/features/vocab/components/word-lookup.tsx:186,426` | (a) Test E2E race đặt tên có vế *"đóng khi đang tải không tự mở lại"* (Trọng tâm review #2) nhưng thân test chỉ kiểm A→B, không có bước đóng thẻ lúc đang loading rồi nhả response. (b) Khi bấm **Thử lại**, `WordLookupCard` gọi `makeRequestId()` tạo ID mới, làm mất tác dụng dedup của `record_vocab_lookup` nếu lần gọi trước đã chạy xong ở server nhưng bị timeout phía client (Trọng tâm review #5). | (a) Bổ sung ca E2E mở thẻ khi request bị giữ, bấm Đóng/Escape, nhả response và xác nhận thẻ không mở lại. (b) Lưu `requestId` ổn định theo `(segment.id, fromWord, toWord)` (chỉ đổi khi chọn từ/cụm mới) để retry dùng cùng `requestId`. | điều phối viên | đã sửa (`word-lookup.tsx:74,86-89,168,178-181,200`, `e03-us05-word-lookup.spec.ts:137-140,168-188,221-230`) |
| 5 | minor | `scripts/measure-lookup-latency.mjs:109-117` | Mảng `missTargets` chỉ có 6 mục xoay vòng cho 30 mẫu (`i % 6`), nên 24/30 mẫu của nhánh `cache_miss` thực tế đo nhầm `cache_hit`; ngoài ra chạy 30 miss liên tiếp trong 1 phút bằng 1 user sẽ chạm quota 20/phút. | Dùng tối thiểu 30 chọn từ/cụm khác nhau (hoặc dọn cache giữa các mẫu) và xử lý giới hạn 20 miss/phút (chia lô hoặc 2 user) để đo đủ 30 mẫu `cache_miss` thật, ghi số đo p50/p95/max vào báo cáo khi bật `NOIDI_LOOKUP_ENABLED=1`. | implementer | đã sửa (`measure-lookup-latency.mjs:46-106,144-152`) |
| 6 | minor | `src/features/player/components/captions.tsx:362-366` | Dòng gợi ý chuyển giữa hướng dẫn mặc định và `copy.lookup.pickingPhrase` chưa có `aria-live="polite"` (hoặc `role="status"`), nên trình đọc màn hình không thông báo khi người dùng bật chế độ chọn cụm. | Thêm `aria-live="polite"` cho thẻ `<p>` gợi ý ở `captions.tsx:363`. | điều phối viên | đã sửa (`captions.tsx:363`) |
| 7 | nit | `src/features/vocab/components/word-lookup.tsx:105-107` | Ở chế độ `preview`, `approvedVocab.find(...)` lấy mục đầu tiên khớp `segmentId` + `termKey` thay vì ưu tiên khoảng `startMs` gần `wordStartMs` nhất như `resolveTranscriptSelection` (`src/features/vocab/lookup.ts:94-99`). | Chọn thẻ có `Math.abs((c.startMs ?? wordStartMs) - wordStartMs)` nhỏ nhất để đồng nhất với server. | điều phối viên | đã sửa (`word-lookup.tsx:107-115`) |

Mốc diff của vòng này: `35e2a6c..f8f26e5`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/lesson/standup-delay-b1/learn` (thẻ tra từ duyệt / tự động / chọn cụm) | đạt | đạt | đạt | Giữ nguyên từ vòng 1; đã bổ sung `aria-live="polite"` cho dòng gợi ý chọn cụm và đồng bộ chọn thẻ `approvedVocab` gần `wordStartMs` nhất ở `preview`. |
| `/admin/lessons/standup-delay-b1/captions` | đạt | đạt | đạt | Đã tách `LookupStatsSection` (bảng responsive `overflow-x-auto`, dùng đúng token design system, `tabular-nums`, `lang="en"`), luôn hiển thị cả khi thiếu gói local hoặc chưa `aligned`, và E2E admin đã assert bắt buộc đạt. |
