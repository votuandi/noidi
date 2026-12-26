---
id: E07-US03
status: implemented
implementer: codex
updated: 2026-12-26
pr: https://github.com/votuandi/noidi/pull/53
---

# Cooking · E07-US03 · Mục tiêu ngày, streak và nhắc học

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration DB `20261226180000_daily_goal_reminders.sql` + test pgTAP `24_daily_goal_reminders.test.sql` + cập nhật `src/lib/db/types.ts`.
- Nâng cấp `computeStreakDays` (1 ngày nghỉ mỗi tuần Thứ Hai–Chủ Nhật không đứt chuỗi, tính theo múi giờ người học) và bổ sung thông tin tiến độ hôm nay trong `src/features/progress/metrics.ts`.
- Đo phút học thực từ thời gian audio phát (`POST /api/activity` + tích lũy giây đang phát trong `LearnerPlayer`) và thời gian ghi âm thực (`recordSpeechProgress` dùng `active_seconds`), không tính thời gian treo.
- PWA nền tảng (`src/app/manifest.ts`, icon PNG 192×192 & 512×512 trong `public/icons/`, `public/sw.js`).
- Web Push thuần `node:crypto` (RFC 8291 `aes128gcm` + VAPID ES256, `NOIDI_PUSH_FAKE=1` chỉ cho test/e2e) + email nhắc học fallback qua `nodemailer`.
- API `/api/push/subscribe`, `GET /api/cron/send-reminders` (cập nhật `vercel.json`), `POST /api/admin/reminders/test`, server action `updateHabitSettingsAction`.
- UI: thẻ **Mục tiêu ngày & Nhắc học** trong `/settings`, thẻ **Mục tiêu hôm nay** + streak trên `/progress`, khối **Nhắc học hôm nay** + nút **Gửi nhắc thử** trên `/admin/dashboard`.
- Cập nhật `.env.example` và `src/lib/privacy/export.ts`.

**Không làm:**
- Không cài gói npm mới (không cài `web-push`).
- Không xây màn hình Onboarding (E02-US01) hay gợi ý bài cá nhân hóa sâu (E02-US03).
- Không sửa migration cũ đã merge.

## 2. Chuẩn bị

| Loại | Tên | Giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| env | `VAPID_PUBLIC_KEY` | `BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U` | Base64url public key P-256 (65 bytes uncompressed); thêm vào `.env.example` |
| env | `VAPID_PRIVATE_KEY` | `UUxI4O8-FbRouAevSmBQ6o18hgE4nSG3qwvJTfKc-ls` | Chỉ server đọc, không dùng `NEXT_PUBLIC_` |
| env | `VAPID_SUBJECT` | `mailto:hello@noidi.vn` | Chủ thể VAPID (`mailto:` hoặc `https://`) |
| env | `NOIDI_PUSH_FAKE` | `0` | Chỉ đúng `"1"` mới bật push giả lập cho test/e2e offline (fail-closed) |

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261226180000_daily_goal_reminders.sql` | tạo | Thêm cột `profile.reminder_enabled`, `daily_activity.active_seconds`, bảng `push_subscription`, `reminder_log`, RPC `admin_reminder_stats_today` | 1 |
| `db/tests/24_daily_goal_reminders.test.sql` | tạo | Test pgTAP cột, constraint, partial unique index, RLS, RPC | 1 |
| `.env.example` | sửa | Thêm `VAPID_*` và `NOIDI_PUSH_FAKE` | 1 |
| `vercel.json` | sửa | Thêm cron `/api/cron/send-reminders` (`*/15 * * * *`) | 1 |
| `src/features/progress/metrics.ts` & `metrics.test.ts` | sửa | Luật streak 1 ngày nghỉ/tuần + `todayMinutes`, `todayGoalMet`, `restDayUsedThisWeek` | 2 |
| `src/features/progress/record.ts` & `record.test.ts` | sửa | Ghi `audioSeconds` thực tế vào `daily_activity.active_seconds` | 2 |
| `src/features/habits/config.ts` & `config.test.ts` | tạo | Hằng số, validator mục tiêu (10/15/20), múi giờ IANA, giờ nhắc `HH:MM`, logic khung giờ nhắc | 3 |
| `src/features/habits/email.ts` & `email.test.ts` | tạo | Mẫu & hàm gửi email nhắc học kèm bài gợi ý | 3 |
| `src/features/habits/activity.ts` & `activity.test.ts` | tạo | Bộ tích lũy giây phát audio thực (bỏ qua pause/tua/treo) | 4 |
| `src/app/api/activity/route.ts` & `route.test.ts` | tạo | Nhận giây học thực (`audio` \| `recording`), cập nhật `daily_activity.active_seconds` + `minutes` | 4 |
| `src/features/player/components/lesson-player.tsx` | sửa | Thêm prop `onActivePlaySeconds` tích lũy giây phát thực | 4 |
| `src/features/player/components/learner-player.tsx` | sửa | Nối `onActivePlaySeconds` gửi tới `POST /api/activity` | 4 |
| `src/app/manifest.ts` | tạo | Web App Manifest (PWA standalone) | 5 |
| `public/icons/icon-192.png`, `public/icons/icon-512.png` | tạo | Icon PWA PNG màu `#1857f0` chữ trắng sắc nét | 5 |
| `public/sw.js` | tạo | Service Worker xử lý `push` và `notificationclick` | 5 |
| `src/lib/push/web-push.ts` & `web-push.test.ts` | tạo | Mã hóa RFC 8291 (`aes128gcm`), ký VAPID ES256, chống SSRF endpoint, `NOIDI_PUSH_FAKE=1` | 5 |
| `src/app/api/push/subscribe/route.ts` & `route.test.ts` | tạo | `GET` (trả `publicKey` + trạng thái), `POST` (lưu subscription), `DELETE` (xóa subscription) | 6 |
| `src/features/habits/dispatch.ts` & `dispatch.test.ts` | tạo | Chọn bài gợi ý, gửi nhắc (Push → fallback Email), ghi `reminder_log`, hàm chạy cron & hàm gửi nhắc thử cho admin | 6 |
| `src/app/api/cron/send-reminders/route.ts` & `route.test.ts` | tạo | Cron gửi nhắc bảo vệ bằng `CRON_SECRET` | 6 |
| `src/app/api/admin/reminders/test/route.ts` & `route.test.ts` | tạo | Admin gửi nhắc thử tới chính mình | 6 |
| `src/content/habits.ts` | tạo | Toàn bộ chuỗi tiếng Việt cho Cài đặt thói quen, Mục tiêu hôm nay, Nhắc học | 7 |
| `src/app/(app)/settings/actions.ts` & `actions.test.ts` | sửa / tạo | Thêm `updateHabitSettingsAction` | 7 |
| `src/app/(app)/settings/habit-settings-card.tsx` & `habit-settings-card.test.tsx` | tạo | UI thẻ Cài đặt mục tiêu ngày, múi giờ, giờ nhắc, bật/tắt thông báo đẩy PWA | 7 |
| `src/app/(app)/settings/page.tsx` | sửa | Đọc `daily_minutes`, `timezone`, `reminder_time`, `reminder_enabled`, số thiết bị push; gắn `HabitSettingsCard` | 7 |
| `src/features/progress/components/daily-goal-card.tsx` | tạo | Thanh tiến độ mục tiêu hôm nay + huy hiệu streak + trạng thái ngày nghỉ tuần | 8 |
| `src/features/progress/components/progress-dashboard.tsx` | sửa | Gắn `DailyGoalCard` phía trên hàng tổng quan (hiển thị cả khi mới bắt đầu) | 8 |
| `src/content/admin.ts` | sửa | Thêm mục `reminders` cho dashboard admin | 8 |
| `src/features/admin/data.ts` | sửa | Thêm `getAdminReminderStatsToday()` gọi `admin_reminder_stats_today` | 8 |
| `src/features/admin/components/test-reminder-card.tsx` & `test-reminder-card.test.tsx` | tạo | Ô số nhắc đã gửi hôm nay + nút **Gửi nhắc thử** | 8 |
| `src/app/admin/dashboard/page.tsx` | sửa | Thêm section **Nhắc học hôm nay** với `TestReminderCard` | 8 |
| `src/lib/privacy/export.ts` | sửa | Xuất `reminder_log` (ẩn `error_message`) trong gói xuất dữ liệu | 8 |

