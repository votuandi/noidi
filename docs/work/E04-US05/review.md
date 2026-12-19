---
id: E04-US05
verdict: approved
round: 2
reviewer: antigravity
updated: 2026-12-19
---

# Review · E04-US05 · vòng 2

## Tóm tắt

Vòng 2 đã xử lý dứt điểm **1 blocker** (#1: chuyển sang `INSERT ... ON CONFLICT (user_id, lesson_id, attempt_no) DO NOTHING RETURNING ...` và đọc lại lịch sử khi `inserted === null`, tránh abort transaction `25P02` khi double-click trên PostgreSQL thật) và **1 major** (#2: đổi `{clip.error}` thành `{testsCopy.audioError}` trong `ListeningResultView`). Các phát hiện `minor`/`nit` (#3 ở `route.ts`, #4, #5, #6, #7, #9, #10, #11) đều đã được sửa gọn gàng và có kiểm thử bổ sung; chỉ còn #8 (thu hẹp kiểm tra phần tử JSONB) và phần `data.ts` của #3 được hoãn (đều ở mức `minor`, không ảnh hưởng an toàn hay AC). Không phát sinh lỗi mới từ diff vòng 2 (`428d7df..HEAD`). Đủ điều kiện `approved`.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Điểm nghe tổng = trung bình có trọng số: trắc nghiệm 25%, điền từ 25%, chép chính tả 30%, tóm tắt 20%; phần bỏ qua không tính | đạt | `LISTENING_WEIGHTS` & `computeWeightedListeningScore()` tại `src/features/tests/results.ts:5-10,187-202`; gọi từ server tại `src/app/api/listening-result/route.ts`; assert tham số SQL `INSERT` tại `src/app/api/listening-result/route.test.ts:146-166` và `src/features/tests/results.test.ts`. |
| Hiện thống kê nhóm lỗi của bài này so với trung bình 5 bài gần nhất | đạt | `aggregateListeningErrors()` & `compareWithRecentLessons()` tại `src/features/tests/results.ts:217-285`; `SELECT_RECENT_SQL` lấy tối đa 5 bài khác gần nhất; UI kèm icon + chữ và giữ trạng thái trung tính khi bỏ cả `gap` + `dictation` (`src/features/tests/components/listening-result-view.tsx:259-282`). |
| Câu nghe sót được đánh dấu để ưu tiên trong bước shadowing | đạt | `extractMissedSentences()` & `hydrateMissedSentences()` cắt tối đa 5 câu hợp lệ theo transcript; lưu vào `missed_segment_ids` có ràng buộc `cardinality <= 5`; truyền vào `ShadowingStep` kèm thông báo lỗi audio (`src/features/shadowing/components/shadowing-step.tsx:49`). |
| Làm lại bài test được; giữ cả lần đầu và lần cao nhất | đạt | `attempt_no` tăng dần, không có policy/grant `UPDATE`/`DELETE`; xử lý an toàn double-click bằng `ON CONFLICT (user_id, lesson_id, attempt_no) DO NOTHING` (`src/app/api/listening-result/route.ts:255-285`) và test conflict tại `src/app/api/listening-result/route.test.ts:294-324`; UI hiển thị `Lần đầu` & `Cao nhất`. |
| Số liệu ở admin chỉ là số gộp; không hiện được kết quả của một người cụ thể ở trang này | đạt | RLS chỉ cho chủ nhân `SELECT`/`INSERT`; 2 RPC `SECURITY DEFINER` có `set search_path = ''`, kiểm `public.is_admin()`, `revoke ... from public`, `distinct on (user_id)` và khử trùng lặp `missed_segment_ids` bằng `cross join lateral (select distinct seg_id ...)` (`db/migrations/20261219073000_listening_test_result.sql:65-72`). |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (`node scripts/agents/verify.mjs` 8/8 theo báo cáo vòng 2) |
| types | đạt |
| test | đạt (`npm run db:reset`, `verify.mjs db` ĐẠT, `route.test.ts` đã bổ sung 3 ca mới + assert tham số `INSERT`) |
| build | đạt |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | blocker | `src/app/api/listening-result/route.ts:277-311` | Bắt mã lỗi `23505` ngay bên trong `withUser()` (`BEGIN ... COMMIT` không có `SAVEPOINT`). | Thay `try/catch 23505` bằng `INSERT ... ON CONFLICT (user_id, lesson_id, attempt_no) DO NOTHING RETURNING ...` + ca test conflict. | điều phối viên | đã sửa |
| 2 | major | `src/features/tests/components/listening-result-view.tsx:273` | `clip.error` là `boolean`, render `<StateNotice tone="error">{clip.error}</StateNotice>` hiện hộp đỏ rỗng. | Đổi thành `{clip.error ? <StateNotice tone="error">{testsCopy.audioError}</StateNotice> : null}`. | điều phối viên | đã sửa |
| 3 | minor | `src/app/api/listening-result/route.ts:200-235`, `src/features/player/data.ts:208-224` | `cutoff` đi vòng qua JS `Date.toISOString()` cắt microsecond. | So sánh trực tiếp trong SQL bằng `coalesce((select max(created_at) ...), '-infinity'::timestamptz)`. | điều phối viên | đã sửa (route.ts); hoãn (data.ts) |
| 4 | minor | `db/migrations/20261219073000_listening_test_result.sql:70-76` | `unnest(missed_segment_ids)` trong `admin_lesson_listening_stats` không khử trùng lặp trong cùng dòng. | Dùng `cross join lateral (select distinct seg_id ...)`. | điều phối viên | đã sửa |
| 5 | minor | `src/features/tests/components/listening-result-view.tsx:126-162`, `src/features/tests/components/test-step.tsx:89-97` | Thoáng hiện thẻ rỗng khi đang tổng hợp; `queueMicrotask` focus `headingRef` trước commit. | Hiển thị khối đang tổng hợp khi `!latest && isFinalizing`; focus trong `useEffect`. | điều phối viên | đã sửa |
| 6 | minor | `src/features/listening/components/lesson-flow.tsx:209,539` | Dùng chung `timer.current` cho `listen` và `test`. | Khởi tạo lại `timer.current = createActiveTimer()` sau lượt nghe 3. | điều phối viên | đã sửa |
| 7 | minor | `src/features/shadowing/components/shadowing-step.tsx:24,40-90` | Không hiển thị `clip.error` ở mục Câu ưu tiên. | Thêm `StateNotice` khi `clip.error`. | điều phối viên | đã sửa |
| 8 | minor | `src/app/api/listening-result/route.ts:95-114` | `asStored*` chỉ check `Array.isArray(raw.items)`. | Thu hẹp phòng thủ phần tử khi đọc JSONB. | điều phối viên | hoãn |
| 9 | minor | `src/app/api/listening-result/route.test.ts:147-180` | Ca test 4 phần chưa assert tham số SQL `INSERT`; thiếu test `413`, `version > published`, conflict. | Bổ sung assertions và 3 ca test mới. | điều phối viên | đã sửa |
| 10 | minor | `src/features/tests/components/listening-result-view.tsx:240-258` | Khi bỏ cả `gap` và `dictation`, `errorStats` toàn `0` vẫn có thể hiện `"Ít lỗi hơn"`. | Giữ trạng thái trung tính khi bỏ cả `gap` và `dictation`. | điều phối viên | đã sửa |
| 11 | nit | `src/app/api/listening-result/route.ts:343` | Log `console.error` nguyên object lỗi. | Bỏ log object lỗi thô. | điều phối viên | đã sửa |

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Người học · Kết quả bài nghe | đạt | đạt | đạt | Đã sửa #2, #5, #10 |
| Người học · Shadowing ưu tiên | đạt | đạt | đạt | Đã bổ sung #7 |
| Admin · Danh sách & chi tiết | đạt | đạt | đạt | 0 rò rỉ dữ liệu cá nhân |
| Admin · Xem trước (`preview`) | đạt | đạt | đạt | 0 POST `/api/listening-result` |
