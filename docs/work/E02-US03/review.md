---
id: E02-US03
verdict: changes-requested
round: 1
reviewer: claude
updated: 2026-12-27
---

# Review · E02-US03 · vòng 1

## Tóm tắt

Chưa đạt. Phần khung làm đúng: thứ tự ưu tiên bài chính, trang đích sau đăng nhập, RLS và RPC, ô KPI; lint, kiểu, test, build và DB đều xanh.
Vấn đề lớn nhất là khối "5 câu điểm thấp nhất tuần này" có thể hiện sai dữ liệu: điểm của cả đoạn shadow bị gán cho câu đầu đoạn, và `limit 100` bỏ sót câu của người luyện nhiều.
Ngoài ra, bài khác trình độ vẫn nằm dưới tiêu đề "cùng trình độ", app cài (PWA) vẫn mở `/library`, và một spec E2E cũ hỏng do thay đổi URL. Không có blocker; có 5 major.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Thứ tự: học dở → bài mới đúng trình độ, mục tiêu, chưa học, đổi giọng | đạt | `src/features/today/recommend.ts:106-148`; `recommend.test.ts:37,76,129`; E2E `e02-us03-today` đạt (thẻ "Đang học dở" + "Học tiếp") |
| 2. Mục ôn "5 câu điểm thấp nhất tuần này" khi có dữ liệu chấm | chưa đạt | Có khối và ẩn đúng khi rỗng, nhưng dữ liệu sai: phát hiện 1 và 2 (`src/features/today/data.ts:109`) |
| 3. Có 2 bài thay thế cùng trình độ | chưa đạt | Thiếu bài cùng trình độ thì lấp bằng bài khác trình độ: phát hiện 3 (`src/features/today/recommend.ts:169-204`) |
| 4. Số từ đến hạn và phút học hôm nay so với mục tiêu | đạt | `src/features/today/data.ts:104-120,187-196`; `data.test.ts:40,126`; `today-dashboard.test.tsx:62,84` |
| 5. Đăng nhập xong vào `/today` | đạt | `src/lib/auth/next-path.ts:1`; `next-path.test.ts:5`; E2E `e00-us02-auth.spec.ts:58` đạt |
| Kỳ vọng / journey: mở app thấy trang Hôm nay | chưa đạt | Đăng nhập trên web thì đúng, mở từ app đã cài thì vào `/library`: phát hiện 4 |
| Admin: ô "Phiên bắt đầu từ Hôm nay (7 ngày)" | đạt | `src/app/admin/dashboard/page.tsx:124-145`; pgTAP `26_today_session_start.test.sql`; E2E `e02-us03-today`. Số liệu bị đếm thiếu ở một luồng: phát hiện 6 |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | ĐẠT |
| build | ĐẠT |
| schema, seed, skills, pipeline | ĐẠT |
| db (migration, pgTAP, test tích hợp, kiểu DB) | ĐẠT |
| e2e: `e02-us03-today`, `e00-us02-auth`, `e03-us04-player`, `e02-us02-library` | 16 đạt, 3 lỗi: 1 do story này (phát hiện 5), 2 ở phần diff không chạm tới (xem ghi chú) |

Ghi chú E2E:

