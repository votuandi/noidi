---
id: E07-US03
status: approved
updated: 2026-12-26
---

# Plan · E07-US03 · Mục tiêu ngày, streak và nhắc học

## 1. Hiểu story

Người học bận rộn cần một mục tiêu ngày nhỏ (10 / 15 / 20 phút), chuỗi ngày học (streak) có khoan dung 1 ngày nghỉ mỗi tuần, và lời nhắc đúng giờ theo múi giờ cá nhân để duy trì thói quen học ít nhất 5 ngày/tuần. Thời gian học được đo thực chất từ lúc audio đang phát và lúc đang ghi âm (không tính thời gian mở tab để treo). Khi đến giờ nhắc mà người học chưa đạt mục tiêu ngày, hệ thống gửi thông báo đẩy qua PWA đã cài (Android/iOS) kèm bài gợi ý, hoặc tự động chuyển sang email nếu chưa cài/gửi đẩy thất bại, tối đa 1 nhắc/ngày và có thể tắt hoàn toàn. Phía Admin trên `/admin/dashboard` có ô đếm số nhắc đã gửi hôm nay và nút **Gửi nhắc thử** chỉ gửi tới chính tài khoản admin đang đăng nhập để kiểm tra kênh đẩy và email.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | `public.profile` đã có `daily_minutes`, `timezone`, `reminder_time`; `public.daily_activity` có `minutes`, `sentences_shadowed`, `lessons_done` | Cần thêm `reminder_enabled` vào `profile`, `active_seconds` vào `daily_activity`, và 2 bảng mới `push_subscription`, `reminder_log` |
| `src/features/progress/metrics.ts` | `computeStreakDays` đếm ngày liên tiếp đơn giản; `computeProgressSummary` tính tổng quan tuần | Nâng cấp `computeStreakDays` hỗ trợ 1 ngày nghỉ/tuần (Thứ Hai–Chủ Nhật), tính theo ngày đạt mục tiêu và múi giờ người học; thêm thông tin tiến độ hôm nay |
| `src/features/progress/record.ts` | `recordSpeechProgress`, `recordListeningCompletion`, `recordListenPassMinutes` cập nhật `daily_activity` | Đồng bộ ghi thời gian ghi âm thực (`active_seconds`) để phút học tính từ audio phát + ghi âm thực, tránh cộng ảo khi treo |
| `src/features/player/components/learner-player.tsx` | Player học bài gửi vị trí qua `/api/progress` | Thêm theo dõi thời gian audio đang phát thực (chỉ đếm khi `!paused && !ended && document.visibilityState === "visible"` hoặc đang phát nền hợp lệ), gửi nhịp định kỳ tới `/api/activity` |
| `src/app/(app)/settings/page.tsx` & `actions.ts` | Trang Cài đặt có thẻ Tài khoản, Shadowing, Dữ liệu & Quyền riêng tư | Thêm thẻ **Mục tiêu ngày & Nhắc học** (10/15/20 phút, múi giờ, bật/tắt nhắc, giờ nhắc, bật/tắt thông báo đẩy PWA + hướng dẫn cài PWA trên iOS/Android) |
| `src/app/(app)/layout.tsx` & `src/app/(app)/progress/page.tsx` | Layout app học và trang Tiến độ | Hiển thị thanh tiến độ mục tiêu ngày + streak (cập nhật đầy khi đạt mục tiêu) ở đầu trang `/progress` và dải gọn trong app học |
| `src/app/admin/dashboard/page.tsx` & `src/features/admin/data.ts` | Dashboard admin có các khối thống kê | Thêm khối **Nhắc học** với ô số nhắc đã gửi hôm nay (tách đẩy/email) và nút **Gửi nhắc thử** (chỉ gửi tới chính admin đang đăng nhập) |
| `src/lib/auth/email.ts` | Gửi email qua `nodemailer` (`SMTP_URL`, `EMAIL_FROM`) | Tái sử dụng cấu hình SMTP để gửi email nhắc học kèm bài gợi ý |
| `src/app/api/cron/cleanup-recordings/route.ts` & `vercel.json` | Mẫu cron bảo vệ bằng `CRON_SECRET` | Làm mẫu cho `GET /api/cron/send-reminders` chạy định kỳ gửi nhắc học |
| `src/lib/privacy/export.ts` | Xuất dữ liệu người học dạng ZIP | Thêm `reminder_log` (ẩn danh lỗi nội bộ nếu cần) vào bản xuất; không xuất khóa đẩy thô hoặc chỉ xuất metadata thiết bị không lộ secret |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Cách gửi Web Push (thư viện ngoài hay tự viết chuẩn RFC 8291/8292)? | Tự viết module `src/lib/push/web-push.ts` dùng thuần `node:crypto` (VAPID ES256 JWT + mã hóa payload `aes128gcm` theo RFC 8291), không thêm gói npm ngoài; thêm cờ `NOIDI_PUSH_FAKE=1` (mặc định tắt, fail-closed) để test/e2e offline không cần mạng | Tự động theo đề xuất (chế độ tự động) |
| 2 | Định nghĩa "ngày đạt mục tiêu" cho streak và luật nghỉ 1 ngày/tuần? | Ngày đạt mục tiêu khi `daily_activity.minutes >= daily_minutes` (mặc định 15 phút nếu chưa đặt). Trong mỗi tuần lịch Thứ Hai–Chủ Nhật theo múi giờ người học, được phép nghỉ tối đa 1 ngày không đạt mục tiêu mà không đứt chuỗi (ngày nghỉ không cộng thêm vào số ngày streak); nghỉ từ ngày thứ 2 trong cùng tuần mới đứt chuỗi | Tự động theo đề xuất (chế độ tự động) |
| 3 | Cơ chế đo phút học từ audio phát + ghi âm không tính thời gian treo? | Thêm `active_seconds` trên `daily_activity` và route `POST /api/activity` (cùng mẫu `/api/commute/activity`: nhận `seconds` nguyên 1..120, nguồn `audio` hoặc `recording`, trần 14.400 giây/ngày). `LearnerPlayer` chỉ tích lũy giây khi audio thực sự đang chạy (`timeupdate` tiến đều, không tạm dừng, bỏ qua bước nhảy tua). `recordSpeechProgress` cộng đúng `audioSeconds` thực tế của WAV vào `active_seconds` | Tự động theo đề xuất (chế độ tự động) |
| 4 | Kênh gửi và xử lý nút "Gửi nhắc thử" trên Admin Dashboard? | Cron `/api/cron/send-reminders` ưu tiên gửi Push tới mọi thiết bị đã đăng ký của người học; nếu hết thiết bị hợp lệ hoặc không có Push thì fallback gửi Email (kèm 1 bài học gợi ý chưa hoàn thành). Nút **Gửi nhắc thử** gửi tới chính admin đang đăng nhập (thử Push nếu đã đăng ký, đồng thời cho phép kiểm tra cả Push và Email với cờ `is_test = true`, không bị chặn bởi giới hạn 1 nhắc/ngày và không cộng vào ô "nhắc đã gửi hôm nay" của nhắc thật) | Tự động theo đề xuất (chế độ tự động) |
| 5 | Onboarding chưa triển khai (E02-US01) thì phần chọn mục tiêu ngày đặt ở đâu? | Đặt đầy đủ ở `/settings` (thẻ Mục tiêu ngày & Nhắc học) và tách component/action dùng chung trong `src/features/habits/` để E02-US01 tái sử dụng trực tiếp sau này | Tự động theo đề xuất (chế độ tự động) |

