---
id: E03-US02
status: approved
updated: 2026-11-12
---

# Plan · E03-US02 · Nghe 3 lượt có hướng dẫn

## 1. Hiểu story

Người học đi qua bài theo một thanh bước cố định thay vì một trang player duy nhất: Từ vựng → Nghe lượt 1 (không phụ đề, trả lời câu ý chính, tự đánh giá) → Nghe lượt 2 (có phụ đề, đủ công cụ) → Nghe lượt 3 (không phụ đề, liền mạch, tự đánh giá lại) → Bài test → Shadowing → Tổng kết. Tiến độ (lượt đang nghe + vị trí) lưu ở server nên thoát ra vào lại đúng chỗ. Hai lần tự đánh giá được lưu để so mức hiểu tăng. Admin xem trước bài với đủ thanh bước (không ghi tiến độ) và thấy ô "Lượt nghe hoàn thành (7 ngày)" trên dashboard. Bài test, Tổng kết chưa có → "Sắp có".

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | `LessonSteps` (vocab ↔ listen) bọc `LearnerPlayer` + `ShadowingStep` | Thay bằng điều phối nhiều bước |
| `src/features/vocab/components/lesson-steps.tsx` | Client controller 2 bước, lưu từ vựng | Tách/mở rộng thành thanh bước 7 bước; giữ logic lưu từ |
| `src/features/player/components/lesson-player.tsx` | `captionScope`, `defaultCaptionMode`, `onPosition`, `ended` nội bộ, lặp câu/A–B | Cần thêm: báo đã tới cuối bài, ẩn lặp câu/A–B, chế độ phụ đề không nhớ cho lượt 1/3, báo khi người học bật phụ đề |
| `src/features/player/components/learner-player.tsx` | Gửi vị trí `/api/progress` (debounce, beacon) | Chỉ gửi khi đang ở lượt hiện hành |
| `src/app/api/progress/route.ts`, `src/features/player/progress.ts` | Upsert `lesson_progress` (`step='listen'`, `position_ms`, ghim `content_version`) | Giữ nguyên; API mới cho chuyển lượt |
| `src/features/player/data.ts` | `getLearnLesson` đọc bài, tiến độ, từ vựng | Đọc thêm `step`, `listen_passes`, câu main-idea (không kèm đáp án) |
| `db/migrations/20261107150000_baseline.sql` | `lesson_progress` có `step`, `listen_passes` (chưa dùng), RLS chủ nhân | Dùng `listen_passes` = số lượt đã xong; bảng mới `listen_pass` |
| `packages/lesson-schema` | `tests.mcq[]` có `kind: main-idea`; luật pipeline bắt đúng 1 câu | Nguồn câu hỏi lượt 1 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | `LessonSteps mode="preview"` + `TranscriptEditor` + `ShadowingStep` | Dùng thanh bước mới, mọi bước bấm được, không ghi |
| `src/app/admin/dashboard/page.tsx`, `src/features/admin/data.ts` | Ô đếm bài theo trạng thái | Thêm ô "Lượt nghe hoàn thành (7 ngày)" |
| `src/lib/analytics/catalog.ts` | Có sẵn `listen_pass_completed {pass}`, `step_completed {step}` | Gọi khi xong lượt |
| `src/features/shadowing/components/shadowing-step.tsx` | Kiểm tra micro + danh sách chế độ | Chuyển thành nội dung bước Shadowing |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Câu ý chính lượt 1 lấy ở đâu | Câu `tests.mcq` có `kind: "main-idea"` của phiên bản nội dung đang học; không có thì bỏ câu hỏi, chỉ tự đánh giá | Suy ra từ story (Admin 1) + schema + `tests_rules.py` |
| 2 | Sau khi trả lời câu ý chính hiện gì | Chỉ báo đúng/sai ("Đúng rồi" / "Chưa đúng — lượt 2 nghe kỹ lại"), không lộ đáp án; chấm ở server, đáp án không gửi xuống client người học | Bạn |
| 3 | Khi nào một lượt tính là xong | Nút "Xong lượt N" chỉ bật khi audio đã chạy tới cuối bài ít nhất một lần trong lượt đó (tua tới cuối cũng tính) | Bạn |
| 4 | Lượt 1 và 3 có khóa player không | Không khóa phát/dừng/tua; ẩn lặp câu và A–B ở lượt 1, 3; lượt 2 đủ công cụ | Bạn |
| 5 | Thanh bước bấm được bước nào; Shadowing đặt đâu | Người học: Từ vựng (luôn), lượt đang nghe, các lượt đã xong (nghe lại, không đổi tiến độ), Bài test sau khi xong lượt 1, Shadowing (luôn — chứa kiểm tra micro hiện có). Bài test, Tổng kết hiện "Sắp có". Admin xem trước bấm được mọi bước | Bạn |
| 6 | Thang tự đánh giá | 5 mức 0 / 25 / 50 / 75 / 100 %, hỏi sau lượt 1 và sau lượt 3; lưu vào từng dòng `listen_pass` | Suy ra từ AC |
| 7 | Phụ đề nhớ theo lượt | Lượt 1, 3 luôn mở ở Tắt (không đọc localStorage, để đúng "mặc định tắt"); lượt 2 nhớ chế độ ở scope riêng `listen-2`, mặc định Tiếng Anh. Bật phụ đề ở lượt 1/3 → ghi `captions_used = true` vào dòng lượt đó | Suy ra từ AC + E03-US03 "nhớ theo từng lượt" |
| 8 | "Ghi lại" việc bật phụ đề ở đâu | Cột `captions_used` của `listen_pass` (cờ giữ qua tải lại trang trong `sessionStorage` theo slug + lượt cho tới khi gửi) | Suy ra |
| 9 | Nhảy thẳng tới bài test | Sau khi xong lượt 1 hiện nút phụ "Bài dễ? Làm bài test luôn" → `step = 'test'`, mở bước Bài test ("Sắp có") | Suy ra từ AC |
| 10 | Số liệu dashboard | Đếm dòng `listen_pass` có `completed_at` trong 7 ngày (mọi lượt, mọi người học), đọc qua hàm SQL security definer kiểm `is_admin()` | Suy ra |
| 11 | Hoàn thành 3 lượt trong 3–4 lần thời lượng | Kỳ vọng sản phẩm, đo bằng PostHog (`active_ms` có sẵn); không phải AC kiểm tự động | Suy ra |

