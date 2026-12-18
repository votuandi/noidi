---
id: E04-US03
status: approved
updated: 2026-12-18
---

# Plan · E04-US03 · Chép chính tả từng câu

## 1. Hiểu story

Người học ở bước **Bài test** cần một phần **Chép chính tả** để nghe từng câu (tối đa 3 lượt, hỗ trợ nghe chậm 0.75×), tự gõ lại toàn bộ câu, rồi xem bản so sánh từng từ kèm phân loại lỗi nghe (thiếu âm cuối `-s`/`-ed`, thiếu từ chức năng, thiếu từ, sai từ, thừa từ) và bấm trực tiếp vào từng lỗi để nghe lại đúng đoạn audio của từ đó. Phía Admin trong tab **Bài test** có thể chọn/đổi/thêm/xóa 3–5 câu chép chính tả và bấm **Làm thử** bằng chính component của người học mà không lưu kết quả. Sau story này, tab Chép chính tả hoạt động đầy đủ ở trang học `/lesson/[slug]/learn`, trang xem trước `/admin/lessons/[slug]/preview`, và tab `/admin/lessons/[slug]/tests`, đồng thời lưu điểm và chi tiết lỗi vào `test_attempt` (`type = 'dictation'`) để E04-US05 tổng hợp.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json` | Đã có `tests.dictation` (3–5 mục `{ id: "^d[1-9][0-9]*$", segmentId }`) và `segments[].words[]` (`t`, `s`, `e`, `weak`) | Dùng nguyên schema, không cần sửa |
| `db/migrations/20261107150000_baseline.sql` | Bảng `public.test_attempt` đã hỗ trợ `type in ('mcq', 'gap', 'dictation')`, `answers jsonb`, `score numeric`, có RLS + pgTAP | Dùng nguyên bảng, không cần migration |
| `src/app/api/test-attempt/route.ts` | Đang chấm `mcq` và `gap` trên server theo phiên bản đã ghim (`pinnedVersion`), lưu `test_attempt` | Mở rộng thêm nhánh `type === "dictation"` |
| `src/features/tests/components/test-step.tsx` | Tab `dictation` đang đặt `enabled: false` ("Sắp có") | Bật tab `dictation`, gắn `DictationTest` |
| `src/features/tests/gaps.ts`, `gap-test.tsx` | Mẫu chấm điểm thuần, parser body chặt, UI thẻ câu + `useClipPlayer` + giới hạn 3 lượt nghe | Tham chiếu cấu trúc, giữ đồng nhất UX và quy ước |
| `src/features/vocab/use-clip-player.ts` | Phát đoạn `[startMs, endMs]` qua `HTMLAudioElement` + `requestAnimationFrame` | Mở rộng tùy chọn `playbackRate` (mặc định `1`, giữ cao độ) |
| `src/features/listening/components/lesson-flow.tsx`, `src/features/player/data.ts`, `src/features/admin/data.ts` | Nạp `mcq`, `gaps` và truyền vào `LessonFlow` / `TestStep`, gửi `track("test_submitted", ...)` | Truyền thêm `dictation` và word timings cho learner + preview |
| `src/features/admin/components/tests-editor.tsx`, `src/app/admin/lessons/[slug]/tests/page.tsx` | `DictationSection` cho đổi/xóa câu; chưa có nút **Thêm câu** và **Làm thử**; `segments` chưa kèm timestamp từng từ | Truyền thêm `wordTimings`, thêm nút **Thêm câu** (tối đa 5) và **Làm thử** |
| `src/content/tests.ts`, `src/content/admin.ts` | Tập trung chuỗi tiếng Việt cho bài test và tab Bài test | Thêm chuỗi giao diện tiếng Việt cho Chép chính tả |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Chấm cả 3–5 câu cùng lúc hay chấm từng câu một? | Chấm cả 3–5 câu cùng lúc khi bấm **Kiểm tra** (giống Điền từ: 1 lần gọi `POST /api/test-attempt`, lưu 1 dòng `test_attempt` với điểm bài và chi tiết từng câu). | Bạn |
| 2 | Công thức tính điểm câu khi có từ thừa? | Phạt nhẹ từ thừa: `điểm câu = số từ đúng / max(số từ chuẩn, số từ gõ) × 100`; điểm cả phần = trung bình điểm các câu. | Bạn |
| 3 | Bấm vào lỗi nghe lại audio thế nào (đặc biệt lỗi thừa từ)? | Lỗi thiếu / thiếu âm cuối / thiếu từ chức năng / sai từ phát đúng từ chuẩn (+ đệm ±80 ms trong biên câu); lỗi thừa từ phát đoạn giữa 2 từ kề trong câu gốc (tối thiểu 350 ms, giới hạn trong biên câu) để nghe đối chiếu. | Bạn |
| 4 | Tốc độ chậm 0.75× và đếm lượt nghe? | Nút bật/tắt tốc độ `1×` / `0.75×` (giữ cao độ `preservesPitch = true`); mỗi lần bấm Nghe tính 1 trong tối đa 3 lượt trước khi kiểm tra; sau khi kiểm tra nghe lại câu và từng từ lỗi không giới hạn. | Suy ra từ story + `GapTest` |
| 5 | Viết tắt ↔ dạng đầy đủ (I'm = I am)? | Chuẩn hóa bảng viết tắt tiếng Anh thông dụng theo cả hai chiều (`I'm` ↔ `I am`, `don't` ↔ `do not`, `can't` ↔ `cannot`, v.v.) trước khi căn chuỗi, đồng thời ánh xạ ngược về chỉ số từ gốc để hiển thị và lấy đúng timestamp audio. | Suy ra từ AC 1 |