## 4. Dữ liệu

Migration `db/migrations/20261226180000_daily_goal_reminders.sql`:

```sql
-- E07-US03: Mục tiêu ngày, streak (1 ngày nghỉ/tuần) và nhắc học (PWA Push + Email).

alter table public.profile
  add column if not exists reminder_enabled boolean not null default false;

alter table public.daily_activity
  add column if not exists active_seconds integer not null default 0 check (active_seconds >= 0);

create table public.push_subscription (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null check (char_length(endpoint) between 16 and 2048 and endpoint ~ '^https://'),
  p256dh text not null check (char_length(p256dh) between 16 and 512),
  auth text not null check (char_length(auth) between 8 and 256),
  user_agent text check (user_agent is null or char_length(user_agent) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

create index push_subscription_user_idx on public.push_subscription (user_id);

create trigger push_subscription_set_updated_at before update on public.push_subscription
  for each row execute function public.set_updated_at();

alter table public.push_subscription enable row level security;

create policy push_subscription_own_all on public.push_subscription
  for all to noidi_app
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscription to noidi_app;

create table public.reminder_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  channel text not null check (channel in ('push', 'email')),
  status text not null check (status in ('sent', 'failed')),
  is_test boolean not null default false,
  lesson_slug text,
  error_message text,
  created_at timestamptz not null default now()
);

create index reminder_log_user_date_idx on public.reminder_log (user_id, local_date desc);
create index reminder_log_created_idx on public.reminder_log (created_at desc);

-- Đảm bảo ở mức DB: mỗi người dùng tối đa 1 nhắc thật thành công mỗi ngày địa phương.
create unique index reminder_log_once_per_day_idx
  on public.reminder_log (user_id, local_date)
  where is_test = false and status = 'sent';

alter table public.reminder_log enable row level security;

create policy reminder_log_own_or_admin_select on public.reminder_log
  for select to noidi_app
  using (user_id = auth.uid() or public.is_admin());

grant select on public.reminder_log to noidi_app;

create or replace function public.admin_reminder_stats_today(
  p_tz text default 'Asia/Ho_Chi_Minh'
)
returns table (
  total_sent integer,
  push_sent integer,
  email_sent integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text := coalesce(nullif(trim(p_tz), ''), 'Asia/Ho_Chi_Minh');
  v_today date;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  begin
    v_today := (now() at time zone v_tz)::date;
  exception when invalid_parameter_value then
    v_today := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  end;

  return query
  select
    count(*) filter (where r.status = 'sent' and r.is_test = false)::int as total_sent,
    count(*) filter (where r.status = 'sent' and r.is_test = false and r.channel = 'push')::int as push_sent,
    count(*) filter (where r.status = 'sent' and r.is_test = false and r.channel = 'email')::int as email_sent
  from public.reminder_log r
  where (r.created_at at time zone v_tz)::date = v_today;
end;
$$;

revoke all on function public.admin_reminder_stats_today(text) from public;
grant execute on function public.admin_reminder_stats_today(text) to noidi_app;
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/activity` | POST | Người học (`Origin` + session) | `{ seconds: number (int 1..120), source: "audio" \| "recording" }` | `200 { minutes, activeSeconds, dailyGoalMinutes, goalMet, streakDays }` | `400`, `401`, `403`, `413`, `500` |
| `/api/push/subscribe` | GET | Người học (session) | — | `200 { pushEnabled: boolean, publicKey: string \| null, subscriptionCount: number }` | `401`, `500` |
| `/api/push/subscribe` | POST | Người học (`Origin` + session) | `{ endpoint: string, keys: { p256dh: string, auth: string } }` | `200 { ok: true, subscriptionCount: number }` | `400`, `401`, `403`, `413`, `500` |
| `/api/push/subscribe` | DELETE | Người học (`Origin` + session) | `{ endpoint?: string }` (bỏ trống → xóa mọi subscription của user) | `200 { ok: true, subscriptionCount: number }` | `400`, `401`, `403`, `413`, `500` |
| `/api/cron/send-reminders` | GET | Vercel Cron (`Bearer <CRON_SECRET>`) | — | `200 { scanned, sentPush, sentEmail, skipped, failed }` | `401`, `503`, `500` |
| `/api/admin/reminders/test` | POST | Admin (`Origin` + `requireAdmin`) | `{}` (không nhận `userId`/`email` từ body) | `200 { ok: true, lessonTitle: string \| null, push: { attempted: number, sent: number, status: "sent" \| "no_subscription" \| "not_configured" \| "failed", error?: string }, email: { status: "sent" \| "not_configured" \| "failed", error?: string } }` | `401`, `403`, `500` |

