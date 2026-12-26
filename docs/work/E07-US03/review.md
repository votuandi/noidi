---
id: E07-US03
round: 1
verdict: changes-requested
reviewer: codex
updated: 2026-12-26
---

# Review · E07-US03 · Vòng 1

**Cần sửa trước khi duyệt.** Có 4 blocker, 3 major và 1 minor. Rủi ro chính là bỏ lịch nhắc cuối ngày, gửi trùng sau lỗi, dùng chung đăng ký Push giữa các tài khoản và cộng phút khi chưa học.

## Đối chiếu tiêu chí chấp nhận

| AC | Kết quả | Bằng chứng trong diff |
| --- | --- | --- |
| AC1 · Phút phát và ghi âm thực, loại thời gian treo | Chưa đạt | `src/features/player/components/lesson-player.tsx:176-206` xử lý pause, seek, waiting và dọn timer. `src/features/habits/activity.test.ts:3-18` kiểm tra khoảng treo và phần lẻ. `src/features/progress/record.ts:91-119` cộng giây ghi âm theo ngưỡng 60. API vẫn chấp nhận thời gian khai trùng (B4) và ghi sai ngày ở nửa đêm (M1). |
| AC2 · Nghỉ một ngày mỗi tuần | Đạt quy tắc tuần, còn sai lệch API | `src/features/progress/metrics.ts:243-269,335-336` bỏ qua hôm nay nếu chưa đạt, dừng khi có ngày nghỉ thứ hai cùng tuần. `src/features/progress/metrics.test.ts:18-38,240-267` kiểm tra khoảng nghỉ, Chủ nhật sang thứ Hai và ngưỡng phút. Xem M2 về chuỗi dài. |
| AC3 · Push PWA Android/iOS, dự phòng email | Chưa đạt | `src/app/manifest.ts:2-16`, `public/sw.js:10-40`, `src/features/habits/dispatch.test.ts:50-65` có manifest, xử lý thông báo, kiểm tra 410 và email. B1 và B3 ảnh hưởng nhận nhắc. Chưa có bằng chứng nhận Push thật trên hai nền tảng. |
| AC4 · Tối đa một nhắc mỗi ngày, tắt hoàn toàn | Chưa đạt | `src/app/(app)/settings/actions.ts:47-71` lưu công tắc. `src/features/habits/dispatch.ts:187-205` đọc lại trạng thái sau khóa. `db/tests/24_daily_goal_reminders.test.sql:13-19` chứng minh tính duy nhất của dòng thành công. B2 vẫn cho phép gửi trùng. |
| AC5 · Ngày theo múi giờ người học | Chưa đạt ở biên ngày | `src/features/habits/config.test.ts:21-39` kiểm tra hai múi giờ cùng thời điểm. Chưa bao phủ lịch cuối ngày và khoảng nghe qua nửa đêm (B1, M1). |
| Hành trình admin · Chỉ gửi thử cho mình, đếm nhắc thật | Đạt ở route và RPC, còn rủi ro thiết bị dùng chung | `src/app/api/admin/reminders/test/route.test.ts:10-29` thử giả mạo người nhận và kiểm tra phiên. `db/tests/24_daily_goal_reminders.test.sql:37-50` kiểm quyền và số liệu loại bản thử. B3 ảnh hưởng đích Push thực tế. |

## Phát hiện

### Blocker

**B1 · Một số giờ nhắc hợp lệ không bao giờ được gửi** — `vercel.json:3`, `src/features/habits/config.ts:61-65`, `src/features/habits/dispatch.ts:177-184`.

Ở Asia/Ho_Chi_Minh, đặt 23:50. Lượt 23:45 còn sớm, lượt 00:00 đã có `localMinutes = 0` nên không thỏa điều kiện. Lỗi lặp mỗi ngày, cả email và Push đều bị bỏ qua. Giờ 20:02 cũng phải đợi đến 20:15 dù story yêu cầu thử sau hai phút. Cần lập lịch đủ mịn cho giờ chọn theo phút hoặc xử lý lịch đến hạn giữa hai lượt chạy với quy tắc rõ về ngày gửi, ngày kiểm tra tiến độ và hạn mức. Kiểm thử chuỗi lượt chạy thực cho 20:02, 23:46, 23:59 và 00:00, gồm cả trường hợp đã đạt mục tiêu.

**B2 · Gửi ra ngoài trước khi có bản ghi bền vững chống gửi trùng** — `src/features/habits/dispatch.ts:105-135,187-221`, `src/lib/push/web-push.ts:223-232`, `db/migrations/20261226180000_daily_goal_reminders.sql:50-53`.

