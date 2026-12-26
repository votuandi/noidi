---
id: E07-US03
round: 2
verdict: changes-requested
reviewer: codex
updated: 2026-12-26
---

# Review · E07-US03 · Vòng 2

**Cần sửa trước khi duyệt.** Còn 2 blocker và 2 major. Bốn lỗi ảnh hưởng đến số phút thực học, ngày ghi nhận, hạn mức nhắc trong ngày và email dự phòng.

## Đối chiếu vòng 1

| Mã | Trạng thái | Bằng chứng và kết luận |
| --- | --- | --- |
| B1 | đã sửa | `vercel.json:3`, `src/features/habits/config.ts:61-70` tính độ trễ qua nửa đêm và giữ ngày hẹn. `src/features/habits/config.test.ts:41-62` kiểm tra 20:02, 23:46, 23:59 và 00:00. `src/features/habits/dispatch.test.ts:79-91` bỏ qua ngày đã đủ phút. Lịch chạy mỗi 5 phút nên hẹn 20:02 được xét lúc 20:05. |
| B2 | đã sửa | `db/migrations/20261226180000_daily_goal_reminders.sql:51-54`, `src/features/habits/dispatch.ts:162-179,209-236,272-277` giữ chỗ trước khi gửi, chặn trùng theo ngày hẹn và giữ `pending` khi chưa rõ kết quả. `src/features/habits/dispatch.test.ts:92-135` kiểm tra cron song song, mất phản hồi và lỗi ghi log sau SMTP. Xem B5 về hai ngày hẹn khác nhau. |
| B3 | đã sửa | `db/migrations/20261226180000_daily_goal_reminders.sql:19`, `src/app/api/push/subscribe/route.ts:61-89` bảo đảm một chủ và giới hạn sửa/xóa theo phiên. `src/app/(app)/settings/habit-settings-card.tsx:13-38,61-67` kiểm tra đúng máy, thay đăng ký cũ khi bật cho B. `src/app/(app)/settings/habit-settings-card.test.tsx:34-71` và `src/app/api/push/subscribe/route.test.ts:106-145` bao phủ hai giá trị count và admin A → B. |
| B4 | chưa sửa | `src/app/api/activity/route.ts:32-38,47-80` từ chối recording và khóa theo người dùng. `src/features/habits/activity.ts:32-40` vẫn cấp lại giây cho gói cũ. `src/features/habits/activity.test.ts:20-30` còn kỳ vọng 125 giây cho các gói 120 giây gửi cùng lúc. |
| M1 | chưa sửa | `src/app/api/activity/route.ts:58-75`, `src/features/habits/activity.ts:36-40` chia theo lúc DB nhận gói. `src/app/api/activity/route.test.ts:70-93` chỉ chứng minh trường hợp đến đúng lúc 00:00:05. |
| M2 | đã sửa | `src/app/api/activity/route.ts:86-87`, `src/features/habits/dispatch.ts:118-119`, `src/features/progress/data.ts:162-167` cùng lấy từ `current_date - 400`. `src/app/api/activity/route.test.ts:94-113` kiểm tra chuỗi 61 ngày. Vẫn có giới hạn lịch sử chung. |
| M3 | đã sửa | `src/app/api/push/subscribe/route.ts:49-53,74-78`, `src/features/habits/dispatch.ts:62-66,101-104,249-259,285-286` giới hạn 10 thiết bị, 3 yêu cầu đồng thời và 200 người mỗi lô. `src/features/habits/dispatch.test.ts:136-151` kiểm tra người kế tiếp. Con trỏ chỉ tồn tại trong lượt chạy, chưa chứng minh khả năng tiếp tục sau timeout. |
| m1 | đã sửa | `db/migrations/20261226180000_daily_goal_reminders.sql:85-90` gán lại cả múi giờ và ngày. `db/tests/24_daily_goal_reminders.test.sql:59-62` so kết quả khi có log với Asia/Ho_Chi_Minh. |

## Tiêu chí chấp nhận

| AC | Kết quả | Căn cứ |
| --- | --- | --- |
| AC1 · Phút phát và ghi âm thực, loại thời gian treo | Chưa đạt | B4 còn cộng trùng audio. API đã từ chối nguồn recording tại `src/app/api/activity/route.ts:35-37`. |
| AC2 · Nghỉ một ngày mỗi tuần | Đạt trong phạm vi lịch sử chung | Giữ kết luận vòng 1 về quy tắc tuần. M2 đã đồng nhất khoảng truy vấn và kiểm tra chuỗi 61 ngày. |
| AC3 · Push PWA Android/iOS, dự phòng email | Chưa đạt | B3 đã xử lý quyền sở hữu endpoint. M4 làm mất email dự phòng. Chưa có bằng chứng nhận Push thật trên hai nền tảng. |
| AC4 · Tối đa một nhắc mỗi ngày, tắt hoàn toàn | Chưa đạt | `src/features/habits/dispatch.ts:215-225` kiểm tra lại công tắc và giữ chỗ theo ngày hẹn. B5 cho phép hai lần gửi trong cùng ngày địa phương. |
| AC5 · Ngày theo múi giờ người học | Chưa đạt | B1 đã giữ ngày hẹn. M1 vẫn ghi sai ngày khi gói nghe tới trễ. |
| Admin · Chỉ gửi thử cho mình, đếm nhắc thật | Đạt trong phạm vi kiểm tra | `src/features/habits/dispatch.ts:141-160,184-206` tách lần thử theo người dùng truyền vào. `db/tests/24_daily_goal_reminders.test.sql:59-62` chỉ đếm lần gửi thật thành công. |