## 6. UI spec

### 6.1 Thẻ Cài đặt "Mục tiêu ngày & Nhắc học" — route `/settings`

Vị trí: đặt ngay sau thẻ Tài khoản trong `src/app/(app)/settings/page.tsx` (`max-w-xl`).

Wireframe (375 px):
```
┌──────────────────────────────────┐
│ Mục tiêu ngày & nhắc học         │
│ Chọn nhịp học vừa sức...         │
│                                  │
│ Mục tiêu mỗi ngày                │
│ [ 10 phút ] [ 15 phút ] [20 phút]│
│                                  │
│ Múi giờ                          │
│ [ Asia/Ho_Chi_Minh      ▾ ]      │
│ [Dùng múi giờ thiết bị]          │
│                                  │
│ Nhắc học hằng ngày        ( ○ )  │
│ Giờ nhắc: [ 20:00 ]              │
│                                  │
│ [ Lưu cài đặt mục tiêu ]         │
│ ───────────────────────────────  │
│ Thông báo đẩy (PWA)              │
│ Trạng thái: Chưa bật trên máy... │
│ [ Bật thông báo đẩy ]            │
│ Nếu không cài được PWA... email  │
└──────────────────────────────────┘
```

- **Khung & khoảng cách:** `section` với `mt-6 flex max-w-xl flex-col gap-5 rounded-3xl bg-mist p-6 sm:p-8` (giống `ShadowSettingsCard`).
- **Màu:** nền thẻ `bg-mist`; nút chọn mục tiêu đang chọn `bg-azure text-white`, chưa chọn `bg-white text-ink border border-ink/15 hover:border-azure`; công tắc `bg-azure` (bật) / `bg-ink/25` (tắt); thông báo thành công `text-good`, lỗi `text-bad`, cảnh báo `text-warn`.
- **Kiểu chữ:** tiêu đề `font-display text-2xl font-bold text-ink`, nhãn `text-sm font-semibold text-ink`, mô tả `text-sm text-ink-soft`.
- **Component dùng lại:** `Button` (`src/components/ui/button.tsx`) tone `blue` (Lưu cài đặt) và `outlineInk` (Bật/Tắt thông báo đẩy, Dùng múi giờ thiết bị).
- **Trạng thái:** `disabled` khi đang lưu (`isPending`), thông báo inline `role="status" aria-live="polite"`, kiểm tra quyền trình duyệt (`Notification.permission === "denied"` → hiện hướng dẫn mở lại quyền; thiếu `PushManager` → hiện hướng dẫn cài PWA trên iOS Safari / thông báo tự động nhắc qua email).
- **Responsive:** 375 px: 3 nút mục tiêu xếp `grid-cols-3 gap-2`, nút chính rộng 100%; 768+ px: nút hành động `sm:w-auto`.
- **A11y:** mọi nút ≥ `min-h-11` (44 px); nút chọn mục tiêu dùng `aria-pressed`; công tắc `role="switch" aria-checked`; `<label htmlFor>` đầy đủ.
- **Chữ tiếng Việt (trong `src/content/habits.ts`):**
  - Tiêu đề: `"Mục tiêu ngày & nhắc học"`
  - Mô tả: `"Chọn mục tiêu nhỏ mỗi ngày và giờ nhắc theo múi giờ của bạn. Mỗi tuần bạn được nghỉ 1 ngày mà không mất chuỗi."`
  - Mục tiêu: `"Mục tiêu mỗi ngày"`, `"10 phút"`, `"15 phút"`, `"20 phút"`
  - Múi giờ: `"Múi giờ tính ngày & giờ nhắc"`, nút `"Dùng múi giờ thiết bị"`
  - Công tắc: `"Nhắc học hằng ngày"`, mô tả `"Gửi tối đa 1 lời nhắc mỗi ngày khi bạn chưa đạt mục tiêu. Có thể tắt hoàn toàn bất cứ lúc nào."`
  - Giờ nhắc: `"Giờ nhắc hằng ngày"`
  - Nút lưu: `"Lưu cài đặt"`, đang lưu: `"Đang lưu…"`, thành công: `"Đã lưu mục tiêu ngày và lịch nhắc."`
  - Khối Push: `"Thông báo đẩy trên thiết bị (PWA)"`, nút `"Bật thông báo đẩy"`, `"Tắt thông báo đẩy trên máy này"`, gợi ý email: `"Nếu thiết bị chưa cài PWA hoặc không bật được thông báo đẩy, NóiĐi sẽ tự động nhắc bạn qua email."`, gợi ý iOS: `"Trên iPhone/iPad: mở Safari → Chia sẻ → Thêm vào Màn hình chính để bật thông báo đẩy."`

