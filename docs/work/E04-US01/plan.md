---
id: E04-US01
status: approved
updated: 2026-12-11
---

# Plan · E04-US01 · Trắc nghiệm có phát lại đoạn chứa đáp án

## 1. Hiểu story

Người học sau khi hoàn thành (hoặc bỏ qua sang) bước **Bài test** trong một bài học sẽ làm phần **Trắc nghiệm** gồm 3–5 câu (ý chính, chi tiết, suy luận). Thứ tự 4 phương án được xáo trộn mỗi lần làm; mặc định không cho nghe lại audio trong lúc làm, nhưng người học có thể bật tùy chọn **Chế độ luyện** để mở trình phát audio không phụ đề. Sau khi nộp, hệ thống chấm điểm ở server, lưu `test_attempt`, hiển thị đúng/sai kèm giải thích ngắn bằng tiếng Việt và nút **Nghe lại đoạn này** phát đúng câu bằng chứng kèm phụ đề tiếng Anh + bản dịch tiếng Việt. Admin dùng chính component trắc nghiệm này trong tab **Bài test → Làm thử** (đọc trực tiếp state đang sửa trong form) và trang **Xem trước** để kiểm tra ngay mà không ghi `test_attempt`.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | Bảng `public.test_attempt` (`id, user_id, lesson_id, type, answers jsonb, score numeric(5,2), created_at`), RLS theo `user_id = auth.uid()` và pgTAP ở `db/tests/02_user_data.test.sql` | Đã đủ schema, không cần migration mới; ghi bản ghi `type = 'mcq'` qua `withUser` |
| `packages/lesson-schema/lesson.schema.json` | Định nghĩa `Mcq` (`id, kind, question, options[4], answer, segmentId, startMs, endMs`), chưa có `explanation` | Thêm trường tùy chọn `explanation?: NonEmptyText`, chạy `npm run schema:generate`, thêm fixture |
| `pipeline/src/noidi_pipeline/lesson/` | `data/tests.schema.json`, `prompts/tests.md`, `tests_workflow.py`, `package.py` xử lý sinh/lưu/đóng gói MCQ | Cho phép `explanation` tùy chọn khi sinh, lưu `tests-save` và đóng gói `package.py` |
| `src/features/listening/passes.ts` & `components/lesson-flow.tsx` | `LessonFlow` đang render `<SoonStep step="test" />`; `stepStates` đặt `test.status = "soon"` | Mở bước `test` hoạt động, truyền dữ liệu MCQ (không kèm đáp án cho learner) vào khung Bài test |
| `src/features/player/data.ts` & `src/app/(app)/lesson/[slug]/learn/page.tsx` | `getLearnLesson` đọc `lesson_content.payload` theo phiên bản đã ghim (`content_version`) | Trích xuất danh sách câu MCQ an toàn (ẩn `answer`, `segmentId`, `startMs`, `endMs`, `explanation` trước khi nộp) |
| `src/features/vocab/use-clip-player.ts` | Hook `useClipPlayer(audioRef)` phát một khoảng `{ startMs, endMs }` và tự dừng đúng `endMs` | Tái sử dụng trực tiếp để phát đoạn bằng chứng (tách hoặc dùng chung) |
| `src/features/admin/data.ts` & `src/app/admin/lessons/[slug]/tests/page.tsx` | `getTestsTab` tải `tests.json` và `audio/transcript.json`; `TestsEditor` sửa 5 phần bài test | Tải thêm `annotations.json` + `audioUrl` local, thêm ô sửa `explanation` và nút **Làm thử** đọc từ `edits.mcq` |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | `getPreviewLesson` render `LessonFlow mode="preview"` | Truyền MCQ đầy đủ cho chế độ preview để bước **Bài test** dùng được ngay trong Xem trước |
| `src/app/api/listen-pass/route.ts` | Mẫu route POST kiểm Origin + phiên + giới hạn kích thước body + `withUser` + ghim `content_version` | Làm mẫu chuẩn cho `POST /api/test-attempt` |
| `src/lib/analytics/catalog.ts` | Đã có sự kiện `test_submitted` (`lesson_slug`, `lesson_version`, `type: "mcq"`, `score`) | Gửi `track("test_submitted", ...)` sau khi người học nộp thành công |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Xử lý AC "giải thích ngắn bằng tiếng Việt" khi schema/tests hiện chưa có `explanation` | Thêm trường `explanation` tùy chọn vào `lesson.schema.json`, pipeline và `TestsEditor`; bài cũ không có `explanation` fallback về bản dịch tiếng Việt của câu bằng chứng (`segment.vi`) | Bạn |
| 2 | Hành vi khi bật "Chế độ luyện" trong lúc làm trắc nghiệm | Hiện trình phát audio bài học (không phụ đề) phía trên bài trắc nghiệm; vẫn cho nộp và lưu `test_attempt` kèm `practiceMode: true` trong `answers` | Bạn |
| 3 | Vị trí và nguồn dữ liệu nút "Làm thử" trong Admin tab Bài test | Đặt ngay trong mục Trắc nghiệm của `TestsEditor`, đọc trực tiếp state đang sửa (`edits.mcq`) để admin sửa xong thử ngay không cần lưu/reload | Bạn |
| 4 | Tổ chức bước Bài test trong `LessonFlow` | Bỏ nhãn "Sắp có" ở bước `test`; hiển thị thanh 4 phần (Trắc nghiệm dùng ngay; Điền từ, Chép chính tả, Tóm tắt hiện "Sắp có"); nộp xong cho phép làm lại, mỗi lần nộp lưu 1 dòng `test_attempt` mới | Bạn |
| 5 | Bảo mật đáp án trước khi nộp ở phía người học | Không gửi `answer`, `segmentId`, `startMs`, `endMs`, `explanation` trong props ban đầu của trang học; server chấm tại `POST /api/test-attempt` và chỉ trả về chi tiết chấm + bằng chứng sau khi nộp | Suy ra từ `docs/context/architecture.md` và `listen-pass/route.ts` |