## 4. Phạm vi

**Trong phạm vi:**

- Migration DB: `profile.reminder_enabled`, `daily_activity.active_seconds`, bảng `push_subscription` (RLS chủ nhân), bảng `reminder_log` (partial unique index chống gửi quá 1 nhắc thật/ngày/người theo `local_date`), RPC `admin_reminder_stats_today(p_tz)`.
- PWA nền tảng: `src/app/manifest.ts`, icon PWA PNG 192×192 và 512×512 (`public/icons/`), Service Worker `public/sw.js` xử lý `push` và `notificationclick`.
- Module Web Push (`src/lib/push/`) chuẩn RFC 8291 + VAPID + chế độ giả lập `NOIDI_PUSH_FAKE=1` và mẫu email nhắc học (`src/features/habits/email.ts`).
- Logic thuần trong `src/features/habits/`: validator mục tiêu (10/15/20 phút), múi giờ IANA, giờ nhắc `HH:MM`, chọn bài gợi ý, logic quyết định gửi nhắc theo múi giờ, và nâng cấp `computeStreakDays` (1 ngày nghỉ/tuần) trong `src/features/progress/metrics.ts`.
- Đo thời gian học thực: `POST /api/activity` + tích hợp tích lũy giây phát thực trong `LearnerPlayer` + cập nhật `recordSpeechProgress` theo `active_seconds`.
- API đăng ký/hủy Push: `POST /api/push/subscribe`, `DELETE /api/push/subscribe`.
- Cron gửi nhắc: `GET /api/cron/send-reminders` (bảo vệ bằng `CRON_SECRET`), cập nhật `vercel.json`.
- UI Người học:
  - Thẻ **Mục tiêu ngày & Nhắc học** trong `/settings` (chọn 10/15/20 phút, múi giờ, bật/tắt nhắc, chọn giờ nhắc, nút bật thông báo đẩy PWA kèm trạng thái quyền trình duyệt & hướng dẫn iOS).
  - Thanh tiến độ mục tiêu ngày + huy hiệu streak (kèm trạng thái ngày nghỉ trong tuần) ở `/progress` và thanh gọn trên khung app học.