### 6.2 Thẻ "Mục tiêu hôm nay & chuỗi ngày" — route `/progress`

Vị trí: đặt đầu tiên trong `ProgressDashboard` (hiển thị cả khi `hasAnyActivity === false` để người học thấy ngay thanh mục tiêu ngày và nút đi học).

- **Khung:** `rounded-3xl bg-mist p-6 sm:p-8` (viền `ring-2 ring-good/40` khi đạt mục tiêu hôm nay).
- **Nội dung:**
  - Hàng trên: tiêu đề `"Mục tiêu hôm nay"` + con số `"{todayMinutes} / {dailyGoalMinutes} phút"` (`tabular-nums`) + huy hiệu trạng thái (đạt: icon `CircleCheck` + `"Đã đạt mục tiêu"` màu `text-good bg-good/10`; chưa đạt: `"Còn {remaining} phút"` màu `text-azure bg-white`).
  - Thanh tiến độ: `role="progressbar" aria-valuenow={todayMinutes} aria-valuemin={0} aria-valuemax={dailyGoalMinutes}` cao `h-3.5 rounded-full bg-white overflow-hidden`, phần đầy `bg-good` (khi đạt) hoặc `bg-azure` (chưa đạt), chuyển động mượt `transition-[width] duration-300 motion-reduce:transition-none`.
  - Hàng dưới: huy hiệu Streak (icon `Flame` màu `text-tangerine` + `"{streakDays} ngày liên tiếp"`) + nhãn ngày nghỉ trong tuần (`"Còn 1 ngày nghỉ tuần này"` hoặc `"Đã dùng ngày nghỉ tuần này"`) + link `"Đổi mục tiêu"` trỏ tới `/settings`.

### 6.3 Khối "Nhắc học hôm nay" — route `/admin/dashboard`

Vị trí: thêm một `<section>` trên `/admin/dashboard` với tiêu đề `"Nhắc học hôm nay"`.

- **Lưới:** `grid gap-4 sm:grid-cols-2`
  - Thẻ 1 (`rounded-2xl bg-mist p-5`): `"Nhắc đã gửi hôm nay"`, số lớn `font-display text-4xl font-extrabold tabular-nums text-ink` = `totalSent`, dòng phụ `"Đẩy: {pushSent} · Email: {emailSent}"`.
  - Thẻ 2 (`rounded-2xl bg-mist p-5 flex flex-col justify-between gap-4`): tiêu đề `"Kiểm tra kênh nhắc"`, mô tả `"Chỉ gửi tới tài khoản admin đang đăng nhập ({email}) để kiểm tra đẩy PWA và email."`, nút `Button` tone `blue` `"Gửi nhắc thử"` (đang gửi `"Đang gửi…"`), vùng kết quả `role="status" aria-live="polite"` hiển thị rõ trạng thái từng kênh (Đẩy / Email + bài gợi ý).

## 7. Các bước thực hiện

### Bước 1 — Migration DB, pgTAP, `.env.example`, `vercel.json`

- [x] Xong
- **File:** `db/migrations/20261226180000_daily_goal_reminders.sql` (tạo), `db/tests/24_daily_goal_reminders.test.sql` (tạo), `.env.example` (sửa), `vercel.json` (sửa)
- **Làm gì:**
  - Tạo migration đúng SQL mục 4.
  - Tạo `db/tests/24_daily_goal_reminders.test.sql` kiểm tra: (1) cột `profile.reminder_enabled` & `daily_activity.active_seconds` + check `>= 0`; (2) `push_subscription` RLS: A thêm/đọc/xóa của mình được, B không đọc/sửa/xóa được của A, chặn endpoint không phải `https://`; (3) `reminder_log` partial unique index: chèn 2 dòng `is_test = false, status = 'sent'` cùng `(user_id, local_date)` bị lỗi `23505`, nhưng chèn nhiều dòng `is_test = true` hoặc `status = 'failed'` vẫn cho phép; (4) `reminder_log` RLS: `noidi_app` không INSERT/UPDATE/DELETE được, A chỉ đọc dòng của A, admin đọc được mọi dòng; (5) `admin_reminder_stats_today` chặn user thường (`42501`) và đếm đúng `total_sent`, `push_sent`, `email_sent` cho admin (không đếm `is_test = true`).
  - Thêm `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NOIDI_PUSH_FAKE=0` vào `.env.example`.
  - Thêm `{ "path": "/api/cron/send-reminders", "schedule": "*/15 * * * *" }` vào `vercel.json`.
- **Kiểm tra xong bước:** `node -e "JSON.parse(require('fs').readFileSync('vercel.json','utf8'))"` (DB test chạy bởi điều phối viên ở mục 9).
- **AC:** AC1, AC3, AC4, AC5, Admin.

### Bước 2 — Nâng cấp streak (1 ngày nghỉ/tuần) & ghi thời gian ghi âm thực

