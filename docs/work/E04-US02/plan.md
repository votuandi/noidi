---
id: E04-US02
status: approved
updated: 2026-12-18
---

# Plan · E04-US02 · Điền từ vào chỗ trống

## 1. Hiểu story

Người học khi vào bước **Bài test** của một bài học có thể chọn phần **Điền từ** để xem toàn bộ transcript với 6–10 chỗ trống che đi những từ người Việt hay bỏ sót (âm cuối, từ đọc yếu, nối âm, số/tên riêng). Người học bấm vào từng câu để nghe lại câu đó (tối đa 3 lần mỗi câu trong lúc làm), gõ từ còn thiếu trực tiếp vào ô trong dòng (trên điện thoại 375 px, câu đang điền tự cuộn vào vùng nhìn thấy để bàn phím ảo không che), rồi bấm **Kiểm tra**. Hệ thống chấm ở server: chuẩn hóa hoa thường và dấu câu, chấp nhận mọi đáp án thay thế, cho trạng thái **gần đúng** (báo lỗi chính tả, không tính sai nghe) khi sai 1 ký tự ở từ dài trên 5 chữ cái (ngoại trừ trường hợp thiếu/sai đúng hậu tố âm cuối `-s`/`-ed` ở nhóm `final-s`/`final-ed`), lưu điểm tổng và thống kê theo nhóm lỗi vào `test_attempt` để trang tiến độ (`E07-US01`) tổng hợp, sau đó hiển thị đáp án, nhóm lỗi và bỏ giới hạn 3 lần nghe để đối chiếu. Admin trong tab **Bài test → Điền từ** có thể sửa vị trí chỗ trống, nhóm lỗi, danh sách đáp án chấp nhận và bấm **Làm thử điền từ** bằng chính component này ngay trên state đang sửa mà không lưu `test_attempt`.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | Bảng `public.test_attempt` có `type check (type in ('mcq', 'gap', 'dictation'))`, `answers jsonb`, `score numeric(5,2)`, RLS + pgTAP sẵn | Đã đủ schema cho `type = 'gap'`, không cần migration mới |
| `packages/lesson-schema/lesson.schema.json` | Đã định nghĩa `Gap` (`id, segmentId, wordStart, wordCount, answers, kind`) và `Tests.gaps` (`6..10` mục), `kind` gồm 6 giá trị `final-s \| final-ed \| weak-form \| linking \| number \| proper-noun` | Đã đủ schema, không cần sửa schema hay pipeline Python |
| `src/features/tests/components/test-step.tsx` | Thanh 4 phần bài test; hiện chỉ bật `mcq`, còn `gaps`, `dictation`, `summary` đang disabled (`Sắp có`) | Bật tab `gaps`, quản lý tab đang chọn (`mcq` / `gaps`) |
| `src/features/tests/mcq.ts` & `components/mcq-test.tsx` | Mẫu tách logic thuần + UI dùng chung (`mode: "learner" \| "preview"`) | Làm chuẩn kiến trúc cho `src/features/tests/gaps.ts` và `components/gap-test.tsx` |
| `src/app/api/test-attempt/route.ts` | Route POST kiểm Origin, phiên, giới hạn body, `status = 'published'`, ghim `content_version`, hiện mới xử lý `type: "mcq"` | Mở rộng nhận thêm `type: "gap"`, chấm ở server và ghi `test_attempt` với `type = 'gap'` |
| `src/features/player/data.ts` & `src/app/(app)/lesson/[slug]/learn/page.tsx` | `getLearnLesson` tải `lesson` + `mcq` cho trang học | Trích xuất thêm `gaps: GapPublicItem[]` (ẩn `answers` và `kind` trước khi nộp) |
| `src/features/listening/components/lesson-flow.tsx` | Điều phối `TestStep` và `submitMcq`, bắn `track("test_submitted", ...)` | Truyền `gaps` / `previewGaps` và callback `submitGaps` (bắn `test_submitted` với `type: "gap"` ở `mode="learner"`) |
| `src/features/vocab/use-clip-player.ts` | Hook phát 1 đoạn `[startMs, endMs]` và tự dừng đúng `endMs` | Tái sử dụng để phát từng câu khi người học bấm vào câu |
| `src/features/admin/components/tests-editor.tsx` | `GapsSection` hiện cho sửa `kind`, `answers`, nút Xóa; `McqSection` đã có nút **Làm thử** | Thêm chỉnh vị trí chỗ trống (`segmentId`, `wordStart`, `wordCount`) và nút **Làm thử điền từ** dùng `GapTest mode="preview"` |
| `src/features/admin/data.ts` & `src/app/admin/lessons/[slug]/preview/page.tsx` | `getPreviewLesson` tải `previewMcq` từ local hoặc DB | Tải thêm `previewGaps: GapFullItem[]` để tab Điền từ hoạt động trong Xem trước |
| `src/lib/analytics/catalog.ts` | `TEST_TYPES` đã có `"gap"` trong `test_submitted` | Dùng luôn không cần sửa catalog |
| `pipeline/src/noidi_pipeline/lesson/tests_workflow.py` | `tests-save` đã validate & lưu `segmentId`, `wordStart`, `wordCount`, `kind`, `answers` | Không cần sửa pipeline Python |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Cách tính điểm cho trạng thái "gần đúng" (sai 1 ký tự ở từ > 5 chữ cái), đặc biệt khi thiếu đúng âm cuối `-s`/`-ed` | Tính đúng nghe (1 điểm trong `score` và nhóm lỗi), lưu rõ `status: "near"` và báo lỗi chính tả; ngoại lệ: nếu `kind` là `final-s` hoặc `final-ed` và người học chỉ thiếu/sai đúng hậu tố `-s`/`-es`/`-ed`/`-d` ở cuối thì vẫn tính **sai nghe** (`wrong`) | Bạn |
| 2 | Nút Kiểm tra khi còn ô trống và giới hạn 3 lần nghe sau khi nộp | Cho phép nộp kể cả khi còn ô trống (ô trống tính là `wrong`); sau khi đã nộp thì bỏ giới hạn 3 lần nghe để người học nghe lại đối chiếu | Bạn |
| 3 | Cách hiển thị transcript trong bài Điền từ | Hiện toàn bộ transcript của bài để giữ ngữ cảnh; các câu có chỗ trống thay cụm từ tương ứng bằng ô nhập ngay trong dòng; mọi câu đều bấm nghe được (tối đa 3 lần mỗi câu trước khi nộp) | Bạn |
| 4 | Sửa chỗ trống trong Admin tab Bài test (`GapsSection`) | Thêm nút **Làm thử điền từ** (chạy `GapTest mode="preview"` đọc trực tiếp `edits.gaps`) và cho sửa luôn vị trí chỗ trống (`segmentId`, `wordStart`, `wordCount` 1–4 từ) ngay trong `GapsSection` | Bạn |
| 5 | Ánh xạ 6 giá trị `kind` trong schema sang 4 nhóm lỗi nghe của AC và `E07-US01` | Giữ nguyên 6 `kind` trong schema; ánh xạ sang 4 nhóm (`final-sound`: `final-s` + `final-ed`; `weak-form`: `weak-form`; `linking`: `linking`; `number-name`: `number` + `proper-noun`); lưu cả `kind`, `group` từng chỗ trống và `byGroup` tổng hợp trong `test_attempt.answers` | Suy ra từ `lesson.schema.json` và AC `E04-US02` / `E07-US01` |