## 4. Phạm vi

**Trong phạm vi:**

- Module logic thuần `src/features/tests/dictation.ts` + unit test `dictation.test.ts`: chuẩn hóa chữ/dấu câu/viết tắt, căn hai chuỗi theo từ (Levenshtein), phân loại lỗi (`missing-final-sound`, `missing-function-word`, `missing-word`, `wrong-word`, `extra-word`), tính điểm từng câu & tổng bài, tính khoảng `[startMs, endMs]` cho từng lỗi, parse & validate body gửi server.
- Mở rộng `useClipPlayer` hỗ trợ `playbackRate` (`1` / `0.75`, `preservesPitch = true`).
- Mở rộng `POST /api/test-attempt` hỗ trợ `type: "dictation"`, chấm ở server theo `pinnedVersion`, lưu `test_attempt` kèm lỗi và nhóm lỗi.
- Component dùng chung `src/features/tests/components/dictation-test.tsx` cho người học (tab Chép chính tả trong `TestStep`), trang xem trước admin (`/admin/lessons/[slug]/preview`), và nút **Làm thử** trong tab Bài test (`/admin/lessons/[slug]/tests`).
- Bổ sung nút **Thêm câu** (3–5 câu) và **Làm thử** trong `DictationSection` của `TestsEditor`.
- Bắn sự kiện `track("test_submitted", { ..., type: "dictation", score })` ở chế độ người học.

**Ngoài phạm vi:**

- Màn hình tổng kết điểm nghe tổng hợp 4 phần (thuộc E04-US05).
- Chấm tóm tắt bằng AI (thuộc E04-US04).
- Sửa schema gói bài hoặc tạo migration DB mới.
- Dùng LLM để giải thích lỗi chép chính tả (dùng giải thích theo luật xác định, nhanh và không tốn chi phí API).

**Anti-goal:** Để người học thấy kết quả đỏ/xanh chung chung mà không phân biệt được lỗi thiếu `-s`/`-ed` hay từ chức năng, hoặc bấm vào từ lỗi nhưng audio phát lệch câu/lệch từ khiến bài tập mất tác dụng luyện tai.

## 5. Giải pháp

Xây dựng bộ căn chuỗi và chấm điểm hoàn toàn xác định ở `src/features/tests/dictation.ts` để dùng chung ở server (chấm và lưu `test_attempt`) và ở client chế độ preview/Làm thử (không gọi API, không lưu). Khi căn chuỗi, mỗi từ gốc trong `segment.words` được giữ nguyên chỉ số `refIndex` và mốc thời gian `[s, e]`, rồi mở rộng các dạng viết tắt tiếng Anh thông dụng thành các đơn vị chuẩn hóa (gắn cùng `refIndex` của từ gốc) và mở rộng tương tự ở chuỗi người học gõ; thuật toán quy hoạch động Levenshtein trên đơn vị chuẩn hóa sẽ tìm phép căn tối ưu (ưu tiên khớp đúng, rồi thay thế cùng gốc từ như thiếu `-s`/`-ed`), sau đó gộp lại theo từ gốc để tạo danh sách token hiển thị và danh sách lỗi có giải thích tiếng Việt cùng khoảng thời gian `[startMs, endMs]` phát audio.

