---
id: E03-US02
verdict: approved
round: 1
reviewer: claude
updated: 2026-11-13
---

# Review · E03-US02 · vòng 1

## Tóm tắt

Story đạt mọi AC và có test cho từng AC. Guard server (`/api/listen-pass`, `/api/progress`) chạy trong transaction, có `for update` và điều kiện `listen_passes` trong `WHERE`. Nhờ vậy client không tự nhảy lượt, không gửi lặp, không ghi hộ người khác được; flush vị trí của lượt cũ tới trễ cũng không đè vị trí lượt mới. Đáp án câu ý chính không xuống trình duyệt người học. Không có blocker hay major. Các phát hiện còn lại là chỗ dữ liệu do client tự khai (đúng/sai câu ý chính, đã nghe tới cuối, `captions_used`) và vài lỗ nhỏ về test/UX.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Thanh bước 7 bước cố định, bước chưa có hiện "Sắp có" | đạt | `src/features/listening/passes.ts:12-16` (`stepStates`), `step-bar.tsx`, `src/content/listening.ts:2`; unit `passes.test.ts` "derives steps…"; e2e `e03-us02-listen-passes.spec.ts:48-49` (7 nhãn, 2 chip "Sắp có") |
| Mỗi lượt có câu hướng dẫn mục đích ở đầu | đạt | `listen-pass-view.tsx:52` (counter + title + guide); e2e `:50`, `:58`, `:82` |
| Lượt 1, 3 mặc định tắt phụ đề; bật được và app ghi lại | đạt | `passes.ts:9-11` (`defaultCaptionMode`, `persistCaptions: pass === 2`), `lesson-player.tsx:25` (bỏ qua localStorage khi không persist), `listen-pass-view.tsx:28-32`, route ghi `captions_used` (`route.ts:47`, lượt 2 luôn false); e2e `:45` đặt sẵn localStorage `listen-1`/`listen-3`="en" mà lượt 1/3 vẫn "Phụ đề: Tắt", DB `captions_used=true` (`:56`, `:79`, `:90`); route test "pins grading … never records pass two captions" |
| Tự đánh giá 0–100% với 5 mức, lưu cả hai lần để so | đạt | `SELF_RATINGS` `passes.ts:5`, parser `:35`, CHECK DB `self_rating in (0,25,50,75,100)` + `listen_pass_rating_pass`; lượt 3 hiện lại mức lượt 1 (`self-rating.tsx`, `data.ts` lấy `firstRating`); pgTAP "self_rating chỉ 5 mức"; route test `rating: 30` → 400; e2e `:85`, `:90` (pass 1 = 50, pass 3 = 75) |
| Nhảy thẳng tới bài test sau lượt 1 | đạt | `route.ts:36-40` (409 khi `listen_passes < 1`); `listen-pass-view.tsx:62`; route test "allows skipping only after pass one"; e2e "nhảy bài test sau lượt 1" (409 trước, `step='test'` sau) |
| Thoát giữa chừng, quay lại đúng lượt và vị trí | đạt | `initialView` `passes.ts:17`; `/api/progress` ghi theo `pass` (`progress/route.ts:33-34`); `complete` đặt lại `position_ms = 0` (`listen-pass/route.ts:48`); e2e `:63-69` (lượt 2, câu 3, reload → "Nghe 2" có `aria-current`, "Tiếp tục từ câu 3") |
| (Admin) Xem trước đủ bước, không ghi | đạt | `lesson-flow.tsx:30,47` (chỉ fetch khi `mode === "learner"`), preview dùng `LessonPlayer` không có `onPosition`; e2e test 3 ghi lại mọi request: không có `/api/listen-pass` hay `/api/progress` |
| (Admin) Dashboard có ô "Lượt nghe hoàn thành (7 ngày)" | đạt | `admin/dashboard/page.tsx:38-42`, `admin/data.ts:37-43`, hàm `admin_listen_pass_count` (security definer, `is_admin()`); pgTAP 3 ca (người học bị 42501, admin đếm đúng cửa sổ 7 ngày, `p_days=0` → 22023); e2e test 3 |

### Trọng tâm review

