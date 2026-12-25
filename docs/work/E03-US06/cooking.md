---
id: E03-US06
status: implemented
implementer: subagent
updated: 2026-12-20
pr: https://github.com/votuandi/noidi/pull/44
---

# Cooking · E03-US06 · Nghe khi di chuyển

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling:` trong báo cáo. Không commit.

## 1. Phạm vi

**Làm:**
- Migration `db/migrations/20261220120000_commute_listening.sql`: thêm `commute_minutes`, `commute_seconds` vào `public.daily_activity` và RPC `public.admin_commute_stats(p_days integer default 7)` (SECURITY DEFINER, kiểm `is_admin()`). Cập nhật `src/lib/db/types.ts` và pgTAP `db/tests/21_commute_listening.test.sql`.
- Route `POST /api/commute/activity` (`src/app/api/commute/activity/route.ts` + `route.test.ts`): cộng giây nghe di chuyển vào `daily_activity` (`commute_seconds`, `commute_minutes`, `minutes`).
- Module thuần `src/features/commute/`: `playlist.ts`, `engine.ts`, `media-session.ts` + unit tests.
- DAL `src/features/commute/data.ts`, copy `src/content/commute.ts`, trang `/commute` (`src/app/(app)/commute/page.tsx`), trình phát `CommutePlayer` (`src/features/commute/components/commute-player.tsx` + `commute-player.test.tsx`).
- Lối vào **Nghe khi di chuyển** ở `/library` (`src/app/(app)/library/page.tsx`) và tổng kết bài học (`src/features/listening/components/lesson-flow.tsx` / `src/features/tests/components/listening-result-view.tsx`).
- Dashboard admin (`/admin/dashboard`): `getAdminCommuteStats()` (`src/features/admin/data.ts`), copy `src/content/admin.ts`, ô **Phút nghe khi di chuyển / tổng phút (7 ngày)** (`src/app/admin/dashboard/page.tsx`).

**Không làm:**
- Không thêm nút trên trang Hôm nay (thuộc E02-US03).
- Không cài thư viện npm mới.
- Không sửa migration đã merge.

## 2. Chuẩn bị

Không cần gói npm mới hay biến môi trường mới. Postgres local (`noidi-db-1`) đang chạy sẵn.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261220120000_commute_listening.sql` | tạo | Thêm cột `commute_minutes`, `commute_seconds` vào `daily_activity` và RPC `admin_commute_stats` | 1 |
| `db/tests/21_commute_listening.test.sql` | tạo | Test pgTAP cột mới, ràng buộc, RLS và quyền admin cho `admin_commute_stats` | 1 |
| `src/lib/db/types.ts` | sửa | Cập nhật kiểu sinh từ DB (`npm run db:types`) | 1 |
| `src/app/api/commute/activity/route.ts` | tạo | Ghi nhận giây/phút nghe khi di chuyển vào `daily_activity` | 2 |
| `src/app/api/commute/activity/route.test.ts` | tạo | Unit test validate, trần 120s/lần & 14400s/ngày, Origin/401/403 | 2 |
| `src/features/commute/playlist.ts` | tạo | Kiểu `CommuteTrack` và hàm thuần `buildCommutePlaylist()` | 3 |
| `src/features/commute/playlist.test.ts` | tạo | Unit test thứ tự danh sách phát (gần nhất, 7 ngày, câu shadowing < 75, fallback) | 3 |
| `src/features/commute/engine.ts` | tạo | Logic thuần lặp mỗi câu 2 lần + khoảng lặng giữa câu (`decideSentenceStep`, `COMMUTE_GAPS`, `COMMUTE_SPEEDS`) | 3 |
| `src/features/commute/engine.test.ts` | tạo | Unit test lặp 2 lần, khoảng lặng, cuối bài, clip đơn | 3 |
| `src/features/commute/media-session.ts` | tạo | Tích hợp Media Session API an toàn (`syncMediaSession`, `clearMediaSession`) | 3 |
| `src/features/commute/media-session.test.ts` | tạo | Unit test metadata, playbackState, handlers, chịu lỗi khi trình duyệt ném exception | 3 |
| `src/content/commute.ts` | tạo | Toàn bộ copy tiếng Việt cho trang `/commute` và nút lối vào | 4 |
| `src/features/commute/data.ts` | tạo | Server DAL `getCommutePlaylist(userId)` (lọc `status = 'published'`) | 4 |
| `src/features/commute/components/commute-player.tsx` | tạo | Trình phát di chuyển 1 `<audio playsInline>`, Media Session, lặp câu 2×, khoảng lặng, flush mục tiêu ngày | 4 |
| `src/features/commute/components/commute-player.test.tsx` | tạo | Unit test UI/trạng thái, tùy chọn lặp 2× + khoảng lặng, mục tiêu ngày | 4 |
| `src/app/(app)/commute/page.tsx` | tạo | Trang `/commute` (Server Component + Suspense) | 4 |
| `src/app/(app)/library/page.tsx` | sửa | Thêm nút **Nghe khi di chuyển** dẫn tới `/commute` | 5 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Thêm liên kết **Nghe khi di chuyển** ở khu vực bước Shadowing / tổng kết bài | 5 |
| `src/content/admin.ts` | sửa | Thêm copy cho ô thống kê phút nghe khi di chuyển 7 ngày | 5 |
| `src/features/admin/data.ts` | sửa | Thêm `getAdminCommuteStats()` gọi `public.admin_commute_stats(7)` | 5 |
| `src/app/admin/dashboard/page.tsx` | sửa | Hiển thị ô **Phút nghe khi di chuyển / tổng phút (7 ngày)** trong mục Người học | 5 |

