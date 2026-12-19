---
id: E04-US05
status: approved
updated: 2026-12-19
---

# Plan · E04-US05 · Kết quả bài nghe

## 1. Hiểu story

Sau khi làm xong một hoặc nhiều phần của bài test nghe (Trắc nghiệm, Điền từ, Chép chính tả, Tóm tắt), người học xem màn hình **Kết quả bài nghe** để biết điểm từng phần, điểm nghe tổng theo đúng trọng số (phần bỏ qua không tính), thống kê nhóm lỗi của bài này so với trung bình 5 bài gần nhất, và danh sách tối đa 5 **Câu bạn nghe sót** có nút nghe lại từng câu. Những câu nghe sót này được lưu và đánh dấu ưu tiên khi người học bấm **Sang shadowing**; người học cũng có thể **Làm lại bài test** mà vẫn giữ cả kết quả lần đầu và lần cao nhất. Phía Admin, trang bài trong `/admin/lessons` hiển thị số liệu gộp ẩn danh: số người đã làm, điểm nghe trung bình của bài, và 3 câu bị nghe sót nhiều nhất — không bao giờ hiển thị kết quả của từng cá nhân.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | Bảng `test_attempt` (`mcq`, `gap`, `dictation`, `answers jsonb`, `score`), `summary_attempt` (`score`, `rubric`, `feedback`), `lesson_progress` | Nguồn dữ liệu các lần nộp từng phần bài test |
| `db/migrations/20261112150000_listen_pass.sql` | Mẫu hàm `SECURITY DEFINER` `admin_listen_pass_count(p_days)` kiểm `is_admin()`, revoke public, grant `noidi_app` | Mẫu chuẩn để viết RPC thống kê gộp cho Admin mà không mở RLS đọc từng dòng |
| `src/features/tests/mcq.ts`, `gaps.ts`, `dictation.ts`, `summary.ts` | Kiểu `StoredMcqAnswers`, `StoredGapAnswers` (`byGroup`), `StoredDictationAnswers` (`byKind`, `items[].errors`), `SummaryGradeResponse` | Dữ liệu chuẩn để tổng hợp điểm trọng số, nhóm lỗi và câu nghe sót |
| `src/features/tests/components/test-step.tsx` | Điều hướng 4 tab (`mcq`, `gaps`, `dictation`, `summary`) trong bước Bài test | Nơi bổ sung tab/màn hình **Kết quả** và nút **Xem kết quả bài nghe** / **Làm lại bài test** |
| `src/features/listening/components/lesson-flow.tsx` | Điều phối 7 bước của bài học, gọi `/api/test-attempt` và `/api/summary-grade`, chuyển sang `shadowing` | Nối trạng thái kết quả bài nghe, danh sách câu ưu tiên shadowing và hành động **Sang shadowing** |
| `src/features/shadowing/components/shadowing-step.tsx` | Giao diện kiểm tra micro + danh sách chế độ shadowing | Hiển thị mục **Câu ưu tiên từ bài test** (câu nghe sót) khi chuyển từ kết quả sang shadowing |
| `src/features/player/data.ts` | `getLearnLesson()` nạp dữ liệu trang `/lesson/[slug]/learn` | Nạp thêm kết quả bài nghe đã lưu (lần đầu, lần cao nhất, lần gần nhất, so sánh 5 bài gần nhất, câu ưu tiên shadowing) |
| `src/app/admin/lessons/system/[slug]/page.tsx`, `src/features/admin/components/system-lesson-list.tsx`, `src/features/admin/data.ts` | Trang chi tiết và danh sách bài hệ thống trong `/admin/lessons` | Hiển thị số người đã làm, điểm nghe trung bình và 3 câu hay bị nghe sót nhất (số liệu gộp) |
| `src/content/tests.ts`, `src/content/admin.ts` | Chuỗi giao diện bài test và admin | Thêm chuỗi tiếng Việt cho màn hình kết quả và thống kê admin |

## 3. Câu hỏi và quyết định