## 4. Phạm vi

**Trong phạm vi:**

- Tạo logic thuần `src/features/tests/gaps.ts`:
  - Trích xuất `publicGapsFrom()` (ẩn `answers`, `kind` trước khi nộp) và `fullGapsFrom()` (đầy đủ cho server và preview/admin).
  - Chuẩn hóa chuỗi (lowercase, bỏ dấu câu trừ dấu nháy đơn trong từ viết tắt như `don't` nếu cần đối chiếu hoặc chuẩn hóa thống nhất, gộp khoảng trắng), so sánh với mọi đáp án trong `answers`.
  - Thuật toán phát hiện "gần đúng" (Damerau–Levenshtein = 1) áp dụng cho đáp án có độ dài chữ cái > 5; ngoại lệ chặn hạ lỗi với `final-s`/`final-ed` khi thiếu/thừa đúng hậu tố âm cuối (`-s`/`-es`/`-ed`/`-d`).
  - Ánh xạ `kind` → 4 nhóm lỗi (`final-sound`, `weak-form`, `linking`, `number-name`), tính `score` (0..100, làm tròn 2 chữ số thập phân; `correct` và `near` đều tính đúng nghe) và thống kê `byGroup`.
  - Parser chặt cho body `POST /api/test-attempt` với `type: "gap"`.