## 4. Dữ liệu

```sql
-- db/migrations/20261220120000_commute_listening.sql
alter table public.daily_activity
  add column commute_minutes integer not null default 0 check (commute_minutes >= 0),
  add column commute_seconds integer not null default 0 check (commute_seconds >= 0);

alter table public.daily_activity
  add constraint daily_activity_commute_le_total_check
  check (commute_minutes <= minutes);

comment on column public.daily_activity.commute_minutes is
  'Số phút nghe ở chế độ Nghe khi di chuyển trong ngày (đã được cộng vào minutes).';
comment on column public.daily_activity.commute_seconds is
  'Tổng số giây nghe khi di chuyển trong ngày để cộng dồn chính xác thành phút nguyên.';

create or replace function public.admin_commute_stats(p_days integer default 7)
returns table (commute_minutes bigint, total_minutes bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 7), 90));
  v_from date := ((now() at time zone 'Asia/Ho_Chi_Minh')::date - (v_days - 1));
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    coalesce(sum(d.commute_minutes), 0)::bigint as commute_minutes,
    coalesce(sum(d.minutes), 0)::bigint as total_minutes
  from public.daily_activity d
  where d.date >= v_from;
end;
$$;

revoke all on function public.admin_commute_stats(integer) from public;
grant execute on function public.admin_commute_stats(integer) to noidi_app;
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/commute/activity` | POST | Người học đăng nhập (Origin khớp `resolveAppOrigin`) | JSON `{ seconds: number }` (nguyên `1..120`) | `200` `{ minutes: number, commuteMinutes: number, commuteSeconds: number, dailyGoalMinutes: number }` | `400` (body/seconds sai), `401`, `403` (Origin sai), `413` (> 512 B), `500` |

## 6. UI spec

### 6.1 Trang `/commute` (`CommutePlayer`)
- Container: thừa hưởng layout `(app)` (`shell`, nội dung `max-w-3xl`).
- Thẻ **Mục tiêu hôm nay** (`rounded-3xl bg-mist p-5`):
  - Tiêu đề `"Mục tiêu hôm nay"`, số lớn `X / Y phút`, chú thích `"Trong đó Z phút nghe khi di chuyển"`, thanh tiến độ `bg-white` / fill `bg-azure` (`role="progressbar"`).