(Người dùng yêu cầu tự quyết định theo phương án khuyến nghị, không hỏi đáp nhiều vòng.)

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Lưu kết quả tổng hợp bài nghe ở đâu để giữ lần đầu, lần cao nhất, so sánh 5 bài gần nhất và thống kê admin nhanh? | Tạo bảng mới `public.listening_test_result` (`attempt_no` tự tăng theo `(user_id, lesson_id)` → `attempt_no = 1` là lần đầu, `max(overall_score)` là lần cao nhất; lưu `error_stats jsonb`, `missed_segment_ids text[]`, `missed_details jsonb`). | Đề xuất (tối ưu truy vấn, giữ nguyên hợp đồng bảng `test_attempt`/`summary_attempt`) |
| 2 | Cách gom 4 phần thành một lượt kết quả bài nghe trên server? | Khi người học bấm **Xem kết quả bài nghe** (`POST /api/listening-result`), server lấy lần nộp mới nhất của mỗi phần (`mcq`, `gap`, `dictation`, `summary`) có `created_at` sau kết quả gần nhất trước đó (chỉ nhận `slug`, `version` — không nhận điểm từ client). Nếu chưa có lượt nộp mới nào kể từ lần tổng kết gần nhất → trả lại kết quả gần nhất (idempotent). | Đề xuất (chống giả mạo điểm, an toàn khi F5, idempotent) |
| 3 | Vị trí màn hình Kết quả bài nghe trong luồng học? | Đặt làm tab thứ 5 (**Kết quả**) ngay trong `TestStep` kèm nút CTA **Xem kết quả bài nghe** sau khi hoàn thành ít nhất 1 phần. Bấm **Sang shadowing** chuyển thẳng sang bước `shadowing` trên `StepBar` (bước 7 `Tổng kết` giữ nguyên cho tổng kết cuối bài sau shadowing). | Suy ra từ `StepBar` (`Bài test` → `Shadowing` → `Tổng kết`) và User journey của E04-US05 |
| 4 | Hành động "đưa vào danh sách nghe khi di chuyển" khi E03-US06 chưa làm? | Hiển thị nút/nhãn phụ **Nghe khi di chuyển (Sắp có)** ở trạng thái disabled rõ ràng, tránh tạo tính năng giả hoặc lỗi chết trước E03-US06; vẫn có đủ 3 hành động thật: **Nghe lại từng câu**, **Sang shadowing (ưu tiên câu nghe sót)**, và **Làm lại bài test**. | Suy ra từ `docs/plan/stories/E03-US06.md` (chưa triển khai) |
| 5 | Cách gom nhóm lỗi từ Điền từ + Chép chính tả để so với trung bình 5 bài gần nhất? | Chuẩn hóa 5 nhóm lỗi: `final-sound` (Âm cuối: `gap.final-sound` + `dictation.missing-final-sound`), `weak-form` (Từ đọc yếu / chức năng: `gap.weak-form` + `dictation.missing-function-word`), `linking` (Nối âm: `gap.linking`), `number-name` (Số / Tên riêng: `gap.number-name`), `word-miss` (Nghe sót / sai từ: `dictation.missing-word` + `wrong-word` + `extra-word`). So với trung bình tối đa 5 bài khác gần nhất có `listening_test_result` của người học. | Suy ra từ `GapErrorGroup` (`gaps.ts`) và `DictationErrorKind` (`dictation.ts`) |
| 6 | Cách bảo đảm số liệu Admin chỉ là số gộp, không lộ từng người? | Bảng `listening_test_result` chỉ có RLS cho chính chủ nhân (`auth.uid() = user_id`), **không** cấp quyền `SELECT` cho admin. Admin đọc duy nhất qua 2 hàm SQL `SECURITY DEFINER` (`admin_lesson_listening_stats`, `admin_lessons_listening_overview`) kiểm `is_admin()`, chỉ trả về `learner_count`, `avg_score`, và `top_missed` (tối đa 3 câu), tuyệt đối không trả `user_id` hay email. | Suy ra từ AC bảo mật và mẫu `admin_listen_pass_count` |

## 4. Phạm vi

**Trong phạm vi:**