- Tạo component dùng chung `src/features/tests/components/gap-test.tsx`:
  - Hiển thị toàn bộ transcript, nhúng ô nhập trực tiếp vào đúng vị trí `[wordStart, wordStart + wordCount)` của từng câu (hỗ trợ nhiều chỗ trống trong cùng một câu, xử lý an toàn khi `wordStart`/`wordCount` vượt biên ở bản nháp admin).
  - Nút nghe từng câu dùng `useClipPlayer`, đếm số lần nghe mỗi câu tối đa 3 lần (hiện bộ đếm `0/3`, `1/3`…; đủ 3 lần thì vô hiệu hóa nút nghe câu đó trước khi nộp; sau khi nộp mở lại nghe thoải mái).
  - Xử lý điện thoại 375 px: khi focus vào ô điền từ, cuộn câu đang điền lên vùng trên/giữa viewport (có lắng nghe `visualViewport` resize + `scroll-margin` và khoảng đệm đáy linh hoạt) để bàn phím ảo không che câu đang điền.
  - Kết quả sau khi bấm **Kiểm tra**: thẻ tóm tắt điểm + phân rã theo 4 nhóm lỗi, từng chỗ trống hiện trạng thái Đúng (`good`) / Gần đúng – lỗi chính tả (`warn`) / Chưa đúng (`bad`) kèm icon + nhãn chữ, đáp án chuẩn, nhóm lỗi, và nút **Làm lại**.
- Mở tab **Điền từ** trong `TestStep` (`src/features/tests/components/test-step.tsx`) và nối vào `LessonFlow`, `getLearnLesson`, `learn/page.tsx`, `getPreviewLesson`, `preview/page.tsx`.
- Mở rộng `POST /api/test-attempt` nhận `type: "gap"`, chấm ở server theo `content_version` đã ghim, lưu `public.test_attempt` (`type = 'gap'`), không nhận điểm từ client.
- Nâng cấp `GapsSection` trong `src/features/admin/components/tests-editor.tsx`: cho sửa `segmentId`, `wordStart`, `wordCount` (1–4 từ) kèm xem trước phần chữ được đánh dấu, giữ sửa `kind` và `answers`, và thêm nút **Làm thử điền từ** mở `GapTest mode="preview"` dùng audio local + state `edits.gaps` hiện tại (không lưu kết quả).
- Cập nhật chuỗi giao diện tiếng Việt trong `src/content/tests.ts` và `src/content/admin.ts`.
- Unit test (Vitest) cho `gaps.ts`, route test cho `POST /api/test-attempt` (`type: "gap"`), và kiểm tra UI bằng Playwright ở 375 / 768 / 1280 px.

**Ngoài phạm vi:**

- Phần Chép chính tả (`E04-US03`), Tóm tắt (`E04-US04`), Kết quả bài nghe tổng hợp (`E04-US05`) và Trang tiến độ (`E07-US01`).
- Thêm migration DB, sửa `lesson.schema.json`, hay sửa pipeline Python (schema và `tests-save` hiện đã hỗ trợ đủ).
- Thêm nút tạo chỗ trống mới hoàn toàn từ đầu trong `TestsEditor` (giữ hành vi hiện có: sửa/xóa chỗ trống đã sinh và sinh lại bằng LLM).

**Anti-goal:** Chấm sai nghe thành "gần đúng" khi người học bỏ sót đúng âm cuối `-s`/`-ed`, để lộ danh sách đáp án thay thế ở payload người học, hoặc để bàn phím điện thoại che mất câu đang điền khiến người học gõ mù.

## 5. Giải pháp