## 4. Phạm vi

**Trong phạm vi:**

- Thanh bước 7 bước (người học + xem trước admin), trạng thái: đã xong / đang làm / chưa tới / khóa / "Sắp có".
- Ba lượt nghe với câu hướng dẫn mục đích, mặc định phụ đề theo lượt, ẩn lặp câu/A–B ở lượt 1, 3.
- Câu ý chính lượt 1 (chấm ở server), tự đánh giá sau lượt 1 và 3.
- Bảng `listen_pass` + API chuyển lượt / nhảy tới bài test; tiếp tục đúng lượt + vị trí.
- Bước Shadowing chứa `ShadowingStep` hiện có; Bài test, Tổng kết là ô "Sắp có".
- Ô dashboard admin "Lượt nghe hoàn thành (7 ngày)".
- Sự kiện PostHog `listen_pass_completed`, `step_completed { step: "listen" }`.

**Ngoài phạm vi:**

- Chạm từ để tra ở lượt 2 (E03-US05); bài test thật (E04-US01..04); shadowing thật (E05-US02); Tổng kết (E04-US05).
- Làm lại bài từ đầu sau khi đã xong 3 lượt (reset `listen_passes`) — story kết quả/tổng kết.
- Sửa câu ý chính: đã có ở tab Kịch bản / Bài test, không làm thêm.

**Anti-goal:** Người học thấy ba lượt chỉ là cùng một player lặp lại ba lần (không khác mục đích, phụ đề vẫn bật sẵn ở lượt 1), hoặc mất chỗ đang nghe khi quay lại.

## 5. Giải pháp

Tách điều phối bước ra khỏi `LessonSteps` thành một controller client mới trong `src/features/listening/` nhận trạng thái ban đầu từ server (`step`, `listen_passes`, vị trí, câu ý chính không có đáp án). Logic thuần (bước nào bấm được, lượt hiện hành, nhãn trạng thái) nằm trong file `.ts` có unit test. Mỗi lượt render `LearnerPlayer`/`LessonPlayer` với cấu hình riêng (scope phụ đề, mặc định phụ đề, ẩn lặp, callback tới cuối bài) và khóa `key` theo lượt để reset trạng thái.