| Trọng tâm | Kết luận | Bằng chứng |
| --- | --- | --- |
| (1) Client tự gọi API để nhảy lượt, gửi lặp, ghi hộ người khác | đạt | `complete` bắt buộc `listen_passes === pass - 1` dưới `select … for update` trong transaction `withUser` (`route.ts:35,41`). Hai request "Xong" đồng thời: request sau chờ khóa dòng (hoặc chờ unique khi `insert … on conflict do nothing`), đọc lại thấy `listen_passes` mới nên trả 409. `user_id` lấy từ phiên, RLS `with check auth.uid() = user_id` và không grant update/delete. Test: route test "rejects skipped or repeated passes", "inserts once across duplicate requests"; pgTAP "A không thêm lượt cho B", "không ai sửa/xóa"; e2e `:61-62` |
| (2) Đáp án câu ý chính lọt xuống trình duyệt | đạt | `player/data.ts` chỉ trả `{ question, options }`; `answer` chỉ đi xuống preview admin (`previewAnswer`). e2e `:22-23` kiểm HTML document không có `"answer":`. Xem phát hiện 1 về việc dò đáp án qua `check-main-idea` |
| (3) Race giữa flush vị trí lượt cũ và `complete` | đạt | `/api/progress` chỉ update khi `step='listen' and listen_passes = pass - 1` (lượt 1 qua `on conflict … do update … where listen_passes = 0`). Ở READ COMMITTED, UPDATE đứng chờ khóa dòng của `complete` sẽ đánh giá lại `WHERE` trên phiên bản dòng mới nên không làm gì. Lượt đã xong có `pass={null}`, không gửi gì (`learner-player.tsx`). Test: e2e `:71-77`; progress route test "updates later passes only while current" |
| (4) Xem trước admin không ghi | đạt | như AC xem trước |
| (5) Phụ đề lượt 1/3 mặc định Tắt, `captions_used` ghi đúng | đạt | như AC phụ đề; lượt 2 dùng scope `listen-2` nên chế độ của lượt 2 không lan sang lượt 3 |
| (6) Hồi quy player ở tab Audio admin và preview | đạt | Prop mới của `LessonPlayer` có mặc định giữ hành vi cũ (`persistCaptions = true`, `showLoops = true`, `onReachedEnd`/`onCaptionsChange` không bắt buộc); `captionScope` mặc định vẫn là `"listen"`. Lượt 2 ở preview vẫn là `TranscriptEditor`. e2e e03-us03/e03-us04/e05-us01 đạt trên build production (implement-report) |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT (reviewer chạy lại) |
| types | ĐẠT (reviewer chạy lại) |
| test | ĐẠT (reviewer chạy lại) |
| build | ĐẠT (điều phối viên, implement-report 2026-11-13); `db:check` ĐẠT; e2e e03-us02 3/3 trên :8051 |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/app/api/listen-pass/route.ts:30-33`, `:47` | `check-main-idea` trả đúng/sai cho mọi lần gọi, không giới hạn. Còn `complete` ghi `main_idea_answer` theo con số client gửi, không phải câu trả lời đầu tiên đã chấm. Người học gọi thẳng API 4 lần là biết đáp án và ghi được `main_idea_correct=true`. Không lọt đáp án qua props, nhưng chỉ số "đúng ý chính" (dùng để đo lường) bị client tự khai | Chấp nhận và ghi rõ trong ADR/architecture rằng `main_idea_correct` là tín hiệu tự khai. Nếu muốn chặn: lưu lần chấm đầu (ví dụ cột hoặc bảng tạm theo user+lesson) và để `complete` dùng giá trị đó | implementer (nếu chọn chặn) | |
| 2 | minor | `src/app/api/listen-pass/route.ts:31` | `check-main-idea` chấm theo `body.version`, còn `complete` chấm theo `content_version` đã ghim (`:42-45`). Nếu client gửi version khác bản ghim, hai lần chấm có thể ra kết quả khác nhau (UI báo "Đúng rồi!" nhưng DB ghi `false`) | Ở `check-main-idea`, đọc `lesson_progress.content_version` (nếu có) và chấm theo payload bản ghim, giống `complete`; thêm 1 ca route test | điều phối viên | |
| 3 | minor | `src/features/player/components/lesson-player.tsx:76`, `src/features/listening/components/listen-pass-view.tsx:48` | "Nghe tới cuối" chỉ là tua thanh vị trí vào 500 ms cuối: kéo thanh tua là bấm "Xong lượt N" được ngay, nên mục tiêu "3–4 lần thời lượng bài" không được bảo đảm. Server cũng không kiểm gì | Nếu chủ đích là chặn tối thiểu thì ghi rõ trong cooking/architecture. Muốn chặn chặt hơn thì chỉ tính `ended` hoặc thời gian phát thật ≥ x% `durationMs` (đo phía client) | implementer (nếu đổi) | |
| 4 | minor | `src/features/listening/components/lesson-flow.tsx:55` | `initialMs` của lượt hiện hành luôn là `positionMs` lúc tải trang. Đang nghe lượt 2 tới câu 8, mở "Từ vựng" rồi quay lại thì player mount lại ở câu 3 cũ và hiện "Tiếp tục từ câu 3". Vị trí trên server vẫn đúng nhờ flush lúc unmount. Không phải hồi quy (`LessonSteps` cũ cũng unmount), nhưng với thanh 7 bước thì việc qua lại giữa các bước sẽ thường hơn | Giữ vị trí cuối trong `LessonFlow` (ref cập nhật qua callback từ `LearnerPlayer`/`onPosition`) và truyền vào `initialMs` khi mount lại lượt hiện hành | điều phối viên | |
| 5 | minor | `src/app/api/listen-pass/route.test.ts` | Thiếu ca guard khi `step='test'`: `complete` pass 2 sau khi đã `skip-to-test`, và `skip-to-test` lần hai. Logic đúng (`route.ts:37,41`) nhưng chưa có test | Thêm 2 ca: `setup` trả `step: "test", listen_passes: 1` → `complete` pass 2 = 409, `skip-to-test` = 409, không có insert `listen_pass` | điều phối viên | |
| 6 | minor | `src/features/listening/components/listen-pass-view.tsx:24-32` | `captions_used` của lượt đang nghe giữ qua reload bằng `sessionStorage`. Bật phụ đề rồi mở bài ở tab mới (hoặc đóng tab rồi mở lại) là mất cờ, lượt đó ghi `captions_used=false` | Chấp nhận (ghi trong architecture) hoặc chuyển sang `localStorage` có khóa slug+pass+version, xóa khi `complete` trả 204 như hiện tại | điều phối viên | |
| 7 | nit | `src/features/listening/components/lesson-flow.tsx:26,37` | `active_ms` của `step_completed` (step `listen`) tính từ lúc mount `LessonFlow`: gồm cả thời gian ở bước Từ vựng/Shadowing và bị đặt lại khi reload giữa các lượt | Ghi chú nghĩa của chỉ số, hoặc chỉ bấm giờ khi `view` là `listen-*` | điều phối viên | |
| 8 | nit | `src/app/api/listen-pass/route.ts:34` | `complete` chạy `insert lesson_progress … on conflict do nothing` trước guard. Request `complete` pass 2/3 không hợp lệ của người học mới vẫn tạo dòng tiến độ (rồi trả 409), khiến `hasProgress` thành true | Chỉ insert khi `body.pass === 1` | điều phối viên | |
| 9 | nit | `src/content/vocab.ts:8` | Chuỗi `review` ("Xem lại từ vựng") và `listenRegion` không còn được dùng sau khi xóa `LessonSteps` | Xóa hai khóa | điều phối viên | |
| 10 | nit | `src/features/listening/components/listen-pass-view.tsx:31` | `if (storageKey && current)` thừa: `storageKey` luôn là chuỗi khác rỗng và `current` đã được kiểm ở `:29` | Bỏ điều kiện | điều phối viên | |

Mốc diff của vòng này: `origin/main..59f4ea4`.

## Kiểm tra UI

Reviewer không chạy Playwright (máy ít RAM, theo chỉ dẫn điều phối viên). Kết quả dưới đây lấy từ bước Kiểm tra UI trong implement-report, ảnh ở `docs/work/E03-US02/screens/`. B1 (tràn ngang 375/768) và B2 (`aria-describedby`) đã sửa. Reviewer đã xác nhận trong code: `<ol className="relative …">` ở `step-bar.tsx`, `Button` chuyển tiếp `aria-describedby`.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/lesson/standup-delay-b1/learn` | đạt (sau sửa B1) | đạt (sau sửa B1) | đạt | thanh bước cuộn ngang, lưới 5 mức tự đánh giá 53×44 |
| `/admin/lessons/standup-delay-b1/preview?source=db` | đạt (sau sửa B1) | đạt (sau sửa B1) | đạt | mọi bước bấm được, không có nút "Bài dễ?" |
| `/admin/dashboard` | đạt | đạt | đạt | ô "Lượt nghe hoàn thành (7 ngày)" |