## 4. Phạm vi

**Trong phạm vi:**

- Thêm trường `explanation` tùy chọn cho MCQ trong `lesson.schema.json` (kèm `npm run schema:generate` + fixture), pipeline Python (`tests.schema.json`, `prompts/tests.md`, `tests_workflow.py`, `package.py`) và ô sửa trong `TestsEditor`.
- Tạo feature `src/features/tests/` với logic thuần (`mcq.ts`: xáo trộn Fisher–Yates, ánh xạ chỉ số phương án gốc, chấm điểm, chuẩn hóa body API) và component dùng chung `McqTest` + khung `TestStep` (thanh 4 phần bài test).
- Route `POST /api/test-attempt`: kiểm Origin, phiên, giới hạn body, bài đã xuất bản, ghim `content_version`, chấm điểm MCQ ở server (không nhận điểm từ client), ghi `public.test_attempt`, trả kết quả từng câu (đáp án đúng, giải thích tiếng Việt hoặc fallback `segment.vi`, `segmentId`, `startMs`, `endMs`, `text`, `vi`).
- Mở bước **Bài test** trong `LessonFlow` cho cả `mode="learner"` và `mode="preview"`; bắn sự kiện `test_submitted` chỉ ở `mode="learner"`.
- Tích hợp nút **Làm thử** (chuyển/mở panel `McqTest` chế độ `try`, không gọi API, không ghi `test_attempt`, không bắn analytics) trong mục Trắc nghiệm của Admin tab **Bài test** (`/admin/lessons/[slug]/tests`), dùng audio local và câu bằng chứng từ `transcript.json` + `annotations.json`.
- Unit test (Vitest + pytest), integration/route test cho `POST /api/test-attempt`, và kiểm tra UI Playwright ở 375 / 768 / 1280 px.

**Ngoài phạm vi:**

- Làm phần Điền từ (E04-US02), Chép chính tả (E04-US03), Tóm tắt (E04-US04) và màn hình Kết quả bài nghe tổng hợp (E04-US05).
- Thêm migration DB hay thay đổi cột bảng `test_attempt` (dùng nguyên bảng hiện có).
- Thêm tính năng thêm/xóa câu trắc nghiệm mới ngoài những gì `TestsEditor` đã có.

**Anti-goal:** Để lộ đáp án hoặc cho client tự gửi điểm lên server, hoặc nút "Nghe lại đoạn này" phát lệch câu bằng chứng / không dừng ở cuối câu khiến việc nghe lại câu sai trở nên vô nghĩa.

## 5. Giải pháp