Chuyển lượt đi qua route mới `POST /api/listen-pass` (Origin + phiên + RLS như `/api/progress`): trong một transaction, khóa dòng `lesson_progress`, chỉ chấp nhận khi `step = 'listen'` và `listen_passes = pass − 1`, chấm câu ý chính từ payload phiên bản đã ghim, ghi `listen_pass`, tăng `listen_passes`, đặt `position_ms = 0`, lượt 3 xong → `step = 'test'`. Cùng route nhận hành động `skip-to-test` (yêu cầu `listen_passes ≥ 1`) và `check-main-idea` (trả `{ correct }`, không ghi). Gửi lặp (bấm hai lần) bị guard chặn, trả 409, client coi như đã xong.

Xem trước admin dùng cùng controller ở `mode="preview"`: không gọi API, chấm câu ý chính ở client từ payload (admin vốn thấy đáp án), mọi bước bấm được.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Chỉ thêm cột vào `lesson_progress` (rating_1, rating_3, captions…) | Không có mốc thời gian từng lượt → không đếm được "7 ngày"; không giữ được lịch sử khi làm lại bài |
| Gửi đáp án main-idea xuống client để chấm tại chỗ | Lộ đáp án câu bài test qua devtools; điểm phải tính ở server (architecture.md) |
| Ghi lượt qua `/api/progress` mở rộng | Trộn ghi vị trí tần suất cao (beacon, text/plain) với chuyển trạng thái cần guard; khó kiểm |
| Khóa hẳn tua/dừng ở lượt 3 | Bạn chọn không khóa |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** bảng mới `public.listen_pass` (id, user_id → auth.users cascade, lesson_id, content_version, pass 1–3, captions_used bool, main_idea_answer smallint null, main_idea_correct bool null, self_rating smallint null ∈ {0,25,50,75,100}, completed_at). RLS chủ nhân đọc/thêm; không sửa/xóa từ `noidi_app`; GRANT tường minh; pgTAP "A không đọc/thêm của B". Hàm `admin_listen_pass_count(days int)` security definer kiểm `is_admin()`. `lesson_progress.step` nhận `'listen' | 'test'`; `listen_passes` = số lượt đã xong (0–3). Không đổi schema bài học.
- **API / server:** `POST /api/listen-pass` (body JSON ≤ 1 KB, `{ slug, version, action: "complete" | "skip-to-test" | "check-main-idea" }` cộng các trường tùy hành động: `pass`, `answer`, `rating`, `captionsUsed`); trả 204 / 200 `{ correct }` / 400 / 401 / 403 / 404 / 409. `getLearnLesson` trả thêm `step`, `listenPasses`, `mainIdea: { question, options } | null`. DAL admin `getListenPassCount()`.
- **UI:** thanh bước ngang cuộn được trên 375 px (7 mục, mục hiện hành `aria-current="step"`), khối hướng dẫn đầu mỗi lượt, player theo lượt, nút "Xong lượt N" (tắt tới khi nghe tới cuối, kèm gợi ý vì sao tắt), thẻ câu ý chính (4 lựa chọn, phản hồi đúng/sai), thẻ tự đánh giá 5 mức, nút "Sang lượt N+1" / "Sang bài test", nút phụ "Bài dễ? Làm bài test luôn". Ô "Sắp có" cho Bài test/Tổng kết. Xem trước: ghi chú "Xem trước — không ghi tiến độ". Dashboard: ô số thứ tư.
- **Dịch vụ ngoài, biến môi trường:** không có mới. PostHog đã có.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Thanh bước cố định 7 bước, bước chưa có hiện "Sắp có" | Component thanh bước + hàm thuần trạng thái bước | unit (trạng thái bước) + e2e (đủ 7 nhãn, "Sắp có" ở Bài test, Tổng kết) |
| Mỗi lượt có câu hướng dẫn mục đích ở đầu | Chuỗi trong `src/content/listening.ts`, hiện ở đầu mỗi lượt | e2e (thấy câu hướng dẫn lượt 1, 2, 3) |
| Lượt 1, 3 mặc định tắt phụ đề; bật được; app ghi lại | Mặc định Tắt không đọc localStorage; bật → cờ `captions_used`; ghi vào `listen_pass` | unit (cấu hình lượt) + route test (lưu `captionsUsed`) + e2e (lượt 1 mở ở Tắt dù localStorage đặt "en"; bật rồi xong lượt → dòng DB `captions_used = true`) |
| Tự đánh giá 0–100% 5 mức, lưu cả hai lần | Thẻ 5 mức sau lượt 1 và 3; lưu `self_rating` | route test (từ chối giá trị ngoài 5 mức) + db test + e2e (2 dòng có rating) |
| Nhảy thẳng bài test sau lượt 1 | Hành động `skip-to-test`, guard `listen_passes ≥ 1` | route test (409 khi `listen_passes = 0`) + e2e |
| Thoát giữa chừng quay lại đúng lượt + vị trí | Server đọc `step`/`listen_passes`/`position_ms`; vị trí reset 0 khi sang lượt mới | e2e (xong lượt 1, nghe lượt 2 tới câu 3, tải lại → lượt 2, đúng câu) |
| (Admin) dashboard ô "Lượt nghe hoàn thành (7 ngày)" | Hàm SQL + DAL + ô mới | pgTAP (không phải admin → lỗi; đếm đúng cửa sổ 7 ngày) + e2e/tay |
| (Admin) xem trước đủ thanh bước, không ghi tiến độ | Controller `mode="preview"` không gọi API | e2e (xem trước đi hết các lượt, không có request `/api/listen-pass` hay `/api/progress`) |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi API bằng phiên của mình: gửi `pass: 3` khi mới xong lượt 1, gửi lại lượt đã xong, `skip-to-test` khi chưa xong lượt 1, ghi `listen_pass` thẳng bằng SQL dưới `noidi_app` cho người khác | Guard server trả 409/400; RLS chặn ghi hộ người khác; không có quyền update/delete `listen_pass` | route test + pgTAP |
| Đáp án main-idea lọt xuống trình duyệt người học (props RSC, payload JSON) | Props của trang học chỉ có `question` + `options`; chấm bằng `check-main-idea` | unit cho hàm tách dữ liệu + grep HTML trang học trong e2e không có chỉ số đáp án |
| Nghe lại lượt đã xong ghi đè vị trí của lượt hiện hành | Chỉ lượt hiện hành gửi `/api/progress`; lượt đã xong không có `onPosition` | e2e / unit |
| Bấm "Xong lượt" hai lần hoặc mạng chậm | Một dòng `listen_pass`; lần hai nhận 409 và UI vẫn sang lượt sau | route test (transaction + khóa dòng) |
| Phụ đề lượt 1/3 bật sẵn do localStorage từ lần trước, hoặc chế độ lượt 2 lan sang lượt 3 | Lượt 1/3 luôn mở ở Tắt; lượt 2 dùng scope `listen-2` | e2e |
| Bài không có câu main-idea (gói cũ) hoặc phiên bản ghim khác phiên bản hiện hành | Bỏ câu hỏi, vẫn tự đánh giá; chấm theo payload của `content_version` đã ghim | unit + route test |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| `LessonSteps` và `lesson-player.tsx` đang được nhiều nơi dùng (preview, tab Audio) → hồi quy | Prop mới đều tùy chọn, mặc định giữ hành vi cũ; chạy lại e2e E03-US01/03/04 |
| Dòng `lesson_progress` cũ có `step='listen'`, `listen_passes=0` | Hiểu là đang ở lượt 1 — đúng nghĩa; không cần migrate dữ liệu |
| Chờ hết bài trong e2e làm test chậm | Tua tới gần cuối rồi phát (tua tới cuối tính là đã nghe tới cuối) |
| Thanh 7 bước chật ở 375 px | Cuộn ngang, nhãn ngắn ("Nghe 1"), kiểm bằng `ui-verifier` |

## 10. Chia bước lớn

1. Migration `listen_pass` + hàm đếm admin + pgTAP; `db:types`.
2. Logic thuần bước/lượt + chuỗi `src/content/listening.ts` + unit test.
3. Route `POST /api/listen-pass` + parser + test; mở rộng `getLearnLesson`.
4. Prop mới cho `LessonPlayer` (tới cuối bài, ẩn lặp, phụ đề không nhớ, báo bật phụ đề).
5. Controller + thanh bước + thẻ câu ý chính/tự đánh giá; nối trang học và xem trước admin; chuyển Shadowing thành bước.
6. Ô dashboard admin; sự kiện PostHog; e2e `e03-us02-listen-passes.spec.ts`; cập nhật `architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (hoặc story không có UI)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (3–5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