1. **Logic thuần và chấm điểm (`src/features/tests/gaps.ts`)**:
   - **Chuẩn hóa (`normalizeGapText`)**: chuyển chữ thường, chuẩn hóa nháy cong thành nháy thẳng, bỏ dấu câu ở biên và dấu câu ngăn cách (như `. , ! ? ; : " ( ) —`), giữ chữ cái/số và dấu nháy trong từ (như `don't` / `o'clock`), gộp nhiều khoảng trắng thành 1. Nếu chuỗi rỗng → `wrong`.
   - **Khớp chính xác**: so sánh `normalizeGapText(input)` với từng phần tử đã chuẩn hóa trong `gap.answers` → nếu trùng thì `status: "correct"`.
   - **Khớp gần đúng (`status: "near"`)**: xét từng đáp án chuẩn trong `gap.answers`:
     - Đếm số chữ cái Unicode/ASCII (`[a-z]`): phải **> 5 chữ cái** (`letterCount > 5`) mới xét gần đúng. (Với cụm nhiều từ, tổng chữ cái hoặc từ sai phải > 5 chữ cái — cụ thể: nếu 1 từ thì độ dài chữ cái của từ > 5 và khoảng cách Damerau–Levenshtein = 1; nếu cụm 2–4 từ thì có đúng 1 từ khác nhau, các từ còn lại khớp chính xác, từ khác nhau có > 5 chữ cái và Damerau–Levenshtein = 1).
     - **Ngoại lệ âm cuối**: nếu `gap.kind === "final-s"` và cặp `(input, answer)` chỉ chênh nhau đúng hậu tố `-s` hoặc `-es` ở cuối từ (ví dụ `project` vs `projects`, `updates` vs `update`), hoặc `gap.kind === "final-ed"` và chỉ chênh nhau đúng hậu tố `-d` hoặc `-ed` ở cuối từ (ví dụ `decide` vs `decided`, `work` vs `worked`), thì **không** tính `near` mà giữ `wrong` (vì đó là lỗi nghe âm cuối, không phải lỗi chính tả).
   - **Tính điểm & nhóm lỗi**:
     - `heardCorrect = status === "correct" || status === "near"`.
     - `score = total === 0 ? 0 : Math.round((heardCorrectCount / total) * 10000) / 100`.
     - Gom nhóm `byGroup` theo 4 khóa ổn định: `"final-sound"`, `"weak-form"`, `"linking"`, `"number-name"`, mỗi nhóm lưu `{ correct, near, wrong, total, accuracy }` (`accuracy` là tỷ lệ `(correct + near) / total * 100` làm tròn 2 chữ số) để `E07-US01` truy vấn JSONB trực tiếp mà không cần giải mã lại bài học.
2. **UI dùng chung (`src/features/tests/components/gap-test.tsx`)**:
   - Nhận `segments` (gồm `id, speaker, text, words, startMs, endMs`), `speakers`, `gaps: GapPublicItem[]`, `audioUrl`, `mode: "learner" | "preview"`, `onSubmit`.
   - Chia từng `segment.words` thành các mảnh `text` và `gap` theo `[wordStart, wordStart + wordCount)`. Chỗ trống render bằng `<input type="text" lang="en" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />` có độ rộng co giãn hợp lý (`min-w-24`, tự mở rộng theo nội dung), nhãn `aria-label` rõ số thứ tự câu & chỗ trống.
   - Mỗi câu có nút nghe (`min-h-11`, icon loa + trạng thái đang phát + bộ đếm `x/3` trước khi nộp). Khi `playCount[segmentId] >= 3` và chưa nộp, nút bị disable kèm nhãn "Đã hết 3 lượt nghe". Lưu ý: bấm dừng giữa chừng không tính thêm lượt; chỉ tăng lượt khi bắt đầu phát câu đó (nếu audio lỗi không phát được thì không trừ lượt hoặc thông báo lỗi).
   - **Không bị bàn phím che trên 375 px**: bọc vùng làm bài với `pb-[45vh]` (chỉ trên mobile `sm:pb-0` khi đang nhập hoặc luôn đủ khoảng cuộn dưới) và gắn `onFocus` lên từng ô input gọi `scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" })` kết hợp lắng nghe `window.visualViewport?.addEventListener("resize", ...)` để cuộn lại câu đang focus ngay khi bàn phím ảo bật lên.
   - Sau khi bấm **Kiểm tra**: hiện tóm tắt điểm + bảng 4 nhóm lỗi có trong bài (nhãn tiếng Việt + tỷ lệ đúng), từng chỗ trống hiện trạng thái ngay cạnh hoặc dưới câu (kèm icon + nhãn `Đúng` / `Gần đúng · Lỗi chính tả` / `Chưa đúng`, đáp án chấp nhận, thẻ nhóm lỗi), mở khóa nghe lại không giới hạn, và nút **Làm lại** (reset ô nhập, bộ đếm nghe và kết quả).
