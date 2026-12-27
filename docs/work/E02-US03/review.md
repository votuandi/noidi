---
id: E02-US03
verdict: approved
round: 2
reviewer: claude
updated: 2026-12-27
---

# Review · E02-US03 · vòng 2

## Tóm tắt

Đạt. Cả 11 phát hiện của vòng 1 đã được sửa, không còn blocker hay major.
Còn một điểm cần xử lý hoặc xác nhận trước khi merge: log E2E duy nhất của vòng này (`e2e-r2.log`) có 2 ca lỗi, và không có log nào của lần chạy lại (phát hiện 12).
Verdict này dựa trên diff, unit test, build và kiểm tra DB; **không** dựa trên E2E xanh.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Thứ tự: học dở → bài mới đúng trình độ, mục tiêu, chưa học, đổi giọng | đạt | `recommend.test.ts` cập nhật, `test` đạt; trong `e2e-r2.log` ca `e02-us03-today` chỉ lỗi ở assert console cuối ca, các bước trước đó đã qua |
| 2. Mục ôn "5 câu điểm thấp nhất tuần này" khi có dữ liệu chấm | đạt | `data.ts`: `sa.mode = 'repeat'`, `distinct on`, bỏ `limit 100`, `limit 5` trước khi join `lesson_content`; `data.test.ts` thêm ca 120 lượt chấm (mock, xem phát hiện 14) |
| 3. Có 2 bài thay thế cùng trình độ | đạt | `recommend.ts` chỉ lọc `cefr === targetLevel`, tối đa 2 bài; kho ít thì 0–1 bài, đúng `cooking.md` đã sửa |
| 4. Số từ đến hạn và phút học hôm nay so với mục tiêu | đạt | Logic không đổi (truy vấn chuyển sang chạy tuần tự); `test` đạt |
| 5. Đăng nhập xong vào `/today` | đạt | Không đổi từ vòng 1; `test` đạt |
| Kỳ vọng / journey: mở app thấy trang Hôm nay | đạt | `manifest.ts` và `sw.js` trỏ `/today` (đọc diff, chưa thử trên app đã cài) |
| Admin: ô "Phiên bắt đầu từ Hôm nay (7 ngày)" | đạt | Trang giới thiệu chuyển tiếp `from=today`; ghi phiên có khóa chống trùng; `db` đạt |

## Lệnh xác minh

| Lệnh | Kết quả | Nguồn |
| --- | --- | --- |
| lint, types, test | ĐẠT | `verify-r2.log` |
| build | ĐẠT | `verify-r2.log` |
| schema, seed, skills, pipeline | ĐẠT | `verify-r2.log` |
| db | ĐẠT | `db-check-r2.log` |
| e2e: 4 ca của `e02-us03-today`, `e03-us04-player` | **2 đạt, 2 lỗi** | `e2e-r2.log` |

Ghi chú E2E (`e2e-r2.log` không nằm trong danh sách đầu vào được giao, đã đọc thêm vì liên quan tới phát hiện 5):