## Phản hồi của điều phối viên (sau vòng 1)

| # | Trạng thái | Ghi chú |
| --- | --- | --- |
| 1 | không sửa — chủ đích | Câu ý chính lượt 1 là câu tự kiểm (bạn chọn "chỉ báo đúng/sai"), không phải điểm; `main_idea_correct` là tín hiệu tự khai. Đã ghi chú trong `route.ts`. Điểm thật ở bài test (E04) tính ở server |
| 2 | đã sửa | `check-main-idea` chấm theo `lesson_progress.content_version` đã ghim; test "grades checks against the pinned content version" |
| 3 | không sửa — chủ đích | Plan, quyết định #3 của bạn: "tua tới cuối cũng tính". Mục tiêu 3–4 lần thời lượng đo bằng PostHog, không phải AC |
| 4 | hoãn | Không phải hồi quy; vị trí trong phiên khi đổi bước — để story sau nếu cần |
| 5 | đã sửa | Thêm ca `complete` khi `step='test'` → 409, không insert |
| 6 | hoãn | Giới hạn chấp nhận được của cờ trong phiên |
| 7, 8, 10 | hoãn (nit) | |
| 9 | đã sửa | Xóa `review`, `listenRegion` khỏi `src/content/vocab.ts` |

Lint, types, test: ĐẠT sau khi sửa.