## Blocker

### B4 · Gửi lại cùng gói vẫn tăng phút học

Tại `src/features/habits/activity.ts:32-40`, nếu gói đầu được cộng 15 giây và gửi lại sau 10 giây, lần hai được cộng thêm `min(15, 10 + 5) = 15` giây. Khi có sẵn 570 giây, chỉ nghe thêm 15 giây đã có thể chạm mục tiêu 600 giây. Khóa tại `src/app/api/activity/route.ts:47-63` tuần tự hóa thao tác nhưng không nhận diện khoảng phát đã ghi. Test Postgres tại `src/app/api/activity/route.test.ts:135-148` chỉ kiểm tra gửi sát nhau và chấp nhận tổng lớn hơn 120.

Cần nhận diện gói gửi lại và loại phần giao nhau giữa các khoảng phát của cùng người dùng trong giao dịch, có đối soát với đồng hồ server. Kiểm thử một gói gửi lại sau 10 giây và hai tab phát chồng nhau một phần. Tổng phải bằng thời lượng hợp các khoảng phát.

### B5 · Hồi quy mới, hai nhắc thật trong cùng ngày địa phương

Đặt lịch 23:59 ngày 25. Lượt 00:00 ngày 26 gửi thành công và ghi ngày 25 theo `src/features/habits/config.ts:63-68`. Lúc 00:01 đổi giờ nhắc sang 00:05 và vẫn chưa đủ phút. Lượt 00:05 giữ chỗ cho ngày 26 tại `src/features/habits/dispatch.ts:215-225`. Cả hai dòng đều hợp lệ theo chỉ mục tại `db/migrations/20261226180000_daily_goal_reminders.sql:51-54`. Người học nhận hai nhắc cách nhau năm phút.

Tách ngày dùng để xét mục tiêu khỏi ngày địa phương dùng để giới hạn gửi. Giữ chống trùng cho cùng lịch hẹn qua nửa đêm và bảo đảm hạn mức ngày gửi một cách nguyên tử. Kiểm thử hai lượt trên với thay đổi giờ ở giữa, kỳ vọng đúng một lần gọi nhà cung cấp cho một thiết bị.

## Major

### M1 · Gói đến trễ vẫn chuyển phút sang ngày mới

Với 590 giây ngày 25, nghe từ 23:59:50 đến 00:00:05 rồi gói đến lúc 00:00:15. `src/app/api/activity/route.ts:58-75` truyền 15 giây kể từ nửa đêm vào `src/features/habits/activity.ts:36-40`. Toàn bộ 15 giây vào ngày 26. Ngày 25 chỉ có 590 thay vì 600 giây, làm sai cả chuỗi và quyết định gửi nhắc.

Dùng mốc kết thúc phát có kiểm tra độ trễ và giới hạn phía server, chia khoảng thực phát tại nửa đêm theo hồ sơ. Mở rộng test tại `src/app/api/activity/route.test.ts:70-93` với độ trễ 10 giây, kiểm tra 600/5 giây và chuỗi tương ứng.

### M4 · Hồi quy mới, lỗi DNS trước khi kết nối chặn email dự phòng

`src/lib/push/web-push.ts:227-244` đặt `attempted = true` trước `req.end(data)`. Khi tra DNS thất bại hoặc bị bộ lọc từ chối, chưa có kết nối tới nhà cung cấp nhưng lỗi vẫn mang `ambiguous: true`. Nếu đây là thiết bị duy nhất, `src/features/habits/dispatch.ts:67-70,113-115,162-178` bỏ email và giữ `pending`, chặn cả các lượt sau. Mock DNS hỗn hợp tại `src/lib/push/web-push.test.ts:143-161` đã mô phỏng đường lỗi này nhưng chỉ kiểm tra cờ bất định cho timeout.

Phân biệt lỗi chắc chắn xảy ra trước khi gửi với mất phản hồi sau khi có thể đã gửi. Kiểm thử DNS bị từ chối với SMTP đã cấu hình, kỳ vọng gửi đúng một email và ghi `sent`. Giữ kiểm thử timeout sau khi gửi, kỳ vọng không chuyển kênh.

## Minor

Không còn phát hiện minor.

## Phạm vi xác minh

Review tĩnh chỉ dựa trên review vòng 1, implement-report và diff đã lọc từ `55ab0da` đến HEAD. Không chạy lại test, DB, build hay UI. Theo `docs/work/E07-US03/implement-report.md:29-30`, kiểm thử vòng sửa dùng schema tạm, chưa thử Push/SMTP thật và migration được sửa tại chỗ. DB đã áp bản cũ cần cập nhật schema trước khi chạy mã mới.