UI `DictationTest` bám sát thiết kế và nhịp tương tác của `GapTest`: mỗi câu là một thẻ trắng trên nền `bg-mist` có nút **Nghe** (đếm `0/3` → `3/3`, sau kiểm tra thành **Nghe lại** không giới hạn), nút chuyển tốc độ **1× / 0.75×**, và ô `textarea` `lang="en"` tắt tự sửa chính tả. Sau khi bấm **Kiểm tra**, hiển thị thẻ kết quả tổng kèm thống kê theo nhóm lỗi và nút **Làm lại**; ngay dưới mỗi câu hiển thị bản so sánh từng từ (xanh = đúng, gạch chân = thiếu, đỏ = sai / thiếu âm cuối, gạch ngang = thừa — luôn kèm nhãn/biểu tượng, không chỉ dựa vào màu) và danh sách giải thích từng lỗi, bấm vào bất kỳ lỗi nào (trên bản so sánh hoặc trong danh sách giải thích) đều phát đúng đoạn audio của từ đó.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Lưu từng câu thành một dòng `test_attempt` riêng | Tạo nhiều dòng rác cho 1 lần làm bài, lệch cấu trúc `mcq`/`gap` và làm phức tạp tổng hợp điểm ở E04-US05 |
| Dùng thư viện diff ngoài (`diff`, `fast-diff`) | Vi phạm quy tắc hạn chế thư viện ngoài; tự viết Levenshtein theo từ ~60 dòng dễ kiểm soát ưu tiên viết tắt và nhóm lỗi `-s`/`-ed` |
| Chấm bằng client rồi gửi điểm lên `POST /api/test-attempt` | Vi phạm nguyên tắc bảo mật trong `architecture.md`: mọi điểm số phải tính ở server |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** Dùng bảng `public.test_attempt` hiện có với `type = 'dictation'`, `score` (0–100), `answers` JSONB theo dạng `StoredDictationAnswers`: `{ version, items: [{ id, segmentId, input, score, correctCount, totalRefWords, totalInputWords, errors: [{ kind, expected, actual, refIndex, startMs, endMs }] }], byKind }`.
- **API / server:** Mở rộng `POST /api/test-attempt` nhận `{ type: "dictation", slug, version, answers: Record<string, string> }` (tối đa 10 câu, mỗi câu tối đa 400 ký tự, kiểm Origin + phiên + `status = 'published'` + `pinnedVersion`, chấm bằng `gradeDictation` từ `lesson_content.payload` và ghi `test_attempt`).
- **UI:**
  - Người học (`/lesson/[slug]/learn` → bước Bài test → tab **Chép chính tả**): hiện 3–5 câu cần chép, nút Nghe (3 lượt) + nút `1× / 0.75×`, ô gõ câu, nút **Kiểm tra**; trạng thái đang chấm, lỗi mạng (có **Thử lại**), kết quả + diff tương tác + danh sách lỗi bấm phát audio + **Làm lại**; trạng thái rỗng nếu bài chưa có câu chép chính tả; thông báo nếu thiếu audio.
  - Admin xem trước (`/admin/lessons/[slug]/preview` → tab **Chép chính tả**) & tab Bài test (`/admin/lessons/[slug]/tests` → phần Chép chính tả → **Làm thử**): dùng chính `DictationTest` với `mode="preview"`, có nhãn "Chế độ làm thử — không lưu kết quả", không gọi API. Trong `DictationSection` có thêm nút **Thêm câu** (tối đa 5 câu).