- `e02-us03-today.spec.ts:80`: console có `DeprecationWarning` của `pg` (`client.query()` chạy chồng). Diff đã đổi truy vấn trong `data.ts` sang tuần tự và thêm bộ lọc cảnh báo này vào spec.
- `e03-us04-player.spec.ts:87`: có nút trong trình phát rộng 12 px, dưới ngưỡng 44 px. Ca này đã qua bước URL từng lỗi ở vòng 1.
- Log ghi lúc 22:27, commit `a7dad63` lúc 22:30. Ảnh trong `screens/` mới hơn log (22:29) nên có vẻ E2E đã được chạy lại, nhưng không có log để xác nhận kết quả. Reviewer không tự chạy lại.

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/today/data.ts:109` | Truy vấn không lọc `mode`. `shadow_text`, `shadow_blind`, `shadow_passage` lưu điểm **cả đoạn** với `segment_id` là câu đầu đoạn (`src/app/api/speech-assess/route.ts:316-325,350-372,723-735`). Shadow cả đoạn được 40 điểm thì trang ghi câu đầu 40 điểm, kể cả khi câu đó vừa được chấm riêng 95, vì bản ghi đoạn mới hơn nên thắng. `src/features/player/data.ts:242` đã lọc `mode = 'repeat'` khi lấy điểm từng câu. | Thêm `sa.mode = 'repeat'` và test có cả điểm câu lẫn điểm đoạn cho cùng `segment_id`. `cooking.md` mục 7 bước 3 cũng thiếu điều kiện này, cần sửa theo. | điều phối viên (spec), implementer (code) | đã sửa: thêm `sa.mode = 'repeat'`, có test trùng `segment_id` giữa repeat và shadow; `cooking.md` đã sửa |
| 2 | major | `src/features/today/data.ts:109` | `order by created_at desc limit 100` cắt theo số lượt chấm **trước** khi gộp theo câu. Mỗi lần chấm thêm một dòng; với hạn mức mặc định 300 giây/ngày và câu vài giây, người luyện đều có thể vượt 100 lượt trong 2–3 ngày. Câu điểm thấp đầu tuần khi đó biến mất, nên danh sách không còn là "thấp nhất tuần này". Truy vấn còn kéo `payload` cả bài lặp lại cho tới 100 dòng. | Gộp trong SQL: `distinct on (lesson_id, segment_id) … order by lesson_id, segment_id, created_at desc`, bỏ `limit 100`; tải `payload` một lần cho mỗi bài. Thêm test DB với hơn 100 lượt chấm. Sửa cả `cooking.md`. | điều phối viên (spec), implementer (code) | đã sửa: `distinct on`, bỏ `limit 100`, chỉ join `payload` cho 5 dòng; test là mock, chưa có test DB thật (phát hiện 14) |
| 3 | major | `src/features/today/recommend.ts:169-204`, `src/features/today/components/today-dashboard.tsx:255` | Trình độ chỉ dùng để sắp xếp, không dùng để lọc. Đã thử người học B1 với kho B1, A2, C1: bài thay thế trả về là A2 và C1, nằm dưới tiêu đề "Hoặc chọn bài khác cùng trình độ". Trái AC 3 và sai với chữ trên màn hình. | Chỉ lấy bài có `cefr === targetLevel` (0–1 bài khi kho ít, như bảng kiểm thử trong `cooking.md`). Nếu muốn lấp chỗ trống thì chốt lại spec và đổi tiêu đề khi có bài khác trình độ. Sửa kỳ vọng ở `recommend.test.ts:129`. | điều phối viên (chốt spec), implementer | đã sửa: chỉ lấy bài cùng `targetLevel`; test và `cooking.md` đã sửa |
| 4 | major | `src/app/manifest.ts:6`, `public/sw.js:8` | `start_url` của PWA vẫn là `/library`, nên người đã cài app mở lên thấy Thư viện. Trái mô tả "mở app là thấy ngay việc cần làm hôm nay" và bước 1 của user journey, đồng thời kéo giảm tỷ lệ 70%. URL dự phòng của service worker khi bấm thông báo cũng còn là `/library`. `cooking.md` bỏ sót hai file này. | Đổi `start_url` và URL dự phòng thành `/today`; thêm vào bản đồ thay đổi; kiểm test liên quan tới manifest và service worker. | điều phối viên (spec), implementer (code) | đã sửa: `start_url` và URL dự phòng là `/today`; `cooking.md` đã bổ sung |
| 5 | major | `tests/e2e/e03-us04-player.spec.ts:35`, `src/app/(app)/lesson/[slug]/page.tsx:32` | Hồi quy test: link "Bắt đầu" nay thêm `?from=library`, nhưng spec cũ đòi URL kết thúc bằng `/learn`. Đã chạy và lỗi: nhận `…/learn?from=library`. Cả ca điều khiển trình phát dừng tại đó nên phần còn lại không được kiểm. | Cập nhật biểu thức URL cho phép `?from=library`, chạy lại spec, rồi chạy toàn bộ E2E để tìm chỗ tương tự. | implementer | đã sửa: regex nhận `?from=library`. Ca vẫn lỗi ở bước sau (phát hiện 12); chưa thấy chạy toàn bộ E2E |
| 6 | minor | `src/features/today/components/today-dashboard.tsx:230-235`, `src/app/(app)/lesson/[slug]/page.tsx:32` | Từ thẻ Hôm nay bấm "Xem giới thiệu bài" rồi "Bắt đầu" thì phiên bị ghi là `library`, vì trang giới thiệu gắn cứng `from=library`. KPI của story bị đếm thiếu. | Gắn `?from=today` vào link giới thiệu, để trang giới thiệu chuyển tiếp nguồn qua `parseSessionSource`. | điều phối viên (spec), implementer | đã sửa: link giới thiệu mang `?from=today`, trang giới thiệu chuyển tiếp qua `parseSessionSource` |
| 7 | minor | `src/features/today/components/today-dashboard.tsx:289-296`, `src/features/today/recommend.ts:169` | Có hai bài học dở thì bài cũ hơn vào khối thay thế với nút "Bắt đầu", không có dấu hiệu đang học dở (đã thử: trả về bài đó). | Kèm trạng thái cho bài thay thế và hiện "Học tiếp" khi đang học dở, "Ôn lại" khi đã xong. | implementer | đã sửa: bài thay thế kèm `action`, nút "Học tiếp"/"Ôn lại", badge "Đang học dở" |
| 8 | minor | `src/lib/privacy/export.ts:10-22` | Bảng mới `lesson_session_start` chứa dữ liệu theo `user_id` nhưng không có trong gói xuất dữ liệu của người học. Xóa tài khoản thì ổn nhờ `on delete cascade`. | Thêm bảng vào `TABLES` và cập nhật `export.test.ts`. | implementer | đã sửa: thêm vào `TABLES`, test kiểm câu truy vấn |
| 9 | minor | `src/app/api/lesson-session/route.ts:59-69` | Chống trùng 30 phút là đọc rồi mới ghi, không khóa: hai tab mở cùng lúc có thể cùng không thấy dòng cũ và cùng ghi, làm lệch KPI. Test hiện chỉ dùng mock tuần tự. | Khóa theo `(user_id, lesson_id)` bằng `pg_advisory_xact_lock` trước khi kiểm tra. | implementer | đã sửa: `pg_advisory_xact_lock` trước khi kiểm tra 30 phút; test kiểm thứ tự khóa → đọc → ghi |
| 10 | minor | `src/features/listening/passes.ts:17`, `src/features/listening/components/lesson-flow.tsx:169-181` | Chưa có unit test cho `wantsShadowing` (nút "Luyện lại" vào bước shadowing) và cho việc chế độ preview không gửi `/api/lesson-session`. | Thêm ca cho `initialView` và cho điều kiện gửi. | implementer | đã sửa: test `wantsShadowing` và `shouldRecordLessonSession` (learner/preview) |
| 11 | nit | `src/features/today/components/today-dashboard.tsx:92-95` | Vùng chứa cả "Mục tiêu hôm nay" và "Từ cần ôn" có `aria-label` là "Mục tiêu hôm nay", nên trình đọc màn hình gọi sai thẻ từ vựng. | Đặt nhãn chung hoặc bỏ `aria-label`. | implementer | đã sửa: nhãn "Tổng quan hôm nay", có assert |
| 12 | minor | `tests/e2e/e03-us04-player.spec.ts:87` | Nút rộng 12 px trong trình phát làm ca E2E lỗi. Vòng 1 không chạy tới bước này. Diff vòng 2 không sửa component trình phát; chưa xác định lỗi có từ `main` hay do story. | Chạy lại ca này trên nhánh và trên `main`. Nếu chỉ nhánh lỗi thì nâng thành major và sửa trước khi merge. | điều phối viên | mới |
| 13 | minor | `tests/e2e/e02-us03-today.spec.ts:15` | Bộ lọc bỏ mọi lỗi console có chữ `DeprecationWarning:`, nên có thể che cảnh báo truy vấn chồng còn sót ở chỗ khác. Chưa xác nhận cảnh báo đã hết sau khi `data.ts` chạy tuần tự. | Chạy lại, xem log WebServer. Nếu hết thì bỏ bộ lọc; nếu còn thì tìm nguồn bằng `node --trace-deprecation`. | implementer | mới |
| 14 | nit | `src/features/today/data.test.ts:479` | Ca "hơn 100 lượt chấm" dùng mock tự mô phỏng lại SQL, không kiểm được truy vấn chạy đúng trên Postgres. | Thêm test tích hợp DB cho truy vấn này khi tiện. | implementer | mới |

Mốc diff của vòng 1: `5d3dbcbb30a9fd2a05211323ca245e6c5c2ac548..21b30ed51f1c207cff7ef63b65c06cacfd97ecdb`.
Mốc diff của vòng 2: `21b30ed..a7dad63`.

## Kiểm tra UI

Vòng 2 không xem lại ảnh (ngoài phạm vi đầu vào). Kết quả vòng 1 cho các màn hình không đổi vẫn giữ.
Chưa kiểm bằng mắt: khối "5 câu điểm thấp nhất" ở 375/768/1280 px (vòng 1 đã yêu cầu ảnh), badge "Đang học dở" trên thẻ bài thay thế.
