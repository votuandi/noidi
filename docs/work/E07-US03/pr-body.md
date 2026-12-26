## E07-US03 · Mục tiêu ngày, streak và nhắc học

Story: [E07-US03](https://github.com/votuandi/noidi/blob/story/e07-us03-muc-tieu-ngay-streak-va-nhac-hoc/docs/plan/stories/E07-US03.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e07-us03-muc-tieu-ngay-streak-va-nhac-hoc/docs/work/E07-US03/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e07-us03-muc-tieu-ngay-streak-va-nhac-hoc/docs/work/E07-US03/cooking.md)

### Tóm tắt

Triển khai mục tiêu học mỗi ngày (10/15/20 phút), chuỗi ngày học (streak) cho phép nghỉ 1 ngày mỗi tuần theo múi giờ người học, đo thời gian học thực từ audio đang phát và ghi âm (không tính thời gian treo), và hệ thống nhắc học hằng ngày qua PWA Web Push (RFC 8291 + VAPID) tự động chuyển sang email nếu chưa cài/gửi đẩy thất bại. Bổ sung khối **Nhắc học hôm nay** cùng nút **Gửi nhắc thử** (chỉ gửi tới chính admin đang đăng nhập) trên `/admin/dashboard`.

### Tiêu chí chấp nhận

- [x] Phút học tính từ thời gian audio phát và thời gian ghi âm, không tính thời gian treo — `ActivePlaybackTracker`, `POST /api/activity`, `recordSpeechProgress` dùng `active_seconds` (`activity.test.ts`, `api/activity/route.test.ts`, `record.test.ts`).
- [x] Mỗi tuần được nghỉ 1 ngày mà không mất streak — `computeStreakStatus` / `computeStreakDays` theo tuần Thứ Hai–Chủ Nhật (`metrics.test.ts`).
- [x] Thông báo đẩy qua PWA đã cài (Android, iOS); không cài được thì nhắc qua email — `manifest.ts`, `public/sw.js`, `src/lib/push/web-push.ts`, `/api/push/subscribe`, `dispatch.ts` (`web-push.test.ts`, `dispatch.test.ts`, `email.test.ts`).
- [x] Không gửi quá một nhắc mỗi ngày; tắt được hoàn toàn — `profile.reminder_enabled` + partial unique index `reminder_log_once_per_day_idx` (`24_daily_goal_reminders.test.sql`, `dispatch.test.ts`).
- [x] Ngày tính theo múi giờ của người học — `profile.timezone` (IANA) dùng thống nhất cho `daily_activity`, streak, thanh tiến độ ngày và cron `send-reminders` (`config.test.ts`, `metrics.test.ts`).
- [x] Admin dashboard có ô số nhắc đã gửi hôm nay và nút **Gửi nhắc thử** chỉ gửi tới chính admin đang đăng nhập — `admin_reminder_stats_today`, `POST /api/admin/reminders/test`, `TestReminderCard` (`24_daily_goal_reminders.test.sql`, `admin/reminders/test/route.test.ts`, kiểm tra thực tế với Mailpit).

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
npm run db:check
npm run check
npm run build
```

Kiểm tra tay:
1. Đăng nhập và mở `/settings`: chọn mục tiêu `10 phút`, chọn múi giờ, bật nhắc học và lưu.
2. Mở `/progress`: kiểm tra thẻ **Mục tiêu hôm nay** (`0 / 10 phút`), huy hiệu streak và nhãn ngày nghỉ tuần.
3. Mở `/admin/dashboard`: xem khối **Nhắc học hôm nay** và bấm **Gửi nhắc thử** → kiểm tra thư trong Mailpit (`http://127.0.0.1:55080`).

### Giao diện

Đã kiểm tra bằng Playwright Chromium trên bản build production ở 375 / 768 / 1280 px cho `/settings`, `/progress`, `/admin/dashboard`: không tràn ngang, 0 lỗi console/pageerror, các luồng lưu cài đặt và gửi nhắc thử đều hoạt động đúng.

### Thay đổi dữ liệu / môi trường

- Migration: `db/migrations/20261226180000_daily_goal_reminders.sql` (thêm `profile.reminder_enabled`, `daily_activity.active_seconds`, bảng `push_subscription`, `reminder_log`, RPC `admin_reminder_stats_today`) + pgTAP `db/tests/24_daily_goal_reminders.test.sql` + cập nhật `src/lib/db/types.ts`.
- Biến môi trường mới (đã ghi vào `.env.example`): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NOIDI_PUSH_FAKE=0`.
- Cron mới trong `vercel.json`: `/api/cron/send-reminders` (`*/15 * * * *`).

### Rủi ro và việc còn lại

- Cần cấu hình bộ khóa VAPID (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) trên môi trường staging/production để bật kênh đẩy PWA; khi chưa cấu hình, hệ thống fail-closed cho Push và tự động fallback sang Email.
- Phần đặt mục tiêu trong Onboarding sẽ tái sử dụng `src/features/habits/` và `updateHabitSettingsAction` ở E02-US01.

### Trước khi merge

- [x] Đã kiểm tra giao diện 375/768/1280 px trên bản build local
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [x] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

Đã duyệt (`verdict: approved`) sau 3 vòng review độc lập (đã xử lý toàn bộ B1–B5, M1–M4, m1).