- UI Admin:
  - Khối **Nhắc học** trên `/admin/dashboard`: ô số nhắc thật đã gửi hôm nay (tổng, Push, Email) + nút **Gửi nhắc thử** gửi tới chính admin đang đăng nhập (`POST /api/admin/reminders/test` hoặc server action gọi `requireAdmin`).

**Ngoài phạm vi:**

- Màn hình Onboarding đầy đủ và bài xếp trình độ (thuộc E02-US01).
- Gợi ý bài cá nhân hóa sâu theo trình độ/lỗi (thuộc E02-US03 — story này chỉ chọn bài published chưa hoàn thành gần nhất làm bài gợi ý trong lời nhắc).
- Đồng bộ lịch Google Calendar hay SMS/Zalo OA.

**Anti-goal:** Tính nhầm thời gian mở tab treo làm phút học (làm sai lệch streak và mục tiêu), hoặc gửi lặp nhiều thông báo trong cùng một ngày gây phiền khiến người học tắt thông báo vĩnh viễn.

## 5. Giải pháp

Hệ thống tách làm 4 lớp rõ ràng:

1. **Đo phút học thực & Streak có 1 ngày nghỉ/tuần:** `daily_activity` bổ sung `active_seconds` tích lũy từ hai nguồn duy nhất: thời gian audio đang phát thực (`LearnerPlayer` gửi qua `POST /api/activity`, `CommutePlayer` gửi qua `POST /api/commute/activity`) và thời gian ghi âm thực (`recordSpeechProgress`). Cứ mỗi 60 giây mới tăng 1 phút, không cộng thời gian treo. Hàm `computeStreakDays` trong `src/features/progress/metrics.ts` duyệt ngược theo ngày địa phương (`profile.timezone`), cho phép tối đa 1 ngày không đạt mục tiêu trong mỗi tuần Thứ Hai–Chủ Nhật mà không đứt chuỗi.
2. **Cài đặt thói quen & PWA Push:** `src/app/manifest.ts` và `public/sw.js` giúp cài PWA trên Android/iOS. Trang `/settings` cho phép lưu `daily_minutes` (10/15/20), `timezone` (IANA), `reminder_enabled`, `reminder_time` qua server action `updateHabitSettingsAction`, và đăng ký/hủy Web Push qua `/api/push/subscribe` (lưu `push_subscription` theo `withUser`).
3. **Bộ gửi nhắc (Cron + Fallback Email):** `GET /api/cron/send-reminders` kiểm tra `CRON_SECRET`, quét các người dùng có `reminder_enabled = true` và `reminder_time` rơi vào cửa sổ hiện tại theo múi giờ từng người, bỏ qua người đã đạt mục tiêu hôm nay hoặc đã có bản ghi `reminder_log` thành công cho `local_date`. Với mỗi người đủ điều kiện, chọn 1 bài `published` chưa hoàn thành, thử gửi Web Push (RFC 8291 + VAPID; tự xóa subscription trả 404/410); nếu không có subscription hoặc push lỗi hết thì tự động fallback gửi email qua SMTP. Ghi `reminder_log` với partial unique index đảm bảo không bao giờ gửi quá 1 nhắc thật/ngày.
4. **Kiểm tra từ Admin Dashboard:** `/admin/dashboard` hiển thị số nhắc thật đã gửi hôm nay (qua RPC `admin_reminder_stats_today`) và nút **Gửi nhắc thử** gọi `POST /api/admin/reminders/test` (kiểm `requireAdmin`, chỉ gửi tới chính `user.id`/`user.email` đang đăng nhập, ghi log `is_test = true`, trả về kết quả từng kênh push & email).

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Cài thêm gói `web-push` | Thêm phụ thuộc bên thứ ba có lịch sử bảo trì chậm; Node 24 đã có đủ `node:crypto` (ECDH P-256, HKDF, AES-128-GCM, ECDSA ES256) để tự cài chuẩn RFC 8291/8292 gọn nhẹ, dễ kiểm soát bảo mật |
| Đếm thời gian học bằng hiệu `Date.now()` khi mở/đóng trang | Dễ cộng nhầm thời gian người học mở tab rồi bỏ đó (vi phạm AC "không tính thời gian treo") |
| Dùng khóa chống gửi trùng chỉ ở bộ nhớ (in-memory) | Mất trạng thái giữa các lần deploy/serverless cold start; partial unique index trên Postgres đảm bảo tuyệt đối ở cấp DB |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - `public.profile`: thêm `reminder_enabled boolean not null default false`.
  - `public.daily_activity`: thêm `active_seconds integer not null default 0 check (active_seconds >= 0)`.
  - `public.push_subscription`: `id uuid pk`, `user_id uuid references auth.users on delete cascade`, `endpoint text not null`, `p256dh text not null`, `auth text not null`, `user_agent text`, `created_at timestamptz`, `updated_at timestamptz`, `unique (user_id, endpoint)`. RLS `noidi_app`: chỉ chủ nhân đọc/thêm/sửa/xóa.
  - `public.reminder_log`: `id uuid pk`, `user_id uuid references auth.users on delete cascade`, `local_date date not null`, `channel text not null check (channel in ('push', 'email'))`, `status text not null check (status in ('sent', 'failed'))`, `is_test boolean not null default false`, `lesson_slug text`, `error_message text`, `created_at timestamptz not null default now()`. Partial unique index: `create unique index reminder_log_once_per_day_idx on public.reminder_log (user_id, local_date) where is_test = false and status = 'sent'`. RLS `noidi_app`: chủ nhân chỉ SELECT dòng của mình, admin SELECT qua `is_admin()`, cấm ghi trực tiếp từ `noidi_app` (ghi qua `system()`).
  - Hàm SQL `public.admin_reminder_stats_today(p_tz text default 'Asia/Ho_Chi_Minh')` (security definer, kiểm `is_admin()`): trả `total_sent`, `push_sent`, `email_sent` cho nhắc thật (`is_test = false and status = 'sent'`) trong ngày hôm nay theo `p_tz`.