- Thẻ **Trình phát di chuyển** (`rounded-3xl border border-ink/10 bg-white p-5 sm:p-6 shadow-sm`):
  - Nhãn nhóm (`Bài vừa học` / `Bài tuần này` / `Câu shadowing cần luyện` / `Bài gợi ý`) dạng pill `bg-azure/10 text-azure`.
  - Tên bài (`font-display text-2xl font-bold text-ink`) + phụ đề (tình huống hoặc câu tiếng Anh `lang="en"` nếu là clip).
  - Câu hiện tại đang phát (`lang="en"`, `text-base text-ink-soft`) + nhãn trạng thái khi đang nghỉ khoảng lặng (`"Khoảng lặng để nhẩm theo…"` có `aria-live="polite"`).
  - Thanh thời gian (`0:12 / 1:45`) + range input tua.
  - Hàng điều khiển lớn dễ bấm 1 tay: Trước (`min-h-12 min-w-12`), Tua lùi 10s, **Phát / Tạm dừng** (`min-h-14 min-w-14 bg-azure text-white rounded-full`), Tua tới 10s, Sau (`min-h-12 min-w-12`).
  - Khối **Tùy chọn nhẩm theo** (`rounded-2xl bg-mist/60 p-4`):
    - Công tắc `role="switch"` `"Lặp mỗi câu 2 lần"` (`min-h-11`).
    - Nhóm nút chọn **Khoảng lặng giữa câu**: `Tắt`, `1,5s`, `3s`, `5s` (`min-h-11 rounded-full`).
    - Nhóm nút chọn **Tốc độ**: `0.75×`, `0.9×`, `1×`, `1.15×` (`min-h-11 rounded-full`).
- Danh sách phát (`rounded-3xl bg-mist p-5`): danh sách bài bấm chọn trực tiếp (`min-h-12`), đánh dấu bài đang phát (`border-azure bg-white`).
- Luôn giữ đúng **1 thẻ `<audio playsInline preload="auto">`** ở gốc `CommutePlayer` (không gắn `key={track.id}` lên `<audio>`!).

### 6.2 Nút lối vào & Admin Dashboard
- `/library`: đặt nút `ButtonLink` (`tone="blue"`, icon `Headphones`, `href="/commute"`) nhãn `"Nghe khi di chuyển"` cạnh tiêu đề Thư viện (responsive: xếp dọc trên 375px, ngang trên `sm:flex-row sm:items-end sm:justify-between`).
- Tổng kết bài học (`LessonFlow` ở bước shadowing/tổng kết): nút `ButtonLink` (`tone="outlineInk"`, icon `Headphones`, `href="/commute"`) nhãn `"Nghe khi di chuyển"`.
- `/admin/dashboard` mục **Người học**: lưới `grid gap-4 sm:grid-cols-2` gồm ô `"Lượt nghe hoàn thành (7 ngày)"` và ô `"Phút nghe khi di chuyển / tổng phút (7 ngày)"` hiển thị `X / Y phút` kèm dòng tỷ lệ `Z%` (hoặc `—` khi tổng = 0).

## 7. Các bước thực hiện

### Bước 1 — Migration DB, pgTAP và `db:types`
- [x] Xong
- **File:** `db/migrations/20261220120000_commute_listening.sql`, `db/tests/21_commute_listening.test.sql`, `src/lib/db/types.ts`
- **Làm gì:** Tạo migration theo mục 4; viết pgTAP kiểm tra cột `commute_minutes`/`commute_seconds`, ràng buộc `commute_minutes <= minutes`, RLS của `daily_activity`, `admin_commute_stats(7)` từ chối user thường (`42501`) và trả tổng đúng cho admin (chỉ tính 7 ngày gần nhất). Chạy `npm run db:reset && npm run db:types && npm run db:test`.
- **Kiểm tra xong bước:** `npm run db:test` → pass toàn bộ.
- **AC:** AC4, Trọng tâm review #1.