3. **API (`POST /api/test-attempt`)**:
   - Giữ nguyên cấu trúc bảo vệ hiện có (Origin, phiên, `readLimited` tăng lên `8192` byte vì bài điền từ 10 ô tối đa 120 ký tự/ô có thể > 4096 byte, vẫn đủ nhỏ chống DoS).
   - Phân nhánh theo `type: "mcq" | "gap"`. Với `"gap"`: đọc `fullGapsFrom(content.payload)`, kiểm tra mọi key trong `body.answers` khớp đúng tập `gap.id` của bài (cho phép chuỗi rỗng `""`, cắt giới hạn mỗi chuỗi ≤ 120 ký tự), chấm bằng `gradeGaps()`, lưu `test_attempt` với `type = 'gap'` và `answers = { version, items, byGroup }`, trả `200` JSON (`Cache-Control: no-store`).

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tách route riêng `/api/gap-attempt` | `POST /api/test-attempt` đã có sẵn đầy đủ kiểm tra Origin, phiên, `content_version` và ghi bảng `test_attempt`; mở rộng discriminated union `type: "mcq" \| "gap"` tránh trùng lặp logic bảo mật |
| Dùng bảng mới cho điểm theo nhóm lỗi | `test_attempt.answers` đã là `jsonb` và `E04-US02` không cần migration; lưu sẵn `byGroup` + `items[].group` trong `answers` vừa nguyên tử theo từng lần làm vừa dễ tổng hợp ở `E07-US01` |
| Chỉ hiển thị các câu có chỗ trống thay vì cả transcript | Mất ngữ cảnh hội thoại khi nghe và không khớp User journey ("Thấy transcript với 6–10 chỗ trống") |
| Dùng Levenshtein = 1 cho mọi từ > 5 chữ cái không có ngoại lệ `final-s`/`final-ed` | Làm người học bỏ sót đúng âm cuối `-s`/`-ed` (mục tiêu chính của bài) vẫn được tính đúng |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Dùng nguyên `public.test_attempt` (`type = 'gap'`).
  - Cấu trúc `answers` (JSONB):
    ```ts
    {
      version: number,
      items: Array<{
        id: string,
        segmentId: string,
        kind: GapKind,
        group: GapErrorGroup,
        input: string,
        status: "correct" | "near" | "wrong",
      }>,
      byGroup: Record<GapErrorGroup, { correct: number; near: number; wrong: number; total: number; accuracy: number }>,
    }
    ```
    (Chỉ lưu các nhóm có `total > 0` trong `byGroup` hoặc đủ 4 nhóm — lưu các nhóm xuất hiện trong bài để không làm méo trung bình ở `E07-US01`).
- **API / server:**
  - `POST /api/test-attempt`: nhận thêm `{ type: "gap", slug, version, answers: Record<string, string> }`.
  - Trả về `{ score, correctCount, nearCount, wrongCount, totalCount, byGroup, results: Array<{ id, segmentId, kind, group, input, status, acceptedAnswers, canonicalAnswer }> }`.
- **UI:**
  - **Người học (`/lesson/[slug]/learn`, bước Bài test → tab Điền từ):**
    - `TestStep`: bật cả `Trắc nghiệm` và `Điền từ` (chuyển tab qua state, giữ `Chép chính tả` và `Tóm tắt` ở trạng thái `Sắp có`).
    - `GapTest`: thanh hướng dẫn (giải thích bấm câu để nghe tối đa 3 lần, gõ từ thiếu), danh sách câu transcript có tên người nói, nút nghe từng câu với bộ đếm `0/3`, ô nhập trong dòng, nút **Kiểm tra** (kèm bộ đếm `Đã điền x/y chỗ trống`), khu vực kết quả gồm điểm tổng, tóm tắt theo nhóm lỗi, đánh dấu từng chỗ trống (đúng / gần đúng báo lỗi chính tả / sai hiện đáp án + nhóm lỗi), và nút **Làm lại**.
  - **Admin tab Bài test (`/admin/lessons/[slug]/tests`):**
    - `GapsSection`: thêm nút **Làm thử điền từ** / **Đóng làm thử** ở tiêu đề mục; khi mở, hiển thị `GapTest mode="preview"` đọc trực tiếp `edits.gaps` + `segments` + `audioUrl` local (nhãn rõ "Chế độ làm thử — không lưu kết quả").
    - Trong mỗi thẻ chỗ trống của `GapsSection`: thêm chọn **Câu** (`SegmentSelect`), **Từ bắt đầu** (`wordStart`), **Số từ** (`wordCount`: 1–4), tự kẹp `wordStart` hợp lệ khi đổi câu, cập nhật ngay phần chữ tô vàng (`<mark>`) và gợi ý đồng bộ đáp án đầu nếu admin muốn.
  - **Admin Xem trước (`/admin/lessons/[slug]/preview`):**
    - `LessonFlow mode="preview"` truyền `gaps` + `previewGaps` để tab **Điền từ** dùng được ngay trong Xem trước (chấm cục bộ, không ghi `test_attempt`).