- **API / server:**
  - `POST /api/activity`: kiểm Origin + phiên + `seconds` (1..120) + `source` (`audio` | `recording`), cập nhật `daily_activity.active_seconds` & `minutes` theo `profile.timezone`, trả `{ minutes, activeSeconds, dailyGoalMinutes, goalMet, streakDays }`.
  - `POST /api/push/subscribe` & `DELETE /api/push/subscribe`: kiểm Origin + phiên + validate HTTPS endpoint + base64url keys (`p256dh`, `auth`), lưu/xóa trong `public.push_subscription` qua `withUser`.
  - `GET /api/cron/send-reminders`: kiểm `Authorization: Bearer <CRON_SECRET>` (`timingSafeEqual`, fail-closed 503 khi thiếu/ngắn < 16 ký tự), chạy gửi nhắc qua `system()`.
  - `POST /api/admin/reminders/test`: kiểm Origin + `requireAdmin`, gửi nhắc thử tới chính admin đang đăng nhập (Push nếu có + Email nếu SMTP bật), ghi `reminder_log` với `is_test = true`, trả chi tiết kết quả hai kênh.
  - Server action `updateHabitSettingsAction`: kiểm `requireUser`, validate `dailyMinutes` ∈ `{10, 15, 20}`, `timezone` là IANA hợp lệ, `reminderEnabled` boolean, `reminderTime` dạng `HH:MM` (hoặc `null` khi tắt), lưu vào `public.profile`.