Tách rõ hai lớp trong `src/features/tests/`:
1. **Logic thuần (`mcq.ts`)**: trích xuất `McqPublicQuestion` (ẩn đáp án) cho người học và `McqFullQuestion` (đủ đáp án + bằng chứng) cho chế độ làm thử/xem trước; xáo trộn thứ tự 4 phương án bằng Fisher–Yates tạo mảng ánh xạ `order: [number, number, number, number]` (vị trí hiển thị → chỉ số gốc) mỗi lần bắt đầu/làm lại; chấm điểm ở server theo chỉ số gốc (`score = Math.round((correct / total) * 10000) / 100`); parser chặt cho body `POST /api/test-attempt`.
2. **UI dùng chung (`McqTest`)**: nhận `questions`, `audioUrl`, `durationMs`, `mode: "learner" | "preview"`, và callback `onSubmit` (learner gọi `POST /api/test-attempt`, preview/admin chấm cục bộ). Khi chưa nộp: không hiện trình phát audio trừ khi người học bật công tắc **Chế độ luyện** (hiện trình phát gọn không phụ đề: phát/tạm dừng, tua tiến độ, tốc độ). Sau khi nộp: hiện điểm + số câu đúng, đánh dấu từng câu đúng/sai kèm icon + nhãn chữ (không chỉ màu), hiển thị giải thích tiếng Việt (`explanation` hoặc fallback bản dịch `segment.vi`), câu tiếng Anh bằng chứng (`lang="en"`), bản dịch tiếng Việt, nút **Nghe lại đoạn này** dùng `useClipPlayer` phát đúng `[startMs, endMs]` (và tắt chế độ luyện / dừng audio khi chuyển trạng thái), cùng nút **Làm lại** tạo lượt xáo trộn mới.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Gửi sẵn `answer` xuống client cho người học rồi chấm ở trình duyệt | Client xem được đáp án trong RSC payload/Network và có thể giả mạo `score` khi lưu `test_attempt`, vi phạm quy tắc chấm điểm ở server trong `architecture.md` |
| Bắt buộc `explanation` trong `lesson.schema.json` và sửa toàn bộ dữ liệu cũ | Phá tương thích với các gói bài/fixture đã tồn tại; làm tùy chọn + fallback `segment.vi` vừa tương thích ngược vừa cho phép nội dung mới giải thích sâu hơn |
| Dùng nguyên `LessonPlayer` (có `Captions` và `localStorage` vị trí) cho chế độ luyện | Quá nặng, có nút bật phụ đề (vi phạm mục tiêu luyện nghe không phụ đề) và có thể ghi đè tiến độ nghe |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Dùng nguyên bảng `public.test_attempt` hiện có (`type = 'mcq'`).
  - Cột `answers` (JSONB) lưu cấu trúc có phiên bản:
    `{ version: number, practiceMode: boolean, items: [{ id: string, selected: number, correct: boolean, segmentId: string }] }`
    — lưu sẵn `segmentId` và `correct` để E04-US05 dễ tổng hợp "Câu bạn nghe sót" mà không cần join lại JSON cũ.
  - `lesson.schema.json`: `Mcq.properties.explanation` (tùy chọn, `$ref: "#/definitions/NonEmptyText"`).
- **API / server:**
  - `POST /api/test-attempt`:
    - Kiểm `Origin === resolveAppOrigin(...)` (403), `getCurrentUser()` (401), `readLimited(request, 4096)` (413), parse & validate body `{ type: "mcq", slug, version, practiceMode, answers: Record<string, number> }` (400; slug sai định dạng 404).
    - Trong `withUser(user, ...)`: truy vấn `lesson` với `status = 'published'` (404 nếu không thấy), kiểm `version <= published` và đọc `lesson_content` theo `content_version` đã ghim (nếu người học đang học dở) giống `listen-pass/route.ts`.
    - Kiểm đủ đáp án cho mọi câu trong `payload.tests.mcq` (mỗi chỉ số là số nguyên 0..3, đủ số lượng câu, không thừa câu lạ → 400 nếu sai).
    - Tính `score` (`0..100`, làm tròn 2 chữ số thập phân) ở server, `insert into public.test_attempt (user_id, lesson_id, type, answers, score) values (...)`.
    - Trả `200` JSON (`Cache-Control: no-store`): `{ score, correctCount, totalCount, results: [{ id, selected, answer, correct, explanation, segmentId, startMs, endMs, evidenceText, evidenceVi }] }`.