- Migration SQL tạo bảng `public.listening_test_result` (RLS chủ nhân, ràng buộc điểm 0–100, chỉ mục theo `(user_id, lesson_id, created_at desc)` và `(lesson_id)`) + 2 hàm RPC `SECURITY DEFINER` cho admin + test pgTAP + cập nhật `src/lib/db/types.ts`.
- Logic thuần `src/features/tests/results.ts` (+ unit test): tính điểm tổng trọng số (25/25/30/20, bỏ qua phần chưa làm), chuẩn hóa nhóm lỗi + so sánh với trung bình 5 bài gần nhất, xếp hạng tối đa 5 câu nghe sót từ MCQ/Điền từ/Chép chính tả, tách kết quả lần đầu / lần cao nhất / lần gần nhất.
- Route handler `POST /api/listening-result` (+ unit test): kiểm Origin, phiên, bài published, tính toàn bộ trên server từ `test_attempt`/`summary_attempt`, lưu `listening_test_result` (idempotent khi không có lượt nộp mới), trả kết quả đầy đủ.
- UI người học (`ListeningResultView` trong `TestStep` + tích hợp `LessonFlow` + mục **Câu ưu tiên từ bài test** trong `ShadowingStep`): điểm tổng, điểm từng phần (chỉ rõ phần bỏ qua), so sánh lần đầu & lần cao nhất khi làm lại, bảng/thẻ thống kê nhóm lỗi so với trung bình 5 bài gần nhất, tối đa 5 câu nghe sót có nút nghe lại từng đoạn audio `[startMs, endMs]`, nút **Sang shadowing**, nút **Làm lại bài test**. Chế độ `preview` (admin) tính tại client, không lưu DB.
- UI Admin: ô **Kết quả bài nghe (số liệu gộp)** trên `/admin/lessons/system/[slug]` (số người đã làm, điểm nghe trung bình, 3 câu hay bị nghe sót nhất kèm nội dung câu) và cột **Điểm nghe TB** trên danh sách `/admin/lessons?group=system`.

**Ngoài phạm vi:**

- Tính năng phát danh sách **Nghe khi di chuyển** & điều khiển màn hình khóa (thuộc `E03-US06`).
- Luồng ghi âm/chấm phát âm từng câu trong Shadowing (thuộc `E05-US02` và `E06-US01` — story này chỉ lưu & hiển thị danh sách câu ưu tiên sẵn sàng cho E05-US02 dùng lại).
- Trang thống kê tiến độ tổng hợp toàn bộ khóa học `/progress` (thuộc `E07-US01`).

**Anti-goal:** Màn hình kết quả chỉ hiển thị một con số điểm khô khan mà không chỉ ra câu nào nghe sót, không nghe lại được câu đó, không nối sang hành động tiếp theo (Shadowing / Làm lại), hoặc để lộ điểm cá nhân của người học trong trang Admin.

## 5. Giải pháp

Tách rõ 3 lớp theo đúng kiến trúc NóiĐi:

1. **Lớp logic thuần (`src/features/tests/results.ts`)**: chứa hằng trọng số (`mcq: 0.25`, `gap: 0.25`, `dictation: 0.30`, `summary: 0.20`), hàm `computeWeightedListeningScore()` tự chuẩn hóa mẫu số khi có phần bị bỏ qua, hàm `aggregateListeningErrors()` gom nhóm lỗi từ `StoredGapAnswers` và `StoredDictationAnswers`, hàm `compareWithRecentLessons()` tính chênh lệch so với trung bình tối đa 5 bài khác gần nhất, và hàm `extractMissedSentences()` chấm trọng số mức độ sót theo `segmentId` (Dictation lỗi nặng nhất → Gaps sai → MCQ sai), sắp xếp giảm dần và cắt tối đa 5 câu hợp lệ theo transcript.
2. **Lớp DB & API (`db/migrations/*_listening_test_result.sql`, `POST /api/listening-result`, `getLearnLesson`)**:
   - Bảng `public.listening_test_result` lưu mỗi lần tổng kết bài test với `attempt_no` tăng dần (`1, 2, ...`).
   - `POST /api/listening-result` chạy trong `withUser(user, ...)` để lấy bản ghi mới nhất của `mcq`/`gap`/`dictation` (`test_attempt`) và `summary` (`summary_attempt`) sau mốc `created_at` của `listening_test_result` gần nhất, tính toàn bộ điểm/nhóm lỗi/câu sót trên server rồi ghi dòng mới (nếu có ít nhất 1 phần mới) hoặc trả dòng gần nhất (nếu đã tổng kết rồi).
   - `getLearnLesson()` nạp thêm trạng thái kết quả hiện có (lần gần nhất, lần đầu, lần cao nhất, điểm các phần đang làm dở của vòng hiện tại, trung bình 5 bài gần nhất, và `prioritySegments` cho `ShadowingStep`).
   - Admin đọc số liệu gộp qua 2 RPC `SECURITY DEFINER` (`admin_lesson_listening_stats`, `admin_lessons_listening_overview`) — trung bình tính trên lần gần nhất của mỗi người học (`distinct on (user_id)`) để một người làm lại 10 lần không làm lệch điểm trung bình của bài.