### Bước 2 — API `POST /api/commute/activity`
- [x] Xong
- **File:** `src/app/api/commute/activity/route.ts`, `src/app/api/commute/activity/route.test.ts`
- **Làm gì:**
  - Kiểm `resolveAppOrigin`, `getCurrentUser()`, `readLimited(request, 512)`.
  - Parse JSON `{ seconds }`: bắt buộc số nguyên `1 <= seconds <= 120` (sai → `400`).
  - Trong `withUser(user, async db => ...)`:
    - Đọc `profile` (`timezone`, `daily_minutes`), mặc định `Asia/Ho_Chi_Minh` và `15`.
    - Tính ngày hiện tại theo timezone user (`getLocalDateString` hoặc SQL `(now() at time zone $2)::date`).
    - Đọc dòng `daily_activity` hôm nay (nếu có), tính `cappedAdd = Math.max(0, Math.min(seconds, 14400 - existingCommuteSeconds))`, `newCommuteSeconds = existingCommuteSeconds + cappedAdd`, `deltaMinutes = Math.floor(newCommuteSeconds / 60) - Math.floor(existingCommuteSeconds / 60)`.
    - Upsert `public.daily_activity (user_id, date, minutes, commute_minutes, commute_seconds)` cộng `deltaMinutes` vào cả `minutes` và `commute_minutes` và cập nhật `commute_seconds = newCommuteSeconds`.
    - Trả `200` `{ minutes, commuteMinutes, commuteSeconds, dailyGoalMinutes }` với `Cache-Control: no-store`.
  - Viết unit tests đầy đủ (403 Origin, 401 unauth, 400 invalid/negative/over-120, 200 cộng dồn 40s + 30s → 1 phút, trần 14.400s/ngày).
- **Kiểm tra xong bước:** `npx vitest run src/app/api/commute/activity/route.test.ts` → pass.
- **AC:** AC4, Trọng tâm review #2.

### Bước 3 — Module thuần `playlist.ts`, `engine.ts`, `media-session.ts` + tests
- [x] Xong
- **File:** `src/features/commute/playlist.ts`, `playlist.test.ts`, `engine.ts`, `engine.test.ts`, `media-session.ts`, `media-session.test.ts`
- **Làm gì:**
  - `playlist.ts`: định nghĩa `CommuteSegment`, `CommuteTrack`, `CommutePlaylistData`, và `buildCommutePlaylist({ recentLessons, weekLessons, lowShadowClips, fallbackLessons })` loại trùng bài theo `lessonSlug`, ưu tiên `recent` → `week` → `low_shadow` (tối đa 8 câu) → `suggested` (chỉ khi `recent` & `week` rỗng).
  - `engine.ts`: `COMMUTE_GAPS = [0, 1500, 3000, 5000] as const`, `COMMUTE_SPEEDS = [0.75, 0.9, 1, 1.15] as const`, `decideSentenceStep(...)` xử lý lặp 2 lần & khoảng lặng, `findSegmentIndexAt(segments, timeMs)`, `computeCommuteSharePercent(commuteMinutes, totalMinutes)`.
  - `media-session.ts`: `syncMediaSession(...)` và `clearMediaSession()` bọc `try/catch` từng API (`MediaMetadata`, `setPositionState`, từng `setActionHandler`).
- **Kiểm tra xong bước:** `npx vitest run src/features/commute/` → pass.
- **AC:** AC1, AC2, AC3, Trọng tâm review #3, #4.

### Bước 4 — DAL, copy, `CommutePlayer` và trang `/commute`
- [x] Xong
- **File:** `src/content/commute.ts`, `src/features/commute/data.ts`, `src/features/commute/components/commute-player.tsx`, `commute-player.test.tsx`, `src/app/(app)/commute/page.tsx`
- **Làm gì:**
  - `data.ts`: `getCommutePlaylist(userId)` dùng `withUser({ id: userId }, ...)` với `Promise.all`, mọi truy vấn bài học lọc tường minh `l.status = 'published'`, lấy `lesson_progress` (gần nhất & 7 ngày), `speech_attempt` (`overall < 75`), `daily_activity` hôm nay + `profile`, và fallback published lessons.
  - `commute-player.tsx`: `"use client"`, 1 thẻ `<audio ref={audioRef} playsInline preload="auto" />` không unmount khi đổi bài; kết nối `syncMediaSession` & `clearMediaSession`; xử lý `timeupdate` bằng `decideSentenceStep` + `gapTimer` (hủy timer khi pause/chuyển bài/unmount); xử lý `ended` để tự chuyển bài tiếp; theo dõi giây nghe thật và flush tới `POST /api/commute/activity` mỗi 30s + khi pause + khi `visibilitychange` (hidden) / `pagehide` (`keepalive: true`); lưu tùy chọn vào `localStorage` (`noidi:commute:v1`).
  - `page.tsx`: Server Component có `Suspense` + skeleton, gọi `requireUser("/commute")` và `getCommutePlaylist(user.id)`.