- **UI:**
  - **Người học (`/lesson/[slug]/learn`, bước Bài test):**
    - `StepBar`: bước `test` chuyển sang trạng thái hoạt động (`current` khi `step === "test"`, `open` khi đã qua ít nhất 1 lượt nghe, bỏ badge "Sắp có").
    - `TestStep`: thanh 4 phần (`Trắc nghiệm` đang chọn; `Điền từ`, `Chép chính tả`, `Tóm tắt` gắn nhãn `Sắp có` và disabled).
    - `McqTest`:
      - Thanh đầu: mô tả ngắn + công tắc **Chế độ luyện (cho nghe lại audio)**. Khi bật, hiện trình phát audio tối giản (Phát/Tạm dừng, thanh tiến độ, thời gian, tốc độ 0.75×–1.25×, không có phụ đề).
      - Danh sách 3–5 thẻ câu hỏi: nhãn loại câu (Ý chính / Chi tiết / Suy luận), nội dung câu hỏi, 4 lựa chọn dạng radio lớn (`min-h-11`, `rounded-2xl`) đã xáo trộn thứ tự.
      - Nút **Nộp bài** (chỉ bật khi đã chọn đủ mọi câu; trạng thái đang chấm, báo lỗi kèm nút thử lại khi lỗi mạng).
      - Sau khi nộp: thẻ tóm tắt điểm (ví dụ `2/3 câu đúng · 67%`), nút **Làm lại**; từng câu hiện biểu tượng + nhãn Đúng/Chưa đúng, đánh dấu phương án đúng và phương án đã chọn, khung **Giải thích** tiếng Việt, hộp **Đoạn bằng chứng** có phụ đề tiếng Anh (`lang="en"`) + bản dịch tiếng Việt + nút **Nghe lại đoạn này** / **Dừng** (kèm thông báo lỗi nếu audio không tải được).
  - **Admin tab Bài test (`/admin/lessons/[slug]/tests`):**
    - Trong `McqSection` của `TestsEditor`: thêm ô nhập **Giải thích tiếng Việt (tùy chọn)** cho từng câu; thêm nút **Làm thử trắc nghiệm** ở đầu mục Trắc nghiệm để mở/đóng panel `McqTest mode="preview"` dùng trực tiếp `edits.mcq` + audio local + transcript/bản dịch hiện có (kèm nhãn rõ "Chế độ làm thử — không lưu kết quả"). Nếu chưa có audio local (hoặc `segmentId` chưa khớp) thì nút nghe lại hiển thị thông báo rõ ràng thay vì lỗi im lặng.
  - **Admin Xem trước (`/admin/lessons/[slug]/preview`):**
    - Bước **Bài test** trong `LessonFlow` hoạt động ở `mode="preview"` (không ghi `test_attempt`).