- **UI:**
  - `/settings`: thêm thẻ **Mục tiêu ngày & Nhắc học** (3 nút chọn 10/15/20 phút, chọn múi giờ kèm nút dùng múi giờ thiết bị, công tắc bật/tắt nhắc, ô chọn giờ nhắc, khối Thông báo đẩy PWA với nút Bật/Tắt đẩy và hướng dẫn cài PWA trên iOS Safari).
  - `/progress` và thanh tiến độ trong app học: thẻ **Mục tiêu hôm nay** (thanh tiến độ phút hôm nay / mục tiêu ngày, đổi trạng thái xanh + icon `CircleCheck` khi đạt mục tiêu, số ngày streak + nhãn trạng thái ngày nghỉ trong tuần).
  - `/admin/dashboard`: khối **Nhắc học hôm nay** gồm ô đếm tổng nhắc đã gửi hôm nay (kèm phân tách Đẩy / Email) và nút **Gửi nhắc thử** có phản hồi trạng thái rõ ràng từng kênh.
- **Dịch vụ ngoài, biến môi trường:**
  - `VAPID_PUBLIC_KEY` (cũng cấp qua `NEXT_PUBLIC_VAPID_PUBLIC_KEY` hoặc endpoint cấu hình), `VAPID_PRIVATE_KEY` (chỉ server), `VAPID_SUBJECT` (ví dụ `mailto:hello@noidi.vn`). Thiếu khóa VAPID → push tự báo chưa cấu hình (fail-closed), tự fallback email.
  - `NOIDI_PUSH_FAKE=0` (chỉ `1` mới bật bộ gửi push giả lập cho test/e2e offline, chỉ server đọc).
  - Tái sử dụng `SMTP_URL`, `EMAIL_FROM`, `CRON_SECRET`, `APP_URL` đã có trong `.env.example`.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Phút học tính từ thời gian audio phát và thời gian ghi âm, không tính thời gian treo | `LearnerPlayer` chỉ tích lũy giây khi audio đang phát tiến đều (bỏ qua pause/tua/treo), gửi `POST /api/activity`; `recordSpeechProgress` cộng đúng `audioSeconds` thực tế; `/api/commute/activity` cộng giây nghe commute | Unit (`activity-tracker.test.ts`, `route.test.ts`, `record.test.ts`) + DB test |