Nếu SMTP nhận thư lúc 20:00 rồi ghi log hoặc commit lỗi, lượt 20:15 không thấy dòng `sent` nên gửi lại. Khóa giao dịch đã được giải phóng. Tương tự, nếu Push đã nhận nhưng phản hồi bị mất, timeout được quy về thất bại và kích hoạt email ngay. Cần lưu quyền gửi duy nhất theo người/ngày trước I/O, phân biệt kết quả chưa rõ với từ chối chắc chắn và chỉ chuyển kênh khi xác định chưa gửi. Giữ luồng thử riêng. Kiểm thử hai cron đồng thời, lỗi sau khi nhà cung cấp nhận và mất phản hồi, đếm số lần gọi dịch vụ. `src/features/habits/dispatch.test.ts:80-83` hiện ném 23505 ở lần gọi `one` đầu tiên, trước bước gửi.

**B3 · Đăng ký Push của trình duyệt có thể gắn với hai tài khoản** — `src/app/(app)/settings/habit-settings-card.tsx:33-35,67-85`, `src/app/api/push/subscribe/route.ts:46-62`, `db/migrations/20261226180000_daily_goal_reminders.sql:9-18`.

A bật Push, sau đó B đăng nhập trên cùng trình duyệt khi subscription còn hiệu lực. Nếu B chưa có thiết bị, thao tác bật có thể nhận lại endpoint của A với cùng khóa ứng dụng. Khóa duy nhất theo cặp cho phép lưu cả A và B. Nếu B đã có thiết bị khác, chỉ cần `count > 0` là UI báo máy này đã bật. B bấm tắt có thể hủy subscription của A ở trình duyệt dù DELETE của B không xóa dòng A. RLS cách ly dòng DB nhưng thiết bị vẫn có thể nhận bài gợi ý của tài khoản khác. Cần xác minh endpoint hiện tại thuộc phiên, đảm bảo mỗi endpoint có một chủ và xử lý đổi tài khoản bằng quy trình hủy/đăng ký lại an toàn. Kiểm thử A → B với cả hai giá trị count, kể cả A là admin, và xác nhận B không thể vô hiệu hóa đăng ký của A qua UI.

**B4 · API cho cộng đủ mục tiêu trong vài giây** — `src/app/api/activity/route.ts:33-53`, `src/features/progress/record.ts:111-118`.

Năm yêu cầu hợp lệ liên tiếp, mỗi yêu cầu 120 giây, đủ ghi 10 phút cho chính phiên đó dù chưa phát audio. Hai tab gửi cùng khoảng thời gian cũng cộng hai lần. Nguồn `recording` được chấp nhận độc lập với đường ghi âm phía server. Trần bốn giờ không bảo vệ ngưỡng 10–20 phút. Cần đối soát khoảng thời gian bằng mốc phía server, loại lặp/chồng lấn nguyên tử theo người dùng và chọn một nguồn tin cậy cho mỗi bản ghi âm. Thêm kiểm thử gửi lại và gửi đồng thời trên DB thật. `src/app/api/activity/route.test.ts:33-52` trả sẵn 14.400 giây từ mock, chưa thực thi phép cộng.

### Major

**M1 · Dồn thời gian trước nửa đêm sang ngày mới** — `src/features/player/components/learner-player.tsx:15-18`, `src/app/api/activity/route.ts:47-53`.

Người học có 590 giây rồi nghe từ 23:59:50 đến 00:00:05. Gói 15 giây chỉ mang số giây và nguồn. Server ghi cả 15 vào ngày mới, khiến ngày cũ thiếu 10 giây để đạt mục tiêu. Cần tách khoảng nghe tại nửa đêm của múi giờ hồ sơ, kiểm tra giới hạn thời gian phía server và giữ ngày gốc khi gói tới trễ. Kiểm thử kỳ vọng 600 giây ngày cũ, 5 giây ngày mới và streak tương ứng.

**M2 · API cắt chuỗi ở 60 ngày** — `src/app/api/activity/route.ts:59-72`, `src/features/habits/dispatch.ts:115-128`, `src/features/progress/metrics.ts:255-264`.

Với 61 ngày đạt liên tiếp tính cả hôm nay, API trả 60 còn email tính 61. Đây là chênh lệch giữa các cửa sổ truy vấn ngay trong cooking. Dùng cùng phạm vi lịch sử cho các nơi tính chuỗi hoặc trả rõ dữ liệu bị giới hạn. Kiểm thử 61 ngày và một ngày nghỉ sát biên truy vấn.