- Lần chạy đầu có 14 lỗi vì chạm giới hạn gửi thư theo IP mỗi giờ. Kết quả trên là lần chạy lại với `AUTH_EMAIL_IP_MAX_PER_HOUR=1000` cho dev server local. Các spec E2E khác chưa chạy.
- `e00-us02-auth.spec.ts:91` lỗi vì trang thư viện có hai phần tử `role="status"`; `e02-us02-library.spec.ts:56` lỗi vì đòi nút "Bắt đầu" bị khóa, trong khi `origin/main` đã dùng link. Cả hai suy ra từ mã nguồn trên `origin/main`, chưa chạy E2E trên `main`. Không tính vào kết luận của story này.

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/today/data.ts:109` | Truy vấn không lọc `mode`. `shadow_text`, `shadow_blind`, `shadow_passage` lưu điểm **cả đoạn** với `segment_id` là câu đầu đoạn (`src/app/api/speech-assess/route.ts:316-325,350-372,723-735`). Shadow cả đoạn được 40 điểm thì trang ghi câu đầu 40 điểm, kể cả khi câu đó vừa được chấm riêng 95, vì bản ghi đoạn mới hơn nên thắng. `src/features/player/data.ts:242` đã lọc `mode = 'repeat'` khi lấy điểm từng câu. | Thêm `sa.mode = 'repeat'` và test có cả điểm câu lẫn điểm đoạn cho cùng `segment_id`. `cooking.md` mục 7 bước 3 cũng thiếu điều kiện này, cần sửa theo. | điều phối viên (spec), implementer (code) | |
| 2 | major | `src/features/today/data.ts:109` | `order by created_at desc limit 100` cắt theo số lượt chấm **trước** khi gộp theo câu. Mỗi lần chấm thêm một dòng; với hạn mức mặc định 300 giây/ngày và câu vài giây, người luyện đều có thể vượt 100 lượt trong 2–3 ngày. Câu điểm thấp đầu tuần khi đó biến mất, nên danh sách không còn là "thấp nhất tuần này". Truy vấn còn kéo `payload` cả bài lặp lại cho tới 100 dòng. | Gộp trong SQL: `distinct on (lesson_id, segment_id) … order by lesson_id, segment_id, created_at desc`, bỏ `limit 100`; tải `payload` một lần cho mỗi bài. Thêm test DB với hơn 100 lượt chấm. Sửa cả `cooking.md`. | điều phối viên (spec), implementer (code) | |
| 3 | major | `src/features/today/recommend.ts:169-204`, `src/features/today/components/today-dashboard.tsx:255` | Trình độ chỉ dùng để sắp xếp, không dùng để lọc. Đã thử người học B1 với kho B1, A2, C1: bài thay thế trả về là A2 và C1, nằm dưới tiêu đề "Hoặc chọn bài khác cùng trình độ". Trái AC 3 và sai với chữ trên màn hình. | Chỉ lấy bài có `cefr === targetLevel` (0–1 bài khi kho ít, như bảng kiểm thử trong `cooking.md`). Nếu muốn lấp chỗ trống thì chốt lại spec và đổi tiêu đề khi có bài khác trình độ. Sửa kỳ vọng ở `recommend.test.ts:129`. | điều phối viên (chốt spec), implementer | |
| 4 | major | `src/app/manifest.ts:6`, `public/sw.js:8` | `start_url` của PWA vẫn là `/library`, nên người đã cài app mở lên thấy Thư viện. Trái mô tả "mở app là thấy ngay việc cần làm hôm nay" và bước 1 của user journey, đồng thời kéo giảm tỷ lệ 70%. URL dự phòng của service worker khi bấm thông báo cũng còn là `/library`. `cooking.md` bỏ sót hai file này. | Đổi `start_url` và URL dự phòng thành `/today`; thêm vào bản đồ thay đổi; kiểm test liên quan tới manifest và service worker. | điều phối viên (spec), implementer (code) | |
| 5 | major | `tests/e2e/e03-us04-player.spec.ts:35`, `src/app/(app)/lesson/[slug]/page.tsx:32` | Hồi quy test: link "Bắt đầu" nay thêm `?from=library`, nhưng spec cũ đòi URL kết thúc bằng `/learn`. Đã chạy và lỗi: nhận `…/learn?from=library`. Cả ca điều khiển trình phát dừng tại đó nên phần còn lại không được kiểm. | Cập nhật biểu thức URL cho phép `?from=library`, chạy lại spec, rồi chạy toàn bộ E2E để tìm chỗ tương tự. | implementer | |
| 6 | minor | `src/features/today/components/today-dashboard.tsx:230-235`, `src/app/(app)/lesson/[slug]/page.tsx:32` | Từ thẻ Hôm nay bấm "Xem giới thiệu bài" rồi "Bắt đầu" thì phiên bị ghi là `library`, vì trang giới thiệu gắn cứng `from=library`. KPI của story bị đếm thiếu. | Gắn `?from=today` vào link giới thiệu, để trang giới thiệu chuyển tiếp nguồn qua `parseSessionSource`. | điều phối viên (spec), implementer | |
| 7 | minor | `src/features/today/components/today-dashboard.tsx:289-296`, `src/features/today/recommend.ts:169` | Có hai bài học dở thì bài cũ hơn vào khối thay thế với nút "Bắt đầu", không có dấu hiệu đang học dở (đã thử: trả về bài đó). | Kèm trạng thái cho bài thay thế và hiện "Học tiếp" khi đang học dở, "Ôn lại" khi đã xong. | implementer | |
| 8 | minor | `src/lib/privacy/export.ts:10-22` | Bảng mới `lesson_session_start` chứa dữ liệu theo `user_id` nhưng không có trong gói xuất dữ liệu của người học. Xóa tài khoản thì ổn nhờ `on delete cascade`. | Thêm bảng vào `TABLES` và cập nhật `export.test.ts`. | implementer | |
| 9 | minor | `src/app/api/lesson-session/route.ts:59-69` | Chống trùng 30 phút là đọc rồi mới ghi, không khóa: hai tab mở cùng lúc có thể cùng không thấy dòng cũ và cùng ghi, làm lệch KPI. Test hiện chỉ dùng mock tuần tự. | Khóa theo `(user_id, lesson_id)` bằng `pg_advisory_xact_lock` trước khi kiểm tra. | implementer | |
| 10 | minor | `src/features/listening/passes.ts:17`, `src/features/listening/components/lesson-flow.tsx:169-181` | Chưa có unit test cho `wantsShadowing` (nút "Luyện lại" vào bước shadowing) và cho việc chế độ preview không gửi `/api/lesson-session`. | Thêm ca cho `initialView` và cho điều kiện gửi. | implementer | |
| 11 | nit | `src/features/today/components/today-dashboard.tsx:92-95` | Vùng chứa cả "Mục tiêu hôm nay" và "Từ cần ôn" có `aria-label` là "Mục tiêu hôm nay", nên trình đọc màn hình gọi sai thẻ từ vựng. | Đặt nhãn chung hoặc bỏ `aria-label`. | implementer | |

Mốc diff của vòng này: `5d3dbcbb30a9fd2a05211323ca245e6c5c2ac548..21b30ed51f1c207cff7ef63b65c06cacfd97ecdb`.

## Kiểm tra UI

Dựa trên ảnh trong `docs/work/E02-US03/screens/` và kiểm tra tràn ngang của E2E `e02-us03-today` (đạt ở cả ba cỡ).

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/today`, người học mới | đạt | đạt | đạt | Khớp bố cục trong spec. Ở 375 px, menu phải cuộn ngang và mục "Sổ từ" bị cắt sau khi thêm "Hôm nay". Kho local chỉ có 2 bài nên chỉ thấy 1 bài thay thế. |
| `/today`, khối "5 câu điểm thấp nhất" | không kiểm được | không kiểm được | không kiểm được | Chưa có ảnh hay E2E có dữ liệu chấm; mới có test render HTML. Vòng 2 cần ảnh ở cả ba cỡ. |
| `/today`, trạng thái "Học tiếp" | không có ảnh | không có ảnh | không có ảnh | E2E xác nhận nhãn và nút hiển thị ở 1280 px. |
| `/admin/dashboard` | không xem ảnh | đạt | không xem ảnh | Ô KPI thứ ba đúng nhãn, tỷ lệ, trạng thái và dòng phụ; E2E đạt kiểm tra tràn ngang ở cả ba cỡ. |