- [x] Xong
- **File:** `src/features/progress/metrics.ts` (sửa), `src/features/progress/metrics.test.ts` (sửa), `src/features/progress/record.ts` (sửa), `src/features/progress/record.test.ts` (sửa)
- **Tạo ra:**
  - `computeStreakStatus(activeDates: Iterable<string>, todayLocalDate: string): { streakDays: number; restDayUsedThisWeek: boolean }`
  - `computeStreakDays(activeDates: Iterable<string>, todayLocalDate: string): number` (gọi `computeStreakStatus().streakDays`)
  - Mở rộng `ProgressOverview` thêm `todayMinutes: number`, `todayGoalMet: boolean`, `restDayUsedThisWeek: boolean`.
- **Làm gì:**
  - Thuật toán `computeStreakStatus`:
    - Chuẩn hóa `dateSet`. Nếu `!parseUtcDate(todayLocalDate) || dateSet.size === 0` → `{ streakDays: 0, restDayUsedThisWeek: false }`.
    - `streakDays = 0`; `missedByWeek = new Map<string, number>()`.
    - Nếu `dateSet.has(todayLocalDate)`: `streakDays = 1`, `cursor = addDays(todayLocalDate, -1)`. Ngược lại: `cursor = addDays(todayLocalDate, -1)` (hôm nay chưa kết thúc nên chưa tính là ngày nghỉ).
    - Lặp lùi từng ngày (tối đa 400 ngày):
      - Nếu `dateSet.has(cursor)`: `streakDays += 1`; `cursor = addDays(cursor, -1)`.
      - Ngược lại: `ws = getMondayDateString(cursor)`; `missed = (missedByWeek.get(ws) ?? 0) + 1`; nếu `missed > 1` → `break`; `missedByWeek.set(ws, missed)`; `cursor = addDays(cursor, -1)`.
    - `currentWeekStart = getMondayDateString(todayLocalDate)`; `restDayUsedThisWeek = (missedByWeek.get(currentWeekStart) ?? 0) >= 1 && streakDays > 0`.
  - Trong `computeProgressSummary`: xác định `dailyGoalMinutes` trước; `todayMinutes` lấy từ dòng `date === todayLocalDate`; `todayGoalMet = todayMinutes >= dailyGoalMinutes`. Ngày đưa vào `computeStreakStatus` là các ngày có `minutes >= dailyGoalMinutes` (nếu một ngày có `minutes > 0` nhưng `< dailyGoalMinutes` thì chưa tính là đạt mục tiêu ngày để tăng streak).
  - Trong `recordSpeechProgress` (`src/features/progress/record.ts`): dùng `safeSeconds = Math.min(600, Math.max(0, Math.round(params.audioSeconds ?? 0)))`, cộng vào `active_seconds` và chỉ tăng `minutes` bằng `floor((active_seconds + safeSeconds) / 60) - floor(active_seconds / 60)` (không tự tặng 1 phút cho câu ghi âm 2 giây nếu chưa đủ 60 giây tích lũy).
  - Cập nhật `metrics.test.ts` (giữ và mở rộng test: 1 ngày nghỉ trong tuần giữ streak, 2 ngày nghỉ trong cùng tuần đứt streak, 1 ngày nghỉ cuối tuần + 1 ngày nghỉ đầu tuần sau giữ streak, ngày chưa đủ `dailyGoalMinutes` không tăng streak, `todayMinutes`/`todayGoalMet`/`restDayUsedThisWeek`) và `record.test.ts`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass các test `metrics.test.ts`, `record.test.ts` (và kiểm tra `data.test.ts`, `learners.test.ts` nếu bị ảnh hưởng).
- **AC:** AC1, AC2, AC5.

### Bước 3 — Logic thuần thói quen, múi giờ, lịch nhắc & email nhắc học

- [x] Xong
- **File:** `src/features/habits/config.ts` (tạo), `src/features/habits/config.test.ts` (tạo), `src/features/habits/email.ts` (tạo), `src/features/habits/email.test.ts` (tạo)
- **Tạo ra:**
  - `DAILY_GOAL_OPTIONS = [10, 15, 20] as const`
  - `COMMON_TIMEZONES: readonly { value: string; label: string }[]` (Asia/Ho_Chi_Minh, Asia/Tokyo, Asia/Singapore, Australia/Sydney, Europe/London, Europe/Berlin, America/New_York, America/Los_Angeles, UTC)
  - `parseDailyMinutes(value: unknown): 10 | 15 | 20 | null`
  - `isValidTimezone(tz: unknown): tz is string` (kiểm tra bằng `Intl.DateTimeFormat`)
  - `parseReminderTime(value: unknown): string | null` (chấp nhận `"HH:MM"` hoặc `"HH:MM:SS"`, chuẩn hóa về `"HH:MM"`)
  - `isReminderDueNow(params: { reminderTime: string; timezone: string; now?: Date; windowMinutes?: number }): { due: boolean; localDate: string; localMinutes: number }` (mặc định `windowMinutes = 60`: kiểm tra `localMinutes >= targetMinutes && localMinutes < targetMinutes + windowMinutes`, xử lý đúng chuyển ngày)
  - `buildReminderEmail(params: { appOrigin: string; lesson: { slug: string; title: string } | null; dailyGoalMinutes: number; todayMinutes: number; streakDays: number }): { subject: string; html: string; text: string }`
  - `sendReminderEmail(to: string, params: ...): Promise<void>` (dùng `nodemailer` + `SMTP_URL`/`EMAIL_FROM` giống `src/lib/auth/email.ts`, escape HTML, không gắn token/cookie).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass `config.test.ts`, `email.test.ts`.
- **AC:** AC3, AC4, AC5.

### Bước 4 — Đo thời gian audio phát thực (`POST /api/activity` + `LearnerPlayer`)