**M3 · Không giới hạn số đích Push hay số kết nối đồng thời của một tài khoản** — `src/app/api/push/subscribe/route.ts:46-58`, `src/features/habits/dispatch.ts:49-72,176-187`, `src/app/api/cron/send-reminders/route.ts:4`.

Mỗi endpoint khác nhau tạo thêm một dòng. Cron đọc toàn bộ rồi gọi `Promise.all` cho mọi thiết bị trong khi xử lý từng người tuần tự. Một tài khoản có nhiều đăng ký có thể làm cạn kết nối hoặc kéo dài lượt chạy quá 300 giây, khiến người sau bị bỏ qua. Cần giới hạn thiết bị theo tài khoản khi ghi, giới hạn đồng thời khi gửi và chia lô có thể tiếp tục. Kiểm thử nhiều endpoint chậm cùng một người dùng khác đến hạn.

### Minor

**m1 · RPC dùng lại múi giờ sai sau khi bắt lỗi** — `db/migrations/20261226180000_daily_goal_reminders.sql:84-96`.

Khi `p_tz` không hợp lệ, nhánh ngoại lệ chỉ sửa `v_today`. Với dữ liệu log, điều kiện lọc tiếp tục dùng `v_tz` sai và có thể ném lại lỗi. Gán lại `v_tz` trước khi tính ngày dự phòng. Thêm pgTAP so kết quả với Asia/Ho_Chi_Minh khi có dòng log. Dashboard hiện truyền hằng hợp lệ tại `src/features/admin/data.ts:755-758`.

### Nit

Không có.

## Bảo mật, Next.js 16 và React 19

- **Phiên và dữ liệu.** Các route ghi kiểm Origin và phiên tại `src/app/api/activity/route.ts:18-25`, `src/app/api/push/subscribe/route.ts:14-25` và `src/app/api/admin/reminders/test/route.ts:7-12`. Admin lấy người nhận từ phiên. RLS và quyền ghi tại `db/migrations/20261226180000_daily_goal_reminders.sql:26-33,55-61` có kiểm thử A/B tại `db/tests/24_daily_goal_reminders.test.sql:27-45`. Export lọc theo phiên và bỏ lỗi nội bộ tại `src/lib/privacy/export.ts:82-85`. Chính sách cũ của daily_activity nằm ngoài diff.
- **SSRF và cấu hình.** `src/lib/push/web-push.ts:13-54,174-205` lọc HTTPS, IP trực tiếp và toàn bộ địa chỉ DNS ngay trong kết nối, không tự theo redirect. `src/lib/push/web-push.test.ts:88-115` kiểm địa chỉ tĩnh và thiếu khóa. Cần bổ sung mock DNS trả hỗn hợp địa chỉ công khai/nội bộ và phản hồi 3xx. `src/app/api/cron/send-reminders/route.ts:11-27` từ chối secret thiếu/ngắn, so sánh an toàn và tắt cache. `src/lib/push/web-push.ts:57-79` kiểm cặp khóa, chỉ bật giả lập với chuỗi `1`. Không thấy khóa thật trong phần cấu hình thay đổi.
- **Server/client và UI.** `src/app/(app)/settings/page.tsx:14-33` đọc song song sau xác thực. `src/app/(app)/settings/actions.ts:47-71` xác thực lại và làm mới cả hai đường dẫn. `src/features/admin/components/test-reminder-card.tsx:1-6` chỉ nhập kiểu từ bộ gửi. `src/app/admin/dashboard/page.tsx:250-253` có Suspense. Tracker dùng ref và dọn listener. `src/features/progress/components/daily-goal-card.tsx:43-55` giới hạn giá trị ARIA, giữ số phút thật và hỗ trợ giảm chuyển động. Không thấy lỗi API framework rõ ràng trong các đoạn thay đổi.
- **Giới hạn xác minh.** Review tĩnh theo danh sách nguồn được phép. Không chạy lại test, build, DB hay UI. Kết quả Chromium 375/768/1280, Mailpit và build lấy từ `docs/work/E07-US03/implement-report.md:15-21`. Cần xác nhận cài PWA, bật/tắt, nhận và mở bài trên Android/iOS, cùng đường dự phòng khi không có subscription. Test render tĩnh tại `src/app/(app)/settings/habit-settings-card.test.tsx:14-32` chưa thực hiện các thao tác này.