- **Dịch vụ ngoài, biến môi trường:** Không cần dịch vụ ngoài hay biến môi trường mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Căn hai chuỗi theo từ (khoảng cách chỉnh sửa); bỏ qua hoa thường và dấu câu; coi viết tắt và dạng đầy đủ là tương đương (`I'm` = `I am`) | `alignDictationWords()` trong `src/features/tests/dictation.ts` chuẩn hóa chữ thường, bỏ dấu câu hai đầu, chuẩn hóa `’`/`‘` → `'`, mở rộng viết tắt 2 chiều rồi chạy Levenshtein theo từ | Unit test `dictation.test.ts` (hoa thường, dấu câu, `I'm` ↔ `I am`, `don't` ↔ `do not`, `can't` ↔ `cannot`, câu thiếu/sai/thừa xen kẽ) |
| Phân loại tự động từng lỗi: thiếu âm cuối (`-s`, `-ed`), thiếu từ chức năng, sai từ, thừa từ | Bộ phân loại `classifySubstitution` / `classifyMissing` kiểm tra đuôi `-s`/`-es`/`-ies`/`-d`/`-ed`/`-ied`, cờ `weak` + danh sách từ chức năng tiếng Anh, phần còn lại gán `missing-word` / `wrong-word` / `extra-word` | Unit test `dictation.test.ts` + kiểm thử UI Playwright (bỏ `-s` và bỏ `to`) |
| Điểm câu = tỷ lệ từ đúng; lưu từng lỗi kèm nhóm | `score = correct / max(refCount, hypCount) * 100`; `POST /api/test-attempt` chấm trên server và lưu `items` + `errors` (có `kind`) + `byKind` vào `test_attempt` | Unit test `dictation.test.ts` + route test `src/app/api/test-attempt/route.test.ts` |
| Bấm vào lỗi phát đoạn audio của đúng từ đó | Mỗi lỗi mang `{ startMs, endMs }` lấy từ `segment.words[refIndex]` (±80 ms trong biên câu; lỗi thừa lấy khoảng giữa 2 từ kề); bấm nút lỗi gọi `useClipPlayer.play()` | Unit test tính khoảng `[startMs, endMs]` + kiểm tra UI Playwright |
| Admin chọn/đổi 3–5 câu và Làm thử không lưu kết quả | `DictationSection` có chọn câu, xóa câu, thêm câu (tối đa 5) và nút **Làm thử** mở `<DictationTest mode="preview" ... />` | Kiểm tra UI Playwright ở `/admin/lessons/[slug]/tests` và `/admin/lessons/[slug]/preview` |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/test-attempt` kèm `score` giả, khóa thừa, câu không thuộc bài, hoặc slug bài `draft` | Server từ chối (400/404) do whitelist khóa body, chỉ đọc bài `status = 'published'`, tự chấm từ `lesson_content.payload` theo `pinnedVersion` | Unit test `route.test.ts` |
| Chuỗi nhập rất dài hoặc chứa ký tự điều khiển / toàn khoảng trắng / Unicode lạ | `parseDictationAttemptBody` chặn `> 400` ký tự/câu hoặc ký tự điều khiển (400); chuỗi rỗng hợp lệ (tính 0 điểm, tất cả từ đều thiếu) | Unit test `dictation.test.ts` + `route.test.ts` |
| Viết tắt 1 từ ↔ 2 từ nhưng người học chỉ gõ 1 phần (vd gốc `I'm` gõ `I`, hoặc gốc `I am` gõ `I'm` thiếu `am`) | Không bị crash hay lệch chỉ số `refIndex`; gán đúng lỗi còn thiếu/sai và trỏ đúng timestamp từ gốc | Unit test `dictation.test.ts` |
| Bấm Nghe khi đang phát 0.75× rồi chuyển sang bấm 1 từ lỗi hoặc bấm câu khác | `useClipPlayer` dừng câu cũ, đặt lại `playbackRate` phù hợp (từ lỗi phát ở tốc độ đang chọn hoặc 1× nhất quán), không bị kẹt trạng thái `playing` | Unit test + Playwright UI |
| Chế độ Làm thử (admin tab Bài test hoặc preview) bấm Kiểm tra | Không gọi `POST /api/test-attempt`, không gửi `track("test_submitted")` | Kiểm tra mạng trong Playwright + đọc code |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Từ có dấu nháy đơn sở hữu cách (`client's`, `Priya's`) bị nhầm là viết tắt `is` | Chỉ mở rộng viết tắt trong danh sách đại từ/trợ động từ đóng (`it's`, `he's`, `she's`, `that's`, `there's`, `what's`, `who's`, `here's`, `where's`), không mở rộng chung mọi `'s` |
| Câu chép chính tả ở trang `/learn` chưa có trong bài cũ hoặc không khớp `segmentId` | Lọc an toàn `dictation` chỉ giữ mục có `segmentId` tồn tại; mảng rỗng hiện `StateNotice` thân thiện |
| Timestamp từ quá ngắn (< 120 ms với từ chức năng như `to`, `a`) nghe khó nhận ra | Cộng đệm ±80 ms (giới hạn trong `[seg.startMs, seg.endMs]`) để tai nghe bắt trọn ngữ cảnh nối âm của từ |

## 10. Chia bước lớn

1. Xây dựng logic thuần `src/features/tests/dictation.ts` (chuẩn hóa, viết tắt, Levenshtein, phân loại lỗi, tính khoảng audio, chấm điểm, parser body) và bộ unit test `dictation.test.ts`.
2. Mở rộng `useClipPlayer` hỗ trợ `playbackRate` (mặc định `1`, giữ cao độ) và mở rộng `POST /api/test-attempt` + `route.test.ts` cho `type: "dictation"`.
3. Tạo component `src/features/tests/components/dictation-test.tsx` và cập nhật `src/content/tests.ts` + `src/content/admin.ts`.
4. Nối `DictationTest` vào `TestStep`, `LessonFlow`, loader trang học (`src/features/player/data.ts`, `learn/page.tsx`) và xem trước admin (`src/features/admin/data.ts`, `preview/page.tsx`).
5. Cập nhật `src/app/admin/lessons/[slug]/tests/page.tsx` và `DictationSection` trong `tests-editor.tsx` để hỗ trợ chọn/đổi/thêm 3–5 câu và **Làm thử** (kèm word timings).
6. Chạy xác minh toàn bộ (`verify.mjs`) và kiểm tra UI bằng Playwright ở 375 / 768 / 1280 px (cả người học và admin Làm thử).

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không cần mới
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