3. **Lớp UI (`ListeningResultView`, `TestStep`, `LessonFlow`, `ShadowingStep`, Admin)**:
   - Trong `TestStep`, mỗi tab phần thi có dấu tick khi đã làm trong vòng hiện tại; tab **Kết quả** (và thanh hành động cuối bài test) cho bấm **Xem kết quả bài nghe** (hoặc hiển thị ngay nếu đã tổng kết).
   - `ListeningResultView` trình bày: Hero điểm nghe tổng + thẻ so sánh **Lần đầu / Lần cao nhất** (khi đã làm ≥ 2 lần), lưới 4 phần thi (hiện điểm hoặc nhãn `Bỏ qua`), khối **Nhóm lỗi so với trung bình 5 bài gần nhất** (có biểu tượng + chữ xu hướng, không dùng màu đơn lẻ), khối **Câu bạn nghe sót** (tối đa 5 câu, nút nghe lại đoạn `[startMs, endMs]`, nhãn ưu tiên shadowing, nút Nghe khi di chuyển trạng thái Sắp có), và nhóm nút hành động rõ ràng (**Sang shadowing**, **Làm lại bài test**).

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tính động toàn bộ từ `test_attempt` + `summary_attempt` mà không có bảng `listening_test_result` | Không phân biệt được ranh giới giữa "lần đầu" và "lần làm lại", khó lưu `missed_segment_ids` cho E05-US02, và phải quét + parse JSONB toàn bộ lịch sử để tính trung bình 5 bài gần nhất và thống kê admin |
| Cho phép Admin `SELECT` trực tiếp trên `test_attempt` / `listening_test_result` qua RLS `is_admin()` | Vi phạm tinh thần AC bảo mật ("số liệu ở admin chỉ là số gộp; không hiện được kết quả của một người cụ thể"); dùng RPC `SECURITY DEFINER` khóa cứng ở tầng DB an toàn hơn hẳn |
| Nhận điểm 4 phần từ client gửi lên `POST /api/listening-result` | Client có thể giả mạo điểm 100%; vi phạm nguyên tắc tính điểm ở server trong `architecture.md` |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Bảng mới `public.listening_test_result`: `id`, `user_id`, `lesson_id`, `content_version`, `attempt_no`, `mcq_score`, `gap_score`, `dictation_score`, `summary_score`, `overall_score`, `error_stats jsonb`, `missed_segment_ids text[]`, `missed_details jsonb`, `created_at`. Unique `(user_id, lesson_id, attempt_no)`. RLS chỉ cho chủ nhân (`select`, `insert` bài published). Không `update`/`delete` để bảo toàn lịch sử lần đầu và lần cao nhất.
  - 2 hàm SQL `SECURITY DEFINER` (`is_admin()`): `admin_lesson_listening_stats(p_lesson_id uuid)` và `admin_lessons_listening_overview()`.