- [x] Xong
- **File:** `src/features/habits/activity.ts` (tạo), `src/features/habits/activity.test.ts` (tạo), `src/app/api/activity/route.ts` (tạo), `src/app/api/activity/route.test.ts` (tạo), `src/features/player/components/lesson-player.tsx` (sửa), `src/features/player/components/learner-player.tsx` (sửa)
- **Skill:** `react-best-practices` (`rerender-use-ref-transient-values` — giữ biến tích lũy giây trong `useRef`, không gọi `setState` mỗi giây)
- **Làm gì:**
  - `ActivePlaybackTracker` trong `src/features/habits/activity.ts`: nhận các tick khi audio đang phát (`onPlayingTick(nowMs)`), chỉ cộng delta trong `(0, 5000]` ms (bỏ qua bước nhảy khi máy ngủ/treo tab), tích lũy `pendingSeconds`, trả về số giây nguyên cần gửi khi `>= 15` hoặc khi `flush()` (`pause` / `ended` / `pagehide`). Không cộng thời gian khi `paused`.
  - `POST /api/activity`: kiểm Origin (`resolveAppOrigin`), `getCurrentUser()`, `readLimited(request, 512)`, validate `seconds` nguyên `1..120` và `source` ∈ `["audio", "recording"]`. Trong `withUser`: đọc `profile` (`timezone`, `daily_minutes`), upsert `daily_activity` với trần `14400` giây/ngày:
    `minutes = minutes + (floor(least(14400, active_seconds + $3) / 60.0)::int - floor(active_seconds / 60.0)::int)`, `active_seconds = least(14400, active_seconds + $3)`.
    Đọc lại `daily_activity` 60 ngày gần nhất để trả `{ minutes, activeSeconds, dailyGoalMinutes, goalMet, streakDays }`.
  - `LessonPlayer`: thêm prop tùy chọn `onActivePlaySeconds?: (seconds: number, flush: boolean) => void`. Dùng `ActivePlaybackTracker` trong `useRef`, chỉ tick khi `playing === true` (interval 1000ms khi `playing` và `!media.current.paused && !media.current.ended`), flush khi `pause`, `ended`, `visibilitychange` (hidden), `pagehide`, unmount.
  - `LearnerPlayer`: truyền `onActivePlaySeconds` gửi tới `POST /api/activity` với `{ seconds, source: "audio" }` (dùng `sendBeacon` khi `flush`, fallback `fetch(..., { keepalive: true })`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass `activity.test.ts`, `route.test.ts`, `lesson-player.test.tsx`.
- **AC:** AC1, AC5.

### Bước 5 — PWA (`manifest.ts`, icon PNG, `sw.js`) & Web Push chuẩn RFC 8291/VAPID

- [x] Xong
- **File:** `src/app/manifest.ts` (tạo), `public/icons/icon-192.png` (tạo), `public/icons/icon-512.png` (tạo), `public/sw.js` (tạo), `src/lib/push/web-push.ts` (tạo), `src/lib/push/web-push.test.ts` (tạo)
- **Làm gì:**
  - `src/app/manifest.ts`: export default `manifest(): MetadataRoute.Manifest` với `name: "NóiĐi – Luyện nghe và nói tiếng Anh"`, `short_name: "NóiĐi"`, `start_url: "/library"`, `display: "standalone"`, `background_color: "#ffffff"`, `theme_color: "#1857f0"`, `lang: "vi"`, `icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }]`.
  - Tạo 2 file PNG hợp lệ 192×192 và 512×512 bằng script Node thuần (nền `#1857f0` bo tròn với biểu tượng sóng âm / chữ tối giản màu trắng, dùng `zlib.deflateSync` tạo PNG chuẩn, không cần thư viện ngoài).
  - `public/sw.js`: lắng nghe `push` (parse JSON `{ title, body, url, tag }`, gọi `self.registration.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag, data: { url } })`) và `notificationclick` (đóng thông báo, focus tab cùng origin hoặc `clients.openWindow(url)` — chỉ chấp nhận URL bắt đầu bằng `/` để chống open redirect).
  - `src/lib/push/web-push.ts`:
    - `isSafePushEndpoint(url: string): boolean`: chỉ chấp nhận `https://`, độ dài 16..2048, chặn `localhost`, `*.local`, IPv4/IPv6 loopback/private (`127.*`, `10.*`, `192.168.*`, `169.254.*`, `172.16-31.*`, `[::1]`, `[fc00::]/7`, `[fe80::]/10`).
    - `getVapidConfig()`: đọc `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`; trả `null` nếu thiếu bất kỳ biến nào (fail-closed).
    - `isPushFakeEnabled()`: chỉ `true` khi `process.env.NOIDI_PUSH_FAKE === "1"`.
    - `encryptWebPushPayload(plaintext: Buffer, subscription: { p256dh: string; auth: string }): Buffer`: chuẩn RFC 8291 `aes128gcm` bằng `node:crypto` (`createECDH("prime256v1")`, `hkdfSync("sha256", ...)`, `createCipheriv("aes-128-gcm", ...)`).
    - `buildVapidAuthHeader(endpoint: string, config: VapidConfig, nowSec?: number): string`: tạo JWT ES256 (`typ: "JWT", alg: "ES256"`, `aud: origin`, `exp: now + 43200`, `sub: config.subject`) ký bằng `createSign("SHA256")` với key P-256 ở dạng `ieee-p1363`.
    - `sendWebPush(subscription, payload, options?)`: trả `{ ok: true, fake?: boolean } | { ok: false, gone: boolean, status?: number, error: string }`. Timeout 8s (`AbortSignal.timeout(8000)`), không gửi cookie hay header bí mật nào ngoài `Authorization: vapid ...`, `TTL: 3600`, `Content-Encoding: aes128gcm`. Status 404/410 → `gone: true`.
  - `web-push.test.ts`: test kiểm tra giải mã ngược `aes128gcm` khớp nguyên văn plaintext, test VAPID JWT hợp lệ (xác minh chữ ký bằng public key), test `isSafePushEndpoint` chặn SSRF/HTTP/localhost/private IP, test fail-closed khi thiếu VAPID env và `NOIDI_PUSH_FAKE !== "1"`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass `web-push.test.ts`.
- **AC:** AC3, Trọng tâm review #3, #5.

### Bước 6 — API Push Subscribe, Bộ gửi nhắc (`dispatch.ts`), Cron & Admin Test Reminder

- [x] Xong
- **File:** `src/app/api/push/subscribe/route.ts` & `route.test.ts`, `src/features/habits/dispatch.ts` & `dispatch.test.ts`, `src/app/api/cron/send-reminders/route.ts` & `route.test.ts`, `src/app/api/admin/reminders/test/route.ts` & `route.test.ts`
- **Làm gì:**
  - `/api/push/subscribe`: `GET` trả `{ pushEnabled, publicKey, subscriptionCount }`; `POST` validate `isSafePushEndpoint` + `p256dh`/`auth` base64url hợp lệ, upsert `public.push_subscription` qua `withUser`; `DELETE` xóa theo `endpoint` hoặc xóa hết của `user.id` qua `withUser`.
  - `src/features/habits/dispatch.ts`:
    - `pickSuggestedLessonForUser(db, userId)`: chọn 1 bài `published` chưa có `lesson_progress.completed_at` (ưu tiên bài mới nhất), fallback bài `published` mới nhất; trả `{ slug, title } | null`.
    - `sendReminderToUser(db, params)`: gửi nhắc thật (`isTest = false`) — ưu tiên gửi Web Push tới các `push_subscription` của user (nếu `gone: true` thì xóa subscription cũ khỏi DB); nếu ít nhất 1 push thành công → ghi `reminder_log` (`channel='push', status='sent', is_test=false`). Nếu không có subscription hoặc mọi push thất bại → fallback gửi email qua `sendReminderEmail` (nếu `mailConfigured()`) → ghi `reminder_log` (`channel='email', status='sent'|'failed', is_test=false`). Bắt lỗi `23505` (unique constraint) xem như `skipped` (đã gửi hôm nay).
    - `runScheduledReminders(options?)`: chạy trong `system()`, tìm user có `reminder_enabled = true and reminder_time is not null`, lọc bằng `isReminderDueNow`, bỏ qua user đã đạt `daily_activity.minutes >= daily_minutes` hôm nay hoặc đã có `reminder_log` (`is_test = false, status = 'sent'`) cho `local_date`, gọi `sendReminderToUser`. Trả `{ scanned, sentPush, sentEmail, skipped, failed }`.
    - `sendAdminTestReminder(adminUser)`: chỉ gửi tới chính `adminUser.id` / `adminUser.email`. Thử Push (nếu có subscription & VAPID hoặc fake bật) VÀ thử Email (nếu SMTP bật), ghi `reminder_log` với `is_test = true`, trả báo cáo chi tiết 2 kênh.
  - `GET /api/cron/send-reminders`: bảo vệ bằng `CRON_SECRET` (`timingSafeEqual`, < 16 ký tự → `503 cron_not_configured`, sai → `401 unauthorized`), giống `src/app/api/cron/cleanup-recordings/route.ts`.
  - `POST /api/admin/reminders/test`: kiểm `resolveAppOrigin` (403), `getCurrentUser()` (401), `user.isAdmin` (403); không đọc `userId`/`email` từ body; gọi `sendAdminTestReminder(user)`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass toàn bộ test của bước 6.
- **AC:** AC3, AC4, AC5, Admin, Trọng tâm review #1, #3, #4.

### Bước 7 — Nội dung chữ (`habits.ts`) & UI Cài đặt Mục tiêu ngày & Nhắc học (`/settings`)

- [x] Xong
- **File:** `src/content/habits.ts` (tạo), `src/app/(app)/settings/actions.ts` (sửa), `src/app/(app)/settings/actions.test.ts` (tạo), `src/app/(app)/settings/habit-settings-card.tsx` (tạo), `src/app/(app)/settings/habit-settings-card.test.tsx` (tạo), `src/app/(app)/settings/page.tsx` (sửa)
- **Skill:** `react-best-practices` (`async-parallel` — đọc profile, recordings và push_subscription song song bằng `Promise.all` trong `SettingsContent`)
- **Làm gì:**
  - `src/content/habits.ts`: định nghĩa `habitsCopy` đúng các chuỗi tiếng Việt mục 6.1 & 6.2.
  - `updateHabitSettingsAction(input)` trong `src/app/(app)/settings/actions.ts`: `requireUser("/settings")`, validate `parseDailyMinutes`, `isValidTimezone`, `reminderEnabled`, `parseReminderTime` (khi bật nhắc bắt buộc có giờ nhắc hợp lệ), upsert `public.profile`, `revalidatePath("/settings")` và `revalidatePath("/progress")`.
  - `HabitSettingsCard` (`"use client"`): dựng đúng UI spec mục 6.1. Nút Bật thông báo đẩy đăng ký `/sw.js`, xin quyền `Notification.requestPermission()`, gọi `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`, gửi lên `POST /api/push/subscribe`. Nút Tắt gọi `unsubscribe()` + `DELETE /api/push/subscribe`.
  - `SettingsContent` trong `src/app/(app)/settings/page.tsx`: đọc thêm `daily_minutes, timezone, reminder_time, reminder_enabled` từ `profile` và `count` từ `push_subscription` song song; render `<HabitSettingsCard ... />` ngay sau thẻ Tài khoản.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass `actions.test.ts`, `habit-settings-card.test.tsx`.
- **AC:** AC3, AC4, AC5, User journey Người học #1.

### Bước 8 — UI Mục tiêu hôm nay (`/progress`), Khối Nhắc học (`/admin/dashboard`) & Privacy Export

- [x] Xong
- **File:** `src/features/progress/components/daily-goal-card.tsx` (tạo), `src/features/progress/components/progress-dashboard.tsx` (sửa), `src/content/admin.ts` (sửa), `src/features/admin/data.ts` (sửa), `src/features/admin/components/test-reminder-card.tsx` (tạo), `src/features/admin/components/test-reminder-card.test.tsx` (tạo), `src/app/admin/dashboard/page.tsx` (sửa), `src/lib/privacy/export.ts` (sửa)
- **Skill:** `react-best-practices` (`async-parallel`), `composition-patterns`
- **Làm gì:**
  - `DailyGoalCard`: dựng đúng UI spec mục 6.2; nhận `todayMinutes`, `dailyGoalMinutes`, `todayGoalMet`, `streakDays`, `restDayUsedThisWeek`.
  - `ProgressDashboard`: gắn `<DailyGoalCard />` lên trên cùng (hiển thị ngay cả khi `!summary.hasAnyActivity` để người học mới thấy thanh mục tiêu ngày và tiến độ ngay).
  - `src/features/admin/data.ts`: thêm `getAdminReminderStatsToday()` gọi `select total_sent, push_sent, email_sent from public.admin_reminder_stats_today($1)` với `"Asia/Ho_Chi_Minh"` sau `requireAdmin("/admin/dashboard")`.
  - `TestReminderCard` (`"use client"`): dựng đúng UI spec mục 6.3, gọi `POST /api/admin/reminders/test`, hiển thị kết quả từng kênh (Đẩy / Email + bài gợi ý).
  - `src/app/admin/dashboard/page.tsx`: thêm `<section>` **Nhắc học hôm nay** dùng `<Suspense fallback={loading}>`.
  - `src/lib/privacy/export.ts`: xuất thêm `reminder_log` (chỉ chọn `id, local_date, channel, status, is_test, lesson_slug, created_at`, bỏ `error_message`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → toàn bộ xanh.
- **AC:** User journey Người học #3, Admin #1.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1: Phút học từ audio phát + ghi âm, không tính treo | unit | `src/features/habits/activity.test.ts`, `src/app/api/activity/route.test.ts`, `src/features/progress/record.test.ts` | Không cộng khi pause/nhảy thời gian treo; tích lũy giây thực → tăng phút khi đủ 60s; chặn trần 14400s |
| AC2: 1 ngày nghỉ/tuần không mất streak | unit | `src/features/progress/metrics.test.ts` | Nghỉ 1 ngày giữ streak; nghỉ 2 ngày cùng tuần đứt; nghỉ Chủ Nhật + Thứ Hai tuần kế giữ; ngày dưới mục tiêu không tăng |
| AC3: Push PWA + fallback email | unit | `src/lib/push/web-push.test.ts`, `src/features/habits/dispatch.test.ts`, `src/features/habits/email.test.ts` | Mã hóa/giải mã RFC 8291, VAPID ES256, push 410 xóa subscription & fallback email, email có bài gợi ý |
| AC4: Tối đa 1 nhắc/ngày; tắt hoàn toàn | pgTAP + unit | `db/tests/24_daily_goal_reminders.test.sql`, `src/features/habits/dispatch.test.ts` | Unique index chặn dòng thật thứ 2; `reminder_enabled=false` không gửi |
| AC5: Ngày theo múi giờ người học | unit | `src/features/habits/config.test.ts`, `src/features/progress/metrics.test.ts` | `isReminderDueNow` với `Asia/Ho_Chi_Minh` vs `America/New_York` |
| Admin: Gửi nhắc thử + ô đếm hôm nay | unit + pgTAP | `src/app/api/admin/reminders/test/route.test.ts`, `src/features/admin/components/test-reminder-card.test.tsx`, `db/tests/24_daily_goal_reminders.test.sql` | Chặn user thường (403); chỉ gửi tới chính admin; không nhận `userId` từ body; đếm hôm nay không tính `is_test` |
| Review #1, #2, #3, #4, #5 (phân quyền, fail-closed, SSRF, trùng cron) | unit + pgTAP | `route.test.ts` (activity, push/subscribe, cron, admin/test), `web-push.test.ts`, `24_daily_goal_reminders.test.sql` | Thiếu `CRON_SECRET` → 503; thiếu VAPID → fail-closed; chặn endpoint HTTP/localhost/IP nội bộ; RLS cách ly user |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs lint types test schema seed skills pipeline
```

Ngoài sandbox (điều phối viên chạy):
```bash
npm run db:start
npm run db:reset
npm run db:types
node scripts/agents/verify.mjs db
npm run build
```

## 10. Không được làm

- Không cài thêm gói npm nào ngoài `package.json` hiện có.
- Không sửa migration cũ trong `db/migrations/`.
- Không commit `.env*`, không dùng hex/px rời trong component React.
- Không cho phép `POST /api/admin/reminders/test` gửi nhắc tới email/user khác ngoài admin đang đăng nhập.
- Không bật `NOIDI_PUSH_FAKE` mặc định (chỉ `"1"` mới bật).

## 11. Câu hỏi còn mở

(Không có)