- **Dịch vụ ngoài, biến môi trường:** Không thêm mới. Tái sử dụng PostHog `track("test_submitted", ...)` đã cấu hình sẵn.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Thứ tự phương án được xáo trộn mỗi lần làm | `shuffleMcqOptions()` (Fisher–Yates) sinh hoán vị ngẫu nhiên khi khởi tạo và khi bấm **Làm lại**; ánh xạ ngược về chỉ số gốc trước khi chấm | Unit test (`mcq.test.ts`: bảo toàn đủ 4 phương án, ánh xạ đúng chỉ số gốc, tạo hoán vị khác khi seed/RNG khác) + Playwright (bấm Làm lại kiểm tra không mất đáp án) |
| Không được nghe lại audio trong lúc làm (tùy chọn bật "chế độ luyện" thì được) | Mặc định ẩn trình phát audio khi đang làm; công tắc **Chế độ luyện** bật trình phát audio không phụ đề | Unit/component test hoặc Playwright: mặc định không thấy nút phát audio bài học; bật công tắc thì thấy và phát được; khi nộp xong tự dừng audio luyện |
| Sau khi nộp, mỗi câu có giải thích ngắn bằng tiếng Việt và nút phát đoạn bằng chứng | Kết quả sau nộp hiển thị `explanation` (fallback `segment.vi`), câu bằng chứng tiếng Anh + dịch tiếng Việt, và nút **Nghe lại đoạn này** gọi `useClipPlayer` với `[startMs, endMs]` | Unit test (`gradeMcq` fallback `segment.vi` khi thiếu `explanation`) + Playwright: chọn sai 1 câu, nộp, thấy giải thích tiếng Việt, bấm "Nghe lại đoạn này" thấy trạng thái đang phát đúng câu bằng chứng và có phụ đề |
| Lưu `test_attempt` với từng đáp án và điểm (chỉ với người học, không với chế độ làm thử của admin) | Learner nộp qua `POST /api/test-attempt` ghi `public.test_attempt` (`type='mcq'`); Admin tab Bài test và Preview chạy `mode="preview"` chấm cục bộ, không gọi API | Route test (`src/app/api/test-attempt/route.test.ts`: chấm điểm ở server, ghi đúng `answers` + `score`, từ chối 401/403/400/404) + Playwright/tay kiểm DB có dòng mới cho learner và không có dòng mới khi admin Làm thử |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/test-attempt` bằng phiên của mình kèm trường `score: 100` hoặc đáp án ngoài `[0..3]` / thiếu câu / câu của bài nháp | Parser chặt từ chối trường thừa (400), không đọc `score` từ client, kiểm `status = 'published'` (404 cho bài draft), tính điểm 100% ở server theo `content_version` đã ghim | Route test trong `src/app/api/test-attempt/route.test.ts` |
| Lộ đáp án trong dữ liệu gửi xuống trình duyệt người học trước khi nộp | `getLearnLesson` chỉ trả `McqPublicQuestion` (`id, kind, question, options`), không chứa `answer`, `segmentId`, `startMs`, `endMs`, `explanation` | Unit test cho hàm trích xuất `publicMcqFrom()` khẳng định không có thuộc tính `answer` / `segmentId` |
| Chế độ làm thử của admin vô tình gọi `/api/test-attempt` hoặc bắn analytics `test_submitted` | `mode="preview"` chấm cục bộ bằng `gradeMcq()`, không `fetch`, không gọi `track()` | Unit test + kiểm tra network trong Playwright tại `/admin/lessons/[slug]/tests` |
| Người dùng bấm "Nghe lại đoạn này" liên tục ở nhiều câu hoặc bấm khi đang chạy audio chế độ luyện | Dừng audio cũ trước khi phát câu mới; dừng đúng `endMs`; không rò rỉ `requestAnimationFrame` khi unmount hoặc bấm Làm lại | Unit test `useClipPlayer` / kiểm tra tương tác trong Playwright |
| Admin sửa `segmentId` hoặc `question` / `explanation` trong `TestsEditor` rồi bấm Làm thử ngay khi chưa bấm Lưu | Panel Làm thử đọc `edits.mcq` hiện tại, ánh xạ lại `startMs`/`endMs`/`text`/`vi` từ `segments` truyền vào, phản ánh tức thì chỉnh sửa chưa lưu | Kiểm tra trong Playwright ở tab Bài test |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Bài học trong DB cũ chưa có trường `explanation` | Làm `explanation` tùy chọn trong schema và luôn fallback sang `segment.vi` (bản dịch câu bằng chứng) khi thiếu hoặc rỗng |
| Bài học ở admin local có `tests.json` nhưng chưa có `annotations.json` hoặc thiếu `vi` cho câu bằng chứng | `getTestsTab` đọc `annotations.json` an toàn (trả `null` nếu thiếu); UI vẫn hiện câu tiếng Anh (`segment.text`) và nút phát audio, chỉ hiện bản dịch tiếng Việt khi có |
| Thay đổi `lesson.schema.json` làm lệch kiểu TS hoặc test pipeline | Chạy đủ `npm run schema:generate`, `npm run schema:check`, `npm run pipeline:test` và thêm fixture hợp lệ có `explanation` |

## 10. Chia bước lớn

1. **Schema & Pipeline:** Thêm `explanation` tùy chọn vào `packages/lesson-schema/lesson.schema.json`, sinh lại kiểu TS, thêm fixture; cập nhật `pipeline` (`tests.schema.json`, `prompts/tests.md`, `tests_workflow.py`, `package.py`) + pytest.
2. **Logic thuần & API chấm điểm:** Tạo `src/features/tests/mcq.ts` (+ unit test) và route `src/app/api/test-attempt/route.ts` (+ route test).
3. **UI Trắc nghiệm & Bước Bài test:** Tạo `src/content/tests.ts`, `McqTest`, `PracticeAudioBar`, `TestStep`; mở bước `test` trong `StepBar` và `LessonFlow`; nối dữ liệu ở `getLearnLesson`, `getPreviewLesson` và các trang `/learn`, `/preview`.
4. **Admin tab Bài test → Làm thử:** Cập nhật `getTestsTab`, `tests-state.ts`, `TestsEditor` (thêm ô `explanation` + nút/panel **Làm thử trắc nghiệm** dùng `McqTest`).
5. **Kiểm tra tổng thể & UI:** Chạy `node scripts/agents/verify.mjs`, kiểm tra UI bằng Playwright MCP (375 / 768 / 1280 px) cho cả Người học và Admin.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (cả Người học và Admin)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không cần thêm mới
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