| Mỗi tuần được nghỉ 1 ngày mà không mất streak | `computeStreakDays` duyệt theo tuần Thứ Hai–Chủ Nhật, cho phép tối đa 1 ngày nghỉ/tuần mà không đứt chuỗi, ngày nghỉ thứ 2 mới đứt | Unit (`metrics.test.ts` với đầy đủ ca biên tuần, nối tuần, nghỉ 1 vs 2 ngày) |
| Thông báo đẩy qua PWA đã cài (Android, iOS); không cài được thì nhắc qua email | `manifest.ts` + `public/sw.js` + `web-push.ts` (RFC 8291/VAPID) + `/api/push/subscribe`; cron ưu tiên Push, không có hoặc lỗi hết thì fallback Email qua SMTP kèm bài gợi ý | Unit (`web-push.test.ts`, `dispatch.test.ts`) + E2E Playwright kiểm tra đăng ký/fallback + kiểm tra admin Gửi nhắc thử |
| Không gửi quá một nhắc mỗi ngày; tắt được hoàn toàn | `profile.reminder_enabled` tắt hoàn toàn; partial unique index trên `reminder_log (user_id, local_date) where is_test = false and status = 'sent'` chặn gửi lần 2 | pgTAP (`24_daily_goal_reminders.test.sql`) + Unit (`dispatch.test.ts`) |
| Ngày tính theo múi giờ của người học | Lưu `profile.timezone` (IANA), dùng `getLocalDateString(timezone)` thống nhất cho `daily_activity`, streak, thanh tiến độ ngày và cron `send-reminders` | Unit (`metrics.test.ts`, `schedule.test.ts`, `route.test.ts`) |
| Admin dashboard có nút Gửi nhắc thử (chỉ gửi tới chính mình) và ô số nhắc đã gửi hôm nay | Khối **Nhắc học** trên `/admin/dashboard` đọc `admin_reminder_stats_today` và gọi `POST /api/admin/reminders/test` lấy `user` từ phiên admin, không nhận `targetUserId` từ client | Unit (`route.test.ts`) + pgTAP + kiểm tra UI bằng Playwright |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/admin/reminders/test` hoặc `GET /api/cron/send-reminders` bằng phiên người học thường / thiếu `CRON_SECRET` | `/api/admin/reminders/test` trả 403/401, không nhận `userId`/`email` từ body để spam người khác; `/api/cron/send-reminders` trả 503 khi thiếu `CRON_SECRET` và 401 khi sai token | Unit test route (`test-reminder`, `send-reminders`) |
| Client tự bơm `seconds` lớn hoặc gọi liên tục `POST /api/activity` để gian lận streak | Chặn `seconds` ngoài `[1..120]` (400), chặn trần `14400` giây/ngày trong SQL, yêu cầu Origin + phiên hợp lệ; `daily_activity` và `push_subscription` bảo vệ bằng RLS | Unit test `POST /api/activity` + pgTAP RLS |
| Thiếu biến môi trường `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` hoặc `CRON_SECRET` | Cổng đóng (fail-closed): cron trả 503, push không dùng khóa mặc định và không gửi bừa, hệ thống fallback email nếu SMTP sẵn sàng; `NOIDI_PUSH_FAKE` chỉ bật khi đúng `"1"` | Unit test `web-push.test.ts`, `cron/send-reminders/route.test.ts` |
| Hai lần cron chạy trùng thời điểm cho cùng một người dùng | Partial unique index `reminder_log_once_per_day_idx` ngăn ghi trùng; giữ tối đa 1 nhắc thật/ngày | pgTAP test chèn trùng `reminder_log` |
| Dữ liệu đẩy/email gửi ra dịch vụ ngoài (push endpoint, SMTP) | Không gắn cookie, token phiên, khóa bí mật hay nội dung nhạy cảm vào payload push/email; endpoint push phải là `https://` hợp lệ (chặn SSRF tới `localhost`/`127.0.0.1`/IP nội bộ) | Unit test validator endpoint trong `push/subscribe` và `web-push.ts` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Tương thích mã hóa `aes128gcm` (RFC 8291) với các trình duyệt (FCM/Apple Push) | Tuân thủ đúng đặc tả RFC 8291 (salt 16B, rs=4096, keyid 65B uncompressed P-256 public key, HKDF info `"WebPush: info\0"` + `"Content-Encoding: aes128gcm\0"` + `"Content-Encoding: nonce\0"`) và viết unit test giải mã ngược để kiểm chứng byte-level |
| `computeStreakDays` thay đổi hành vi 1 ngày nghỉ/tuần làm gãy test cũ của E07-US01 | Cập nhật `metrics.test.ts` theo quy tắc mới và kiểm tra mọi nơi gọi `computeStreakDays` (`/progress`, `/admin/learners`) vẫn hiển thị đúng |
| iOS Safari chỉ hỗ trợ Web Push khi đã "Thêm vào màn hình chính" | Hiển thị hướng dẫn ngắn rõ ràng trong thẻ Cài đặt khi phát hiện chưa cài PWA / thiếu `PushManager`, đồng thời nhấn mạnh tự động nhắc qua email |

## 10. Chia bước lớn

1. **Migration DB, RLS, pgTAP & types:** thêm cột `profile.reminder_enabled`, `daily_activity.active_seconds`, bảng `push_subscription`, `reminder_log`, RPC `admin_reminder_stats_today`, test pgTAP và chạy `db:types`.
2. **Logic thuần thói quen, streak & đo phút học:** nâng cấp `computeStreakDays` (1 ngày nghỉ/tuần), thêm `src/features/habits/` (validator, lịch nhắc theo múi giờ, chọn bài gợi ý, email nhắc học), thêm `POST /api/activity`, tích hợp vào `LearnerPlayer` và `recordSpeechProgress`.
3. **PWA & Web Push + Cron:** thêm `src/app/manifest.ts`, icon PNG 192/512, `public/sw.js`, `src/lib/push/web-push.ts`, `/api/push/subscribe`, `GET /api/cron/send-reminders`, cập nhật `vercel.json` và `.env.example`.
4. **UI Người học & Admin:** thẻ Cài đặt mục tiêu & nhắc học (`/settings`), thanh tiến độ ngày & streak (`/progress` + header/banner app), khối Nhắc học + nút **Gửi nhắc thử** trên `/admin/dashboard` + `POST /api/admin/reminders/test`.
5. **Kiểm thử tổng thể & UI:** chạy `verify.mjs` (lint, typecheck, unit test, build), `verify.mjs db`, và kiểm tra UI 375/768/1280 px bằng Playwright MCP.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (cả Người học và Admin)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