- **Dịch vụ ngoài, biến môi trường:** Không thêm mới. Tái sử dụng `track("test_submitted", { lesson_slug, lesson_version, type: "gap", score })` ở `mode="learner"`.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| So sánh không phân biệt hoa thường, bỏ qua dấu câu; chấp nhận mọi đáp án trong danh sách thay thế | `normalizeGapText()` chuẩn hóa chữ thường, bỏ dấu câu và khoảng trắng thừa; khớp với mọi phần tử trong `gap.answers` | Unit test (`gaps.test.ts`: hoa/thường, dấu chấm/phẩy/chấm hỏi, nhiều đáp án thay thế) + Playwright (Admin thêm đáp án mới → Làm thử gõ đáp án đó tính đúng) |
| Sai một ký tự với từ dài trên 5 chữ cái được tính "gần đúng" và báo lỗi chính tả, không tính sai nghe | `isNearMatch()` dùng Damerau–Levenshtein = 1 với từ > 5 chữ cái, trừ ngoại lệ thiếu/sai đúng hậu tố `-s`/`-ed` ở `final-s`/`final-ed`; tính 1 điểm nghe, hiển thị badge vàng "Gần đúng · Lỗi chính tả" + đáp án chuẩn | Unit test (`gaps.test.ts`: từ 5 chữ cái sai 1 ký tự → `wrong`; từ 6+ chữ cái sai 1 ký tự → `near`; `final-s` `project` vs `projects` → `wrong`; `final-ed` `decide` vs `decided` → `wrong`; `score` tính `near` là đúng nghe) + Playwright |
| Mỗi chỗ trống gắn nhóm lỗi: âm cuối, từ đọc yếu, nối âm, số/tên riêng | Ánh xạ 6 `kind` sang 4 nhóm lỗi hiển thị nhãn tiếng Việt rõ ràng sau khi kiểm tra và trên thẻ tóm tắt | Unit test (`gapErrorGroup()` cho đủ 6 `kind`) + Playwright kiểm tra hiển thị nhóm lỗi ở chỗ sai |
| Lưu điểm theo nhóm lỗi để trang tiến độ (`E07-US01`) tổng hợp | `POST /api/test-attempt` (`type: "gap"`) lưu `test_attempt` với `score` và `answers.byGroup` + `answers.items[].group` ở server; chế độ làm thử admin không gọi API | Route test (`src/app/api/test-attempt/route.test.ts`: kiểm tra `type = 'gap'`, `answers.byGroup`, `score` tính ở server) + Playwright kiểm tra không có request `/api/test-attempt` khi admin Làm thử |
| Trên điện thoại, bàn phím không che câu đang điền | Khi focus ô điền từ: `scrollIntoView({ block: "center" })` + lắng nghe `visualViewport` resize + khoảng đệm đáy đủ rộng trên màn hình nhỏ (`375 px`) | Playwright ở viewport 375 px (mô phỏng co chiều cao viewport khi focus input, kiểm tra bounding box của câu đang điền nằm trong vùng hiển thị phía trên bàn phím) |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/test-attempt` (`type: "gap"`) bằng phiên của mình kèm trường `score: 100`, `byGroup` giả, thiếu/thừa `gap.id`, chuỗi đáp án quá dài, hoặc slug bài nháp | Parser chặt từ chối trường thừa / sai kiểu / chuỗi > 120 ký tự (400), kiểm `status = 'published'` (404 cho bài draft), tính `score` và `byGroup` 100% ở server theo `content_version` đã ghim | Route test trong `src/app/api/test-attempt/route.test.ts` |
| Lộ danh sách đáp án thay thế (`answers`) hoặc `kind` trong props gửi xuống trang học người học trước khi nộp | `publicGapsFrom()` chỉ trả `{ id, segmentId, wordStart, wordCount }`, tuyệt đối không có `answers` hay `kind` | Unit test cho `publicGapsFrom()` kiểm tra khóa đối tượng đầu ra |
| Chỗ trống nhóm `final-s`/`final-ed` có từ dài > 5 chữ cái (ví dụ `projects`, `decided`) bị người học gõ thiếu đúng âm cuối (`project`, `decide`) | Không được nới lỏng thành `near`; phải chấm `wrong` để phản ánh đúng lỗi nghe âm cuối | Unit test chuyên biệt trong `gaps.test.ts` |
| Admin sửa `segmentId`/`wordStart`/`wordCount` hoặc thêm đáp án chấp nhận trong `TestsEditor` rồi bấm **Làm thử điền từ** ngay khi chưa Lưu | Panel Làm thử đọc `edits.gaps` hiện tại, không crash nếu `wordStart + wordCount` vượt độ dài câu, chấm đúng đáp án vừa thêm, không gọi `/api/test-attempt` và không gọi `track()` | Unit test (chỗ trống vượt biên / chồng lấp) + Playwright tại `/admin/lessons/[slug]/tests` |
| Người học bấm nghe câu quá 3 lần trước khi nộp, hoặc bấm liên tục nhiều câu, hoặc chuyển tab Trắc nghiệm ↔ Điền từ khi audio đang phát | Khóa nút nghe ở câu đã nghe đủ 3 lần trước khi nộp; mở lại sau khi nộp; dừng audio đang phát khi chuyển câu, chuyển tab hoặc unmount (không rò rỉ `rAF`) | Unit test + kiểm tra tương tác trong Playwright |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Hai chỗ trống trong cùng một câu chồng lấp chỉ số từ (do admin chỉnh tay trong `TestsEditor`) | Trong hàm chia mảnh câu (`buildSegmentRuns`), sắp xếp theo `wordStart`, kẹp biên `[0, words.length]` và bỏ qua phần chồng lấp một cách an toàn thay vì crash hoặc lặp từ |
| Dấu câu dính vào từ trong `segment.words` (ví dụ `words[i].t = "projects,"`) làm che mất cả dấu câu hoặc khó đối chiếu | Khi hiển thị ô input, tách giữ dấu câu đầu/cuối từ (nếu có) ra ngoài ô input để người học chỉ cần gõ phần từ, và `normalizeGapText` luôn bỏ dấu câu khi chấm |
| Hành vi `visualViewport` khác nhau giữa iOS Safari và Chrome Android | Kết hợp cả `scroll-margin-block`, khoảng đệm đáy `pb-[45vh]` trên màn hình nhỏ, `scrollIntoView({ block: "center" })` khi focus và listener `visualViewport` resize (kèm kiểm tra `typeof window.visualViewport !== "undefined"`) |

## 10. Chia bước lớn

1. Viết logic thuần `src/features/tests/gaps.ts` + bộ unit test `src/features/tests/gaps.test.ts` (chuẩn hóa, khớp chính xác, gần đúng + ngoại lệ âm cuối, nhóm lỗi, `publicGapsFrom`/`fullGapsFrom`, chia mảnh câu, parser body API).
2. Mở rộng `POST /api/test-attempt` (`src/app/api/test-attempt/route.ts`) và `route.test.ts` để hỗ trợ `type: "gap"`.
3. Cập nhật chuỗi giao diện tiếng Việt (`src/content/tests.ts`, `src/content/admin.ts`) và tạo component dùng chung `src/features/tests/components/gap-test.tsx`.
4. Mở tab **Điền từ** trong `TestStep`, nối dữ liệu ở `getLearnLesson`, `learn/page.tsx`, `getPreviewLesson`, `preview/page.tsx`, và `LessonFlow`.
5. Nâng cấp `GapsSection` trong `src/features/admin/components/tests-editor.tsx` (chỉnh `segmentId`/`wordStart`/`wordCount` + nút **Làm thử điền từ**).
6. Chạy xác minh toàn bộ (`verify.mjs`) và kiểm tra UI bằng Playwright ở 375 / 768 / 1280 px (cả phía người học và Admin Làm thử).

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (cả Người học và Admin)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có sẵn, không thêm mới
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