- **API / server:**
  - `POST /api/listening-result`: nhận `{ slug, version }`, kiểm Origin + phiên + bài published, tính và trả `{ latest, first, best, totalAttempts, recentComparison, missedSentences }`.
  - Cập nhật `getLearnLesson()` (`src/features/player/data.ts`) và `getSystemLesson()` / `listSystemLessons()` (`src/features/admin/data.ts`).
- **UI:**
  - Người học: tab **Kết quả** trong `TestStep`, component `ListeningResultView` (trạng thái: chưa làm phần nào / đang có phần chưa tổng kết / đã có kết quả / lỗi mạng), khối **Câu ưu tiên từ bài test** trong `ShadowingStep`.
  - Admin: section **Kết quả bài nghe (số liệu gộp)** trên `/admin/lessons/system/[slug]` (3 thẻ số liệu + danh sách tối đa 3 câu hay bị nghe sót nhất) và cột **Điểm nghe TB** trên `/admin/lessons?group=system`.
- **Dịch vụ ngoài, biến môi trường:** Không thêm dịch vụ ngoài hay biến môi trường mới. Dùng Postgres local (`compose.yaml`) có sẵn.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Điểm nghe tổng = trung bình có trọng số: trắc nghiệm 25%, điền từ 25%, chép chính tả 30%, tóm tắt 20%; phần bỏ qua không tính | `computeWeightedListeningScore()` nhân từng điểm có mặt với trọng số và chia tổng trọng số các phần có mặt; phần `null` bị loại | Unit test `results.test.ts` (đủ 4 phần, bỏ 1–3 phần, bỏ hết 4 phần, làm tròn) + route test `listening-result/route.test.ts` |
| Hiện thống kê nhóm lỗi của bài này so với trung bình 5 bài gần nhất | `aggregateListeningErrors()` + `compareWithRecentLessons()` gom 5 nhóm lỗi và so với trung bình tối đa 5 bài khác gần nhất có `listening_test_result`; hiển thị rõ số lỗi bài này, trung bình 5 bài và xu hướng bằng icon + chữ | Unit test `results.test.ts` (0 bài trước, 2 bài trước, >5 bài chỉ lấy 5 bài gần nhất, loại bài hiện tại) + kiểm tra UI Playwright |
| Câu nghe sót được đánh dấu để ưu tiên trong bước shadowing | `extractMissedSentences()` chọn tối đa 5 câu từ MCQ/Điền từ/Chép chính tả, lưu vào `listening_test_result.missed_segment_ids`, truyền sang `ShadowingStep` hiện mục **Câu ưu tiên từ bài test** khi bấm **Sang shadowing** | Unit test `results.test.ts` (giới hạn 5 câu, xếp hạng theo mức độ sót, lọc `segmentId` hợp lệ) + kiểm tra UI Playwright |
| Làm lại bài test được; giữ cả lần đầu và lần cao nhất | Bấm **Làm lại bài test** mở vòng mới trong `TestStep`; `POST /api/listening-result` tạo `attempt_no + 1` không ghi đè dòng cũ; UI hiển thị rõ **Lần này**, **Lần đầu** (`attempt_no = 1`) và **Cao nhất** (`max(overall_score)`) | Unit test `results.test.ts` + route test `listening-result/route.test.ts` + pgTAP (không update/delete) + kiểm tra UI Playwright |
| Số liệu ở admin chỉ là số gộp; không hiện được kết quả của một người cụ thể ở trang này | RLS `listening_test_result` cấm admin đọc trực tiếp; Admin gọi `admin_lesson_listening_stats()` / `admin_lessons_listening_overview()` chỉ trả `learner_count`, `avg_score`, `top_missed` (tối đa 3 câu, không có `user_id`/email) | pgTAP test `15_listening_test_result.test.sql` (user A không đọc user B, non-admin gọi RPC bị `42501`, admin chỉ nhận số gộp) + unit test DAL admin + kiểm tra UI Playwright |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/listening-result` bằng phiên của mình kèm trường `score` giả hoặc `slug` bài draft/archived | Route bỏ qua mọi trường thừa / trả `400` với payload lạ, chỉ đọc bài `status = 'published'`, luôn tính điểm từ bảng `test_attempt`/`summary_attempt` của chính `user.id` | Route unit test `src/app/api/listening-result/route.test.ts` |
| Người dùng thường (không phải admin) gọi trực tiếp `admin_lesson_listening_stats` hoặc `admin_lessons_listening_overview`, hoặc User A đọc/ghi `listening_test_result` của User B | Postgres từ chối với mã `42501` (`forbidden`) / RLS chặn hoàn toàn; không rò rỉ dữ liệu | pgTAP `db/tests/15_listening_test_result.test.sql` |
| Người học bấm **Xem kết quả bài nghe** hai lần liên tiếp (double click) hoặc tải lại trang | Lần gọi thứ 2 không tạo dòng trùng lặp (`attempt_no` không tăng) mà trả nguyên kết quả vừa lưu; đồng thời xử lý race condition bằng `unique (user_id, lesson_id, attempt_no)` | Route unit test idempotency + kiểm tra khóa unique trong migration |
| Một người học làm lại cùng một bài 5 lần rồi xem thống kê Admin | Admin tính trung bình và top 3 câu nghe sót trên **mỗi người 1 bản ghi gần nhất** (`distinct on (user_id)`), nên `learner_count = 1` và một người không làm lệch thống kê của cả bài | pgTAP test với 1 người làm nhiều lần + nhiều người làm |
| Chế độ xem trước của Admin (`/admin/lessons/[slug]/preview`) mở tab **Kết quả** | Tính điểm và câu nghe sót hoàn toàn ở client từ dữ liệu làm thử trong phiên, không gọi `POST /api/listening-result`, không ghi DB | Kiểm tra `LessonFlow` / `TestStep` mode `preview` + Playwright |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Chênh lệch giữa `test_attempt` cũ (đã làm từ trước khi migration áp dụng) và `listening_test_result` | Lần tổng kết đầu tiên không có mốc `last_result.created_at` nên tự gom lần nộp mới nhất của từng phần cho bài đó — người học cũ nâng cấp lên vẫn xem được kết quả ngay |
| Bài học không có đủ 4 loại bài test (ví dụ bài chưa có Tóm tắt hoặc Chép chính tả) | UI chỉ hiện các phần bài có dữ liệu và đánh dấu phần chưa làm là `Bỏ qua`; công thức trọng số tự chia lại theo tổng trọng số các phần đã làm |
| `summary_attempt` lưu `score` nullable khi chấm lỗi | Truy vấn chỉ lấy `summary_attempt` có `score is not null` để tính điểm tóm tắt |

## 10. Chia bước lớn

1. **Migration DB + pgTAP + sinh types**: tạo `db/migrations/20261219073000_listening_test_result.sql`, `db/tests/15_listening_test_result.test.sql`, chạy `npm run db:reset`, `npm run db:test`, `npm run db:types`.
2. **Logic thuần `src/features/tests/results.ts` + unit test**: trọng số, nhóm lỗi + so sánh 5 bài gần nhất, xếp hạng tối đa 5 câu nghe sót, tóm tắt lần đầu / cao nhất / gần nhất.
3. **API `POST /api/listening-result` + DAL `getLearnLesson()` + unit test**: tổng kết trên server, idempotent, nạp trạng thái kết quả & câu ưu tiên shadowing khi mở trang học.
4. **UI Người học**: `ListeningResultView`, tích hợp tab **Kết quả** + **Làm lại bài test** vào `TestStep` và `LessonFlow`, hiển thị **Câu ưu tiên từ bài test** trong `ShadowingStep`, bổ sung copy trong `src/content/tests.ts`.
5. **Admin thống kê gộp**: cập nhật `src/features/admin/data.ts`, `src/app/admin/lessons/system/[slug]/page.tsx`, `src/features/admin/components/system-lesson-list.tsx`, `src/content/admin.ts` + unit test.
6. **Xác minh toàn diện**: `verify.mjs` (lint, typecheck, test, schema, build), `verify.mjs db`, và kiểm tra UI bằng Playwright (375 / 768 / 1280 px) cho cả Người học và Admin.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