- **Skill:** `react-best-practices`: `async-parallel`, `rerender-memo`.
- **Kiểm tra xong bước:** `npx vitest run src/features/commute/` → pass.
- **AC:** AC1, AC2, AC3, AC4, Trọng tâm review #4, #5.

### Bước 5 — Nút lối vào (`/library`, tổng kết bài) và Admin Dashboard
- [x] Xong
- **File:** `src/app/(app)/library/page.tsx`, `src/features/listening/components/lesson-flow.tsx`, `src/content/admin.ts`, `src/features/admin/data.ts`, `src/app/admin/dashboard/page.tsx`
- **Làm gì:**
  - `/library`: thêm `ButtonLink` (`tone="blue"`, icon `Headphones`, `href="/commute"`) cạnh tiêu đề Thư viện.
  - `lesson-flow.tsx`: thêm liên kết `ButtonLink` (`tone="outlineInk"`, icon `Headphones`, `href="/commute"`) trong phần cuối bước Shadowing / tổng kết bài ở `mode === "learner"`.
  - `admin/data.ts`: thêm `getAdminCommuteStats()` gọi `select commute_minutes, total_minutes from public.admin_commute_stats(7)` qua `withUser(user, ...)` (có `requireAdmin("/admin/dashboard")`).
  - `admin/dashboard/page.tsx` & `src/content/admin.ts`: hiển thị ô **Phút nghe khi di chuyển / tổng phút (7 ngày)** cạnh ô Lượt nghe hoàn thành (7 ngày) trong mục Người học (`grid gap-4 sm:grid-cols-2`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → pass.
- **AC:** User journey Người học & Admin, AC4.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| Trọng tâm #1 · Quyền admin của `admin_commute_stats` & ràng buộc `daily_activity` | pgTAP | `db/tests/21_commute_listening.test.sql` | User thường bị từ chối `42501`, admin nhận tổng 7 ngày chính xác, RLS user B bị chặn |
| AC4 + Trọng tâm #2 · API `POST /api/commute/activity` | unit | `src/app/api/commute/activity/route.test.ts` | Cộng dồn giây thành phút, chặn `seconds` sai/âm/>120, áp trần 14.400s/ngày, Origin/401 |
| AC1 + Trọng tâm #3 · Media Session API | unit | `src/features/commute/media-session.test.ts` | Đặt metadata/playbackState/position/handlers, không văng lỗi khi trình duyệt không hỗ trợ hoặc ném lỗi |
| AC2, AC3 + Trọng tâm #4 · Lặp mỗi câu 2 lần & khoảng lặng | unit | `src/features/commute/engine.test.ts`, `commute-player.test.tsx` | Lặp 2 lần, khoảng lặng 1.5s/3s/5s, chuyển bài, hủy timer khi pause/unmount |
| Playlist & Trọng tâm #5 · Chỉ lấy bài `published` | unit | `src/features/commute/playlist.test.ts` | Đúng thứ tự recent → week → low_shadow → fallback, không trùng bài |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
npm run db:check
```

## 10. Không được làm

- Không sửa migration đã merge.
- Không thêm thư viện npm mới.
- Không viết hex/px rời trong component.
- Không unmount `<audio>` khi chuyển bài trong `CommutePlayer`.

## 11. Câu hỏi còn mở

(rỗng)
