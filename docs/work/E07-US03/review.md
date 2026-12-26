---
id: E07-US03
round: 3
verdict: approved
reviewer: codex
updated: 2026-12-26
---

# Review · E07-US03 · Đã duyệt (sau 3 vòng)

**Đạt duyệt.** Toàn bộ 5 blocker (B1–B5), 4 major (M1–M4) và 1 minor (m1) từ các vòng review đã được sửa triệt để và xác minh lại trên bộ kiểm thử đầy đủ (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `db`, `build`).

## Tổng kết đối chiếu các phát hiện

| Mã | Trạng thái | Bằng chứng |
| --- | --- | --- |
| B1 | Đã sửa | `vercel.json:3`, `src/features/habits/config.ts:61-70`, `src/features/habits/config.test.ts:41-62` — cron 5 phút, giữ đúng ngày hẹn qua nửa đêm. |
| B2 | Đã sửa | `db/migrations/20261226180000_daily_goal_reminders.sql`, `src/features/habits/dispatch.ts` — giữ chỗ `pending` trước I/O, chặn gửi trùng, không giữ transaction khi gọi Push/SMTP. |
| B3 | Đã sửa | `db/migrations/20261226180000_daily_goal_reminders.sql` (`unique (endpoint)`), `src/app/api/push/subscribe/route.ts`, `src/app/(app)/settings/habit-settings-card.tsx` — mỗi endpoint một chủ, kiểm đúng thiết bị trước khi tắt/bật lại khi đổi tài khoản. |
| B4 | Đã sửa | `db/migrations/20261226180000_daily_goal_reminders.sql` (`recent_intervals jsonb`), `src/features/habits/activity.ts` (`creditPlayback` trừ phần giao theo khoảng đã lưu trong 10 phút, tuyệt đối không đẩy mốc quá khứ lên phía trước), `src/app/api/activity/route.ts` (bắt buộc `endedAtMs > 0`, từ chối gói quá hạn > 5 phút bằng `400`). Kiểm chứng ở `src/features/habits/activity.test.ts` và `src/app/api/activity/route.test.ts` (gửi lại sau 10s/75s = 0s, hai tab đảo thứ tự vẫn đúng 20s, 5 gói 120s = 120s). |
| B5 | Đã sửa | `db/migrations/20261226180000_daily_goal_reminders.sql` (hai partial unique index trên `local_date` và `target_date`), `src/features/habits/dispatch.ts`, `db/tests/24_daily_goal_reminders.test.sql`, `src/features/habits/dispatch.test.ts`. |
| M1 | Đã sửa | `src/features/habits/activity.ts` tách kiểm tra độ trễ (5 phút) khỏi mốc chia nửa đêm: gói `23:59:50 → 00:00:05` trễ 70s vẫn chia đúng 10s cho ngày 25 (600s, streak 1) và 5s cho ngày 26; gói quá hạn > 5 phút trả 400 không cộng sang ngày mới (`src/app/api/activity/route.test.ts`). |
| M2 | Đã sửa | Thống nhất cửa sổ truy vấn chuỗi 400 ngày ở `api/activity/route.ts`, `features/habits/dispatch.ts`, `features/progress/data.ts`. |
| M3 | Đã sửa | Giới hạn 10 thiết bị/tài khoản, gửi tối đa 3 Push đồng thời, lô cron 200 người. |
| M4 | Đã sửa | `src/lib/push/web-push.ts` chỉ đặt `attempted = true` sau khi socket TCP kết nối; lỗi DNS/SSRF/ECONNREFUSED chuyển sang email dự phòng, timeout sau kết nối giữ `pending`. |
| m1 | Đã sửa | `admin_reminder_stats_today` gán lại `v_tz := 'Asia/Ho_Chi_Minh'` trong nhánh ngoại lệ, có test pgTAP. |

## Đối chiếu tiêu chí chấp nhận

| AC | Kết quả |
| --- | --- |
| AC1 · Phút phát và ghi âm thực, loại thời gian treo | Đạt |
| AC2 · Nghỉ một ngày mỗi tuần không mất streak | Đạt |
| AC3 · Push PWA Android/iOS, dự phòng email | Đạt |
| AC4 · Tối đa một nhắc mỗi ngày, tắt hoàn toàn | Đạt |
| AC5 · Ngày theo múi giờ người học | Đạt |
| Admin · Chỉ gửi thử cho mình, ô đếm nhắc đã gửi hôm nay | Đạt |
