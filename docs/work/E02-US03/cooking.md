---
id: E02-US03
status: implemented
implementer: herdr-worker
updated: 2026-12-27
pr: https://github.com/votuandi/noidi/pull/55
---

# Cooking · E02-US03 · Bài gợi ý hôm nay

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo `docs/work/E02-US03/implement-report.md`. Không commit/push.

## 1. Phạm vi

**Làm:**
- Migration `db/migrations/20261227100000_today_session_start.sql` (bảng `public.lesson_session_start` + RLS + RPC `public.admin_today_session_stats`) và test pgTAP `db/tests/26_today_session_start.test.sql`.
- Thuật toán gợi ý thuần `src/features/today/recommend.ts` (bài chính theo thứ tự ưu tiên + 2 bài thay thế cùng trình độ), chọn "5 câu điểm thấp nhất tuần này" `src/features/today/lowest-sentences.ts`, tính tỷ lệ phiên từ Hôm nay `src/features/today/stats.ts`, và chuỗi tiếng Việt `src/content/today.ts`.
- DAL server `src/features/today/data.ts` + route `POST /api/lesson-session` (`src/app/api/lesson-session/route.ts`).
- Giao diện `/today` (`src/app/(app)/today/page.tsx` + components trong `src/features/today/components/`).
- Điều hướng & trang đích đăng nhập: `DEFAULT_NEXT_PATH = "/today"`, `src/proxy.ts` thêm `"/today/:path*"`, `AppNav` thêm mục "Hôm nay" đầu tiên, `Logo` trỏ `/today`, `settings/actions.ts` revalidate `/today`, `/lesson/[slug]` truyền `?from=library`, `/lesson/[slug]/learn` nhận `?from=...` và `?step=shadowing`.
- Ô KPI "Phiên bắt đầu từ Hôm nay (7 ngày)" trên `/admin/dashboard`.
- Cập nhật assertion đăng nhập trong `tests/e2e/e00-us02-auth.spec.ts` và thêm test unit/E2E cho E02-US03.

**Không làm:**
- Không đổi thuật toán SM-2 ở `/vocab`.
- Không đọc số liệu từ PostHog API; dùng DB `lesson_session_start`.
- Không sửa `adminGateRedirect` (`/library?notice=no-admin`) để giữ nguyên 4 bộ test phân quyền admin.
- Không thêm gói npm mới hay biến môi trường mới.

## 2. Chuẩn bị

Không cần thêm gói npm hay biến môi trường mới. Migration và `npm run db:types` cần Docker Postgres (`npm run db:start`); nếu môi trường worker chạy được Docker thì chạy `npm run db:reset && npm run db:types && npm run db:test`, ngược lại ghi rõ trong `implement-report.md` để điều phối viên chạy.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261227100000_today_session_start.sql` | tạo | Bảng `lesson_session_start` + RLS + RPC `admin_today_session_stats` | 1 |
| `db/tests/26_today_session_start.test.sql` | tạo | Test pgTAP RLS + RPC `admin_today_session_stats` | 1 |
| `src/lib/db/types.ts` | sửa (sinh lại) | Thêm kiểu bảng `lesson_session_start` | 1 |
| `src/content/today.ts` | tạo | Toàn bộ nội dung chữ tiếng Việt của trang `/today` | 2 |
| `src/features/today/recommend.ts` | tạo | Thuật toán thuần chọn bài chính + 2 bài thay thế | 2 |
| `src/features/today/recommend.test.ts` | tạo | Unit test đầy đủ thứ tự ưu tiên & fallback | 2 |
| `src/features/today/lowest-sentences.ts` | tạo | Lọc tối đa 5 câu điểm thấp nhất tuần này (điểm mới nhất mỗi câu) | 2 |
| `src/features/today/lowest-sentences.test.ts` | tạo | Unit test 5 câu điểm thấp nhất tuần | 2 |
| `src/features/today/stats.ts` | tạo | Parse `source` phiên học + tính % phiên từ Hôm nay + % mục tiêu ngày | 2 |
| `src/features/today/stats.test.ts` | tạo | Unit test `stats.ts` | 2 |
| `src/features/today/data.ts` | tạo | Server DAL `getTodayData(user)` đọc toàn bộ dữ liệu trang `/today` | 3 |
| `src/features/today/data.test.ts` | tạo | Unit test `getTodayData` (lọc `published`, fallback timezone/daily_minutes) | 3 |
| `src/app/api/lesson-session/route.ts` | tạo | `POST /api/lesson-session` ghi nhận nguồn phiên học (dedup 30 phút) | 3 |
| `src/app/api/lesson-session/route.test.ts` | tạo | Unit test Origin/401/400/404/dedup/204 | 3 |
| `src/features/today/components/today-dashboard.tsx` | tạo | UI trang `/today` (bài chính, mục tiêu ngày, từ cần ôn, 2 bài thay thế, 5 câu điểm thấp) | 4 |
| `src/features/today/components/today-dashboard.test.tsx` | tạo | Test render SSR cho mọi trạng thái của `TodayDashboard` | 4 |
| `src/app/(app)/today/page.tsx` | tạo | Route `/today` (Server Component + Suspense skeleton + lời mời onboarding) | 4 |
| `src/lib/auth/next-path.ts` | sửa | Đổi `DEFAULT_NEXT_PATH = "/today"` | 5 |
| `src/proxy.ts` | sửa | Thêm `"/today/:path*"` vào `config.matcher` | 5 |
| `src/content/progress.ts` | sửa | Thêm `today: "Hôm nay"` vào `appNavCopy` | 5 |
| `src/components/app/app-nav.tsx` | sửa | Thêm mục `/today` ("Hôm nay") lên vị trí đầu tiên | 5 |
| `src/app/(app)/layout.tsx` | sửa | Đổi `<Logo href="/today" ... />` | 5 |
| `src/app/(app)/settings/actions.ts` | sửa | Thêm `revalidatePath("/today")` trong 2 server action cập nhật thói quen & hồ sơ | 5 |
| `src/app/(app)/settings/actions.test.ts` | sửa | Cập nhật assert `revalidatePath` bao gồm `"/today"` | 5 |
| `src/app/(app)/lesson/[slug]/page.tsx` | sửa | Đọc `searchParams.from` qua `parseSessionSource` (mặc định `"library"`) và gắn vào nút Bắt đầu `/lesson/${slug}/learn?from=${source}` | 5 |
| `src/app/manifest.ts` | sửa | Đổi `start_url` PWA sang `"/today"` | 5 |
| `public/sw.js` | sửa | Đổi URL dự phòng khi bấm thông báo sang `"/today"` | 5 |
| `src/features/listening/passes.ts` | sửa | `initialView` nhận thêm `wantsShadowing?: boolean` → trả `"shadowing"` | 5 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Nhận `sessionSource?: "today" \| "library" \| "other"` và `wantsShadowing?: boolean`; gọi `POST /api/lesson-session` 1 lần khi `mode === "learner"` | 5 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Đọc `query.from` và `query.step === "shadowing"`, truyền vào `LessonFlow` | 5 |
| `src/content/admin.ts` | sửa | Thêm copy `todaySessionStats` cho ô KPI admin | 6 |
| `src/features/admin/data.ts` | sửa | Thêm `getAdminTodaySessionStats()` gọi `admin_today_session_stats(7)` | 6 |
| `src/app/admin/dashboard/page.tsx` | sửa | Hiển thị ô "Phiên bắt đầu từ Hôm nay (7 ngày)" trong mục Người học | 6 |
| `tests/e2e/e00-us02-auth.spec.ts` | sửa | Cập nhật kỳ vọng sau đăng nhập là `/today` thay vì `/library` | 6 |

## 4. Dữ liệu

File `db/migrations/20261227100000_today_session_start.sql`:

```sql
-- E02-US03: Bài gợi ý hôm nay — theo dõi nguồn bắt đầu phiên học và RPC thống kê 7 ngày cho admin.

create table public.lesson_session_start (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lesson(id) on delete cascade,
  source text not null check (source in ('today', 'library', 'other')),
  started_at timestamptz not null default now()
);

create index lesson_session_start_started_at_idx
  on public.lesson_session_start (started_at desc);

create index lesson_session_start_user_lesson_started_idx
  on public.lesson_session_start (user_id, lesson_id, started_at desc);

alter table public.lesson_session_start enable row level security;

create policy lesson_session_start_select_own
  on public.lesson_session_start
  for select
  to noidi_app
  using (user_id = auth.uid());

create policy lesson_session_start_insert_own
  on public.lesson_session_start
  for insert
  to noidi_app
  with check (user_id = auth.uid());

grant select, insert on public.lesson_session_start to noidi_app;

create or replace function public.admin_today_session_stats(p_days integer default 7)
returns table (today_sessions bigint, total_sessions bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 7), 90));
  v_from timestamptz := now() - make_interval(days => v_days);
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    count(*) filter (where s.source = 'today')::bigint as today_sessions,
    count(*)::bigint as total_sessions
  from public.lesson_session_start s
  where s.started_at >= v_from;
end;
$$;

revoke all on function public.admin_today_session_stats(integer) from public;
grant execute on function public.admin_today_session_stats(integer) to noidi_app;
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/lesson-session` | `POST` | `LessonFlow` (`mode === "learner"`) | JSON `{ slug: string, source: "today" \| "library" \| "other" }` (≤ 512 bytes) | `204 No Content`, `Cache-Control: no-store` | `403` sai Origin; `401` chưa đăng nhập; `413` body > 512 bytes; `400` JSON/field sai hoặc khóa thừa; `404` slug sai dạng hoặc bài không `published`; `500` lỗi DB |

Quy tắc dedup: trong transaction `withUser(user)`, nếu đã tồn tại dòng `lesson_session_start` của `(user_id, lesson_id)` với `started_at >= now() - interval '30 minutes'` thì không chèn thêm, vẫn trả `204`.

## 6. UI spec

### Trang Hôm nay — route `/today` (layout `src/app/(app)/layout.tsx`)

Wireframe (375 px):
```
┌─────────────────────────────────┐
│ Hôm nay                         │
│ Mở app là biết ngay việc cần    │
│ làm hôm nay.                    │
├─────────────────────────────────┤
│ [Mục tiêu hôm nay]              │
│ 5 / 15 phút  (thanh progress)   │
├─────────────────────────────────┤
│ [Từ cần ôn]                     │
│ 12 từ đến hạn       [Ôn ngay →] │
├─────────────────────────────────┤
│ ★ BÀI CHÍNH (bg-mist / viền)    │
│ [Đang học dở] [Họp]             │
│ Tiêu đề bài học chính           │
│ Tình huống mô tả ngắn...        │
│ [B1] [Giọng Mỹ] [2 phút]        │
│ [       Học tiếp →            ] │
├─────────────────────────────────┤
│ Hoặc chọn bài khác cùng trình độ│
│ ┌─────────────────────────────┐ │
│ │ Bài thay thế 1  [Bắt đầu →] │ │
│ └─────────────────────────────┘ │
│ ┌─────────────────────────────┐ │
│ │ Bài thay thế 2  [Bắt đầu →] │ │
│ └─────────────────────────────┘ │
├─────────────────────────────────┤
│ 5 câu điểm thấp nhất tuần này   │
│ (chỉ hiện khi có dữ liệu chấm)  │
│ • "Could you send..."  48đ [Luyện]│
└─────────────────────────────────┘
```

Wireframe (1280 px):
- Phần đầu: tiêu đề trái + 2 thẻ tóm tắt ngang (`grid gap-4 md:grid-cols-2`): **Mục tiêu hôm nay** và **Từ cần ôn**.
- Khối **Bài chính**: thẻ hero nổi bật (`rounded-3xl border border-azure/20 bg-mist p-6 sm:p-8`), nút chính `ButtonLink` tone `orange` (khi `continue`) hoặc `blue` (khi `start`), cao ≥ 52 px (`min-h-13`), góc phải trên desktop hoặc rộng 100% trên 375 px.
- Khối **Hoặc chọn bài khác cùng trình độ**: lưới 2 cột `grid gap-4 md:grid-cols-2`, mỗi thẻ `rounded-2xl border border-ink/10 bg-white p-5`.
- Khối **5 câu điểm thấp nhất tuần này**: danh sách `divide-y divide-ink/10 rounded-2xl border border-ink/10 bg-white`, mỗi dòng hiện văn bản câu (`lang="en"`), tên bài, badge điểm (kèm màu + biểu tượng + số điểm, dùng `resolveScoreTone` theo ngưỡng hoặc `<60` `text-bad`, `<80` `text-warn`, `>=80` `text-good`), nút **Luyện lại** (`min-h-11`).

| Mục | Giá trị |
| --- | --- |
| Container | Dùng `<main className="shell flex-1 py-10 sm:py-16">` có sẵn của `(app)/layout.tsx`; nội dung trang bọc `flex flex-col gap-8` |
| Màu | `bg-white`, `bg-mist`, `text-ink`, `text-ink-soft`, `text-azure`, `bg-azure`, `border-azure/20`, `border-ink/10`, `text-good`/`bg-good`, `text-warn`, `text-bad`, `text-tangerine` |
| Kiểu chữ | Tiêu đề trang `font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-ink`; tiêu đề khối `font-display text-2xl font-bold text-ink`; tiêu đề bài chính `font-display text-2xl sm:text-3xl font-bold text-ink`; số liệu `font-display text-3xl font-extrabold tabular-nums text-ink`; mô tả `text-base text-ink-soft`; chú thích `text-sm text-ink-soft` |
| Hình khối | Thẻ chính `rounded-3xl`, thẻ phụ/tóm tắt `rounded-2xl`, chip & nút `rounded-full` |
| Component dùng lại | `ButtonLink` (`@/components/button-link`), `StateNotice` (`@/features/admin/components/state-notice`) |
| Trạng thái | Loading: skeleton `animate-pulse motion-reduce:animate-none` (`rounded-3xl bg-mist`). Rỗng (chưa có bài published): thẻ `rounded-3xl bg-mist p-6 sm:p-8` + icon + chữ "Chưa có bài gợi ý" + link `/library`. Lỗi DB: `StateNotice tone="error"` + nút "Tải lại" (`/today`). Không có từ đến hạn: hiện `0 từ` + "Bạn đã ôn hết từ hôm nay" + link "Mở sổ từ" (`/vocab`). Không có câu điểm thấp trong 7 ngày: **ẩn hoàn toàn** khối 5 câu. Đạt mục tiêu ngày (`todayMinutes >= dailyGoalMinutes`): hiện icon `CircleCheck` + `text-good` + "Đã đạt mục tiêu hôm nay!". |
| Responsive | 375 px: xếp 1 cột, nút CTA rộng `w-full`; 768 px (`md`): 2 cột cho thẻ tóm tắt và 2 bài thay thế, nút CTA `sm:w-auto`; 1280 px (`xl`): giữ bố cục thoáng trong `shell` |
| Chuyển động | Không dùng animation lặp; hover nút kế thừa `ButtonLink` (`-translate-y-0.5 transition`); thanh tiến độ `transition-all duration-300 motion-reduce:transition-none` |
| A11y | `role="progressbar"` với `aria-valuenow`, `aria-valuemin={0}`, `aria-valuemax={dailyGoalMinutes}`, `aria-label="Tiến độ phút học hôm nay"`; đoạn câu tiếng Anh có `lang="en"`; vùng chạm ≥ 44 px (`min-h-11`), nút chính ≥ 52 px (`min-h-13`); trạng thái luôn có icon + nhãn chữ |
| Chữ trên giao diện | Khai báo tập trung trong `src/content/today.ts`: tiêu đề `"Hôm nay"`, phụ đề `"Mở app là biết ngay việc cần làm hôm nay."`, `"Mục tiêu hôm nay"`, `"Từ cần ôn"`, `"Ôn ngay"`, `"Mở sổ từ"`, `"Bạn đã ôn hết từ hôm nay"`, `"Đang học dở"`, `"Gợi ý cho bạn"`, `"Ôn lại bài cũ"`, `"Học tiếp"`, `"Bắt đầu"`, `"Xem giới thiệu bài"`, `"Hoặc chọn bài khác cùng trình độ"`, `"5 câu điểm thấp nhất tuần này"`, `"Điểm chấm phát âm gần nhất trong 7 ngày qua."`, `"Luyện lại"`, `"Mở thư viện"` |

### Ô KPI Admin Dashboard — route `/admin/dashboard`

Trong section `Người học` (`ListenPassCount` trong `src/app/admin/dashboard/page.tsx`), đổi lưới dưới từ `sm:grid-cols-2` sang `sm:grid-cols-3` để chứa 3 thẻ ngang:
1. `Lượt nghe xong (7 ngày)` (đã có)
2. `Nghe khi di chuyển (7 ngày)` (đã có)
3. `Phiên bắt đầu từ Hôm nay (7 ngày)` (mới):
   - Nhãn: `"Phiên bắt đầu từ Hôm nay (7 ngày)"`
   - Giá trị: `${sharePercent}%` (nếu `totalSessions > 0`), hoặc `"Chưa đủ dữ liệu"` (`font-display text-2xl font-bold text-ink`) khi `totalSessions === 0`
   - Trạng thái mục tiêu (khi `totalSessions > 0`): `sharePercent >= 70` → `CircleCheck` + `text-good` `"Đạt mục tiêu ≥ 70%"`; `< 70` → `TriangleAlert` + `text-warn` `"Dưới mục tiêu 70%"`
   - Dòng phụ: `${todaySessions} / ${totalSessions} phiên` (`tabular-nums`)

## 7. Các bước thực hiện

### Bước 1 — Migration `lesson_session_start`, RPC `admin_today_session_stats` và test pgTAP

- [x] Xong
- **File:** `db/migrations/20261227100000_today_session_start.sql` (tạo), `db/tests/26_today_session_start.test.sql` (tạo), `src/lib/db/types.ts` (sinh lại bằng `npm run db:types` nếu có Docker; nếu không thì bổ sung bảng `lesson_session_start` đúng thứ tự chữ cái và ghi chú cho điều phối viên chạy `npm run db:check`).
- **Làm gì:**
  - Tạo migration đúng SQL ở Mục 4.
  - Tạo `db/tests/26_today_session_start.test.sql` kiểm tra: (1) CHECK constraint chặn `source = 'invalid'` (`23514`); (2) User A ghi & đọc dòng của mình dưới `noidi_app`; (3) User B không đọc được dòng của A và không ghi thay A (`42501`); (4) User thường gọi `admin_today_session_stats(7)` bị chặn `42501`; (5) Admin gọi `admin_today_session_stats(7)` đếm đúng `today_sessions` và `total_sessions` trong cửa sổ 7 ngày (bỏ qua dòng > 7 ngày trước).
- **Kiểm tra xong bước:** Nếu Docker chạy được: `npm run db:reset && npm run db:types && npm run db:test` → 100% pgTAP pass.
- **AC:** Admin KPI 7 ngày + Trọng tâm review (phân quyền RLS & RPC).

### Bước 2 — Logic thuần `src/features/today/` và copy `src/content/today.ts`

- [x] Xong
- **File:** `src/content/today.ts` (tạo), `src/features/today/recommend.ts` (tạo), `src/features/today/recommend.test.ts` (tạo), `src/features/today/lowest-sentences.ts` (tạo), `src/features/today/lowest-sentences.test.ts` (tạo), `src/features/today/stats.ts` (tạo), `src/features/today/stats.test.ts` (tạo).
- **Tạo ra:**
  - `src/features/today/recommend.ts`:
    - `export type TodayLessonItem = { id: string; slug: string; title: string; situation: string | null; topic: string; cefr: CefrLevel; accent: string; durationMs: number; wpm: number; createdAt: string };`
    - `export type TodayProgressRow = { lessonId: string; step: string; listenPasses: number; completedAt: string | null; updatedAt: string };`
    - `export type PrimaryRecommendation = { lesson: TodayLessonItem; action: "continue" | "start" | "review"; reason: "in_progress" | "matched" | "fallback" | "all_completed" };`
    - `export type TodayRecommendation = { primary: PrimaryRecommendation | null; alternatives: TodayLessonItem[]; targetLevel: CefrLevel; lastAccent: string | null };`
    - `export function pickTodayLessons(input: { lessons: readonly TodayLessonItem[]; progress: readonly TodayProgressRow[]; listenLevel: string | null; goal: string | null }): TodayRecommendation`
    - Quy tắc xếp hạng:
      1. `targetLevel = parseCefrLevel(listenLevel) ?? DEFAULT_LEVEL` (`"B1"`). `preferredTopics = goal ? GOAL_TOPIC_GROUPS[parseLearningGoal(goal)] : []`.
      2. `lastAccent`: từ `progress` sắp theo `updatedAt desc`, lấy `accent` của bài đầu tiên tồn tại trong `lessons` (nếu có).
      3. Nếu có bài trong `progress` với `completedAt === null` tồn tại trong `lessons` → chọn bài có `updatedAt` mới nhất làm `primary` (`action: "continue"`, `reason: "in_progress"`).
      4. Ngược lại, xét tập `unlearned` (các bài chưa có dòng `completedAt !== null`). Nếu `unlearned` không rỗng, sắp theo tuple tăng dần:
         - `cefrDistance(lesson.cefr, targetLevel)` (0 là đúng trình độ)
         - `preferredTopics.length > 0 ? (preferredTopics.includes(lesson.topic) ? 0 : 1) : 0`
         - `lastAccent !== null ? (lesson.accent !== lastAccent ? 0 : 1) : 0`
         - `createdAt` mới hơn trước (giảm dần), cuối cùng `slug.localeCompare` tăng dần.
         Chọn phần tử đầu tiên làm `primary` (`action: "start"`, `reason: cefr === targetLevel ? "matched" : "fallback"`).
      5. Nếu mọi bài đều đã hoàn thành (`unlearned` rỗng) và `lessons.length > 0`: chọn bài có `completedAt` cũ nhất làm `primary` (`action: "review"`, `reason: "all_completed"`).
      6. `alternatives` (tối đa 2 bài, loại trừ `primary.lesson.id`): **chỉ lọc** bài cùng `targetLevel` (`lesson.cefr === targetLevel`), không lấp bằng bài khác trình độ (trả 0–1 bài nếu kho ít); ưu tiên `unlearned`, rồi khớp `preferredTopics`, rồi khác `primary.lesson.accent` và khác `lastAccent`, rồi `createdAt` mới nhất; mỗi bài thay thế kèm `action` (`"continue" | "start" | "review"`) theo tiến độ.
  - `src/features/today/lowest-sentences.ts`:
    - `export type SpeechAttemptRow = { lessonId: string; lessonSlug: string; lessonTitle: string; segmentId: string; text: string; vi: string | null; overall: number; createdAt: string };`
    - `export type LowestSentenceItem = { lessonSlug: string; lessonTitle: string; segmentId: string; text: string; vi: string | null; score: number; createdAt: string };`
    - `export function pickLowestSentencesThisWeek(rows: readonly SpeechAttemptRow[], limit = 5): LowestSentenceItem[]`
    - Mỗi `(lessonId, segmentId)` chỉ giữ bản ghi có `createdAt` mới nhất; làm tròn `score = Math.round(overall)`; sắp theo `score asc`, tie-break `createdAt desc`, `segmentId asc`; cắt tối đa `limit` (5).
  - `src/features/today/stats.ts`:
    - `export const SESSION_SOURCES = ["today", "library", "other"] as const; export type SessionSource = (typeof SESSION_SOURCES)[number];`
    - `export function parseSessionSource(raw: unknown): SessionSource` (chỉ `"today"` và `"library"` giữ nguyên, mọi giá trị khác về `"other"`).
    - `export function parseLessonSessionBody(text: string): { slug: string; source: SessionSource } | null` (chỉ chấp nhận đúng 2 khóa `slug`, `source` với `source` thuộc `SESSION_SOURCES` và `slug` hợp lệ `^[a-z0-9]+(-[a-z0-9]+)*$` ≤ 80 ký tự).
    - `export function computeTodaySessionSharePercent(todaySessions: number, totalSessions: number): number | null` (trả `null` khi `totalSessions <= 0`, ngược lại `Math.round((todaySessions / totalSessions) * 100)` kẹp `[0, 100]`).
    - `export function computeGoalProgressPercent(todayMinutes: number, dailyGoalMinutes: number): number` (kẹp `[0, 100]`, fallback goal = 15 nếu ≤ 0).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → tất cả unit test mới xanh.
- **AC:** AC1, AC2, AC3, AC4.

### Bước 3 — Server DAL `src/features/today/data.ts` và route `POST /api/lesson-session`

- [x] Xong
- **File:** `src/features/today/data.ts` (tạo), `src/features/today/data.test.ts` (tạo), `src/app/api/lesson-session/route.ts` (tạo), `src/app/api/lesson-session/route.test.ts` (tạo).
- **Skill:** `react-best-practices`: `async-parallel`, `server-parallel-fetching`.
- **Dùng:** `pickTodayLessons`, `pickLowestSentencesThisWeek`, `parseLessonSessionBody`, `withUser`, `segmentsFromPayload`, `getLocalDateString` (từ `src/lib/scoring/quota.ts` hoặc `src/features/progress/metrics.ts`), `DEFAULT_DAILY_GOAL_MINUTES`, `DEFAULT_TIMEZONE`, `resolveAppOrigin`, `getCurrentUser`, `readLimited`.
- **Làm gì:**
  - `getTodayData(user: DbUser, now = new Date()): Promise<{ kind: "ok"; data: TodayPageData } | { kind: "error" }>`:
    - Trong một `withUser(user, async (db) => ...)`, chạy `Promise.all` cho:
      1. `select id, slug, title, situation, topic, cefr, accent, duration_ms, wpm, created_at from public.lesson where status = 'published'` (bắt buộc lọc `status = 'published'` tường minh!).
      2. `select lesson_id, step, listen_passes, completed_at, updated_at from public.lesson_progress where user_id = $1`.
      3. `select listen_level, speak_level, goal, daily_minutes, timezone, onboarding_completed_at from public.profile where user_id = $1`.
      4. `select count(*)::int as count from public.vocab_item where user_id = $1 and due_at <= $2` (`now`).
      5. Truy vấn 5 câu điểm thấp nhất tuần này bằng CTE SQL: lọc `sa.user_id = $1`, `sa.mode = 'repeat'`, `sa.overall is not null`, `sa.created_at >= $2` (`sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000)`), `l.status = 'published'`, gộp `distinct on (sa.lesson_id, sa.segment_id) ... order by sa.lesson_id, sa.segment_id, sa.created_at desc` (không `limit 100` trước khi gộp), rồi `order by overall asc, created_at desc, segment_id asc limit 5` và chỉ `left join public.lesson_content` cho tối đa 5 dòng đó.
    - Sau khi có `profile.timezone` (fallback `DEFAULT_TIMEZONE`), tính `todayDate = getLocalDateString(tz, now)` và truy vấn `select minutes from public.daily_activity where user_id = $1 and date = $2` (cùng trong `withUser`).
    - Giải mã văn bản câu (`text`, `vi`) từ `lc.payload` bằng `segmentsFromPayload(payload)` (cache theo `lesson_id` trong vòng lặp để tránh parse lặp), truyền sang `pickLowestSentencesThisWeek`.
    - `dailyGoalMinutes`: `profile?.daily_minutes && profile.daily_minutes > 0 ? profile.daily_minutes : DEFAULT_DAILY_GOAL_MINUTES`.
  - `POST /api/lesson-session` (`src/app/api/lesson-session/route.ts`):
    - Theo đúng mẫu `src/app/api/progress/route.ts`: kiểm Origin (`403`), `getCurrentUser()` (`401`), `readLimited(request, 512)` (`413`), `parseLessonSessionBody(text)` (`400`, hoặc `404` nếu slug sai dạng), truy vấn `lesson where slug = $1 and status = 'published'` (`404` nếu không có), kiểm tra tồn tại trong 30 phút gần nhất (`select 1 from public.lesson_session_start where user_id = $1 and lesson_id = $2 and started_at >= now() - interval '30 minutes' limit 1`), nếu chưa có thì `insert into public.lesson_session_start (user_id, lesson_id, source) values ($1, $2, $3)`, trả `204` (`Cache-Control: no-store`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → unit test `data.test.ts` và `route.test.ts` xanh.
- **AC:** AC1–AC4 + Trọng tâm review (Origin, 401, 400, 404 bài draft, dedup 30 phút, admin không thấy bài draft).

### Bước 4 — UI trang `/today` (`src/app/(app)/today/page.tsx` + `TodayDashboard`)

- [x] Xong
- **File:** `src/features/today/components/today-dashboard.tsx` (tạo), `src/features/today/components/today-dashboard.test.tsx` (tạo), `src/app/(app)/today/page.tsx` (tạo).
- **Skill:** `react-best-practices`: `async-suspense-boundaries`; `composition-patterns`: Server Component mặc định (`today-dashboard.tsx` không cần `"use client"` vì toàn bộ tương tác là `<Link>` / `<ButtonLink>`!).
- **Làm gì:**
  - `TodayDashboard` nhận `data: TodayPageData`, render đúng wireframe & token Mục 6:
    - Lời mời onboarding (nếu `!data.onboardingCompleted`) giống mẫu `/library` (`placementCopy.libraryInvite`).
    - 2 thẻ tóm tắt (`Mục tiêu hôm nay` với thanh progress `role="progressbar"` + trạng thái đạt/chưa đạt; `Từ cần ôn` với `dueVocabCount` + nút `Ôn ngay` / `Mở sổ từ` trỏ `/vocab`).
    - Thẻ bài chính (nếu `data.recommendation.primary`): badge trạng thái (`Đang học dở` / `Gợi ý cho bạn` / `Ôn lại bài cũ`), topic pill, tiêu đề, tình huống, chip CEFR / giọng / thời lượng / WPM, nút chính `ButtonLink` trỏ `/lesson/${slug}/learn?from=today` (chữ `Học tiếp` khi `action === "continue"`, `Bắt đầu` khi `start`, `Ôn lại` khi `review`), kèm link phụ `Xem giới thiệu bài` (`/lesson/${slug}?from=today`).
    - Nếu `primary === null`: trạng thái rỗng + link `/library`.
    - Khối `Hoặc chọn bài khác cùng trình độ` (khi `alternatives.length > 0`): 2 cột trên `md:`, mỗi thẻ có tiêu đề, tình huống, CEFR/giọng/thời lượng, link `/lesson/${slug}/learn?from=today`.
    - Khối `5 câu điểm thấp nhất tuần này` (chỉ render khi `data.lowestSentences.length > 0`): danh sách tối đa 5 câu, câu tiếng Anh có `lang="en"`, tên bài, badge điểm kèm icon (`CircleCheck` ≥ 80 `text-good`, `TriangleAlert` 60–79 `text-warn`, `CircleAlert` < 60 `text-bad`), nút `Luyện lại` trỏ `/lesson/${item.lessonSlug}/learn?step=shadowing&from=today`.
  - `src/app/(app)/today/page.tsx`: `export const metadata = { title: "Hôm nay – NóiĐi" }`, bọc `<Suspense fallback={<TodaySkeleton />}>` gọi `requireUser("/today")` và `getTodayData(user)`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `today-dashboard.test.tsx` xanh.
- **AC:** AC1–AC4.

### Bước 5 — Chuyển trang đích đăng nhập sang `/today`, cập nhật điều hướng & kết nối `LessonFlow`

- [x] Xong
- **File:** `src/lib/auth/next-path.ts` (sửa), `src/proxy.ts` (sửa), `src/content/progress.ts` (sửa), `src/components/app/app-nav.tsx` (sửa), `src/app/(app)/layout.tsx` (sửa), `src/app/(app)/settings/actions.ts` (sửa), `src/app/(app)/settings/actions.test.ts` (sửa), `src/app/(app)/lesson/[slug]/page.tsx` (sửa), `src/features/listening/passes.ts` (sửa), `src/features/listening/components/lesson-flow.tsx` (sửa), `src/app/(app)/lesson/[slug]/learn/page.tsx` (sửa).
- **Làm gì:**
  - `src/lib/auth/next-path.ts`: đổi `export const DEFAULT_NEXT_PATH = "/today";`.
  - `src/proxy.ts`: thêm `"/today/:path*"` vào `config.matcher`.
  - `src/content/progress.ts`: thêm `today: "Hôm nay"` vào `appNavCopy`.
  - `src/components/app/app-nav.tsx`: thêm `{ href: "/today", label: appNavCopy.today, shortLabel: appNavCopy.today }` làm phần tử đầu tiên của `NAV_ITEMS`.
  - `src/app/(app)/layout.tsx`: đổi `<Logo href="/today" label={authCopy.app.logoLabel} />`.
  - `src/app/(app)/settings/actions.ts`: thêm `revalidatePath("/today");` ở cả `updateHabitSettingsAction` (sau `revalidatePath("/progress")`) và `updateLearningProfileAction` (sau `revalidatePath("/library")`). Cập nhật `src/app/(app)/settings/actions.test.ts` khớp lời gọi mới.
  - `src/app/(app)/lesson/[slug]/page.tsx`: đọc `searchParams.from` qua `parseSessionSource` (mặc định `"library"` nếu không có `from` hợp lệ) và đổi nút Bắt đầu thành `href={`/lesson/${slug}/learn?from=${source}`}`.
  - `src/app/manifest.ts` và `public/sw.js`: đổi `start_url` của PWA và URL dự phòng khi bấm thông báo từ `"/library"` sang `"/today"`.
  - `src/features/listening/passes.ts`: mở rộng `initialView(p, { hasProgress, wantsVocab, wantsShadowing })`: nếu `wantsShadowing` là `true` → trả `"shadowing"`.
  - `src/app/(app)/lesson/[slug]/learn/page.tsx`: đọc `const fromRaw = Array.isArray(query.from) ? query.from[0] : query.from; const sessionSource = parseSessionSource(fromRaw);` và `wantsShadowing={query.step === "shadowing"}`, truyền vào `LessonFlow`.
  - `src/features/listening/components/lesson-flow.tsx`: thêm prop tùy chọn `wantsShadowing?: boolean` và `sessionSource?: SessionSource`; dùng `useRef` để gọi `fetch("/api/lesson-session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: lesson.slug, source: sessionSource ?? "other" }) }).catch(() => {})` đúng 1 lần khi `mode === "learner"` mount.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` và `node scripts/agents/verify.mjs test` → xanh.
- **AC:** AC5 + theo dõi nguồn phiên học.

### Bước 6 — Ô KPI Admin Dashboard và cập nhật E2E auth

- [x] Xong
- **File:** `src/content/admin.ts` (sửa), `src/features/admin/data.ts` (sửa), `src/app/admin/dashboard/page.tsx` (sửa), `tests/e2e/e00-us02-auth.spec.ts` (sửa).
- **Làm gì:**
  - `src/content/admin.ts`: thêm `todaySessionStats`:
    ```ts
    todaySessionStats: {
      label: "Phiên bắt đầu từ Hôm nay (7 ngày)",
      insufficient: "Chưa đủ dữ liệu",
      met: "Đạt mục tiêu ≥ 70%",
      below: "Dưới mục tiêu 70%",
      ratioHint: (today: number, total: number) => `${today} / ${total} phiên`,
    },
    ```
  - `src/features/admin/data.ts`: thêm `export type AdminTodaySessionStats = { todaySessions: number; totalSessions: number };` và `export async function getAdminTodaySessionStats()` gọi `requireAdmin("/admin/dashboard")` + `select today_sessions, total_sessions from public.admin_today_session_stats(7)`.
  - `src/app/admin/dashboard/page.tsx`: gọi thêm `getAdminTodaySessionStats()` trong `Promise.all` của `ListenPassCount`, hiển thị thẻ thứ 3 trong lưới `sm:grid-cols-3` đúng UI spec Mục 6.
  - `tests/e2e/e00-us02-auth.spec.ts`: cập nhật dòng 60 từ `toHaveURL("http://localhost:8050/library")` thành `toHaveURL("http://localhost:8050/today")`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → xanh.
- **AC:** Admin KPI 7 ngày + AC5.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1: Thứ tự ưu tiên gợi ý | unit | `src/features/today/recommend.test.ts` | Đang học dở ưu tiên cao nhất (chọn mới nhất); bài mới đúng CEFR + mục tiêu + khác giọng; fallback cùng giọng; fallback khác mục tiêu; fallback CEFR gần nhất; đã học hết mọi bài |
| AC2: 5 câu điểm thấp nhất tuần này | unit | `src/features/today/lowest-sentences.test.ts` | Chọn tối đa 5 câu điểm thấp nhất; trùng `(lessonId, segmentId)` giữ điểm mới nhất; ẩn khi rỗng |
| AC3: 2 bài thay thế cùng trình độ | unit | `src/features/today/recommend.test.ts` | Loại trừ bài chính, ưu tiên 2 bài cùng CEFR chưa học; kho ít bài trả 0 hoặc 1 bài không lỗi |
| AC4: Số từ đến hạn & tiến độ phút hôm nay | unit | `src/features/today/stats.test.ts`, `data.test.ts`, `today-dashboard.test.tsx` | Tính % mục tiêu kẹp `[0, 100]`, fallback timezone/daily_minutes, render số từ đến hạn và thanh progress |
| AC5: Đăng nhập xong vào `/today` | unit + e2e | `src/lib/auth/next-path.test.ts`, `tests/e2e/e00-us02-auth.spec.ts` | `DEFAULT_NEXT_PATH === "/today"`, đăng nhập xong tới `/today` |
| Review: Client gửi `source` lạ / bài draft / spam reload / sai Origin | unit | `src/app/api/lesson-session/route.test.ts` | 403 sai Origin, 401 chưa đăng nhập, 400 source lạ/field thừa, 404 bài draft/không tồn tại, dedup 30 phút chỉ insert 1 lần |
| Review: RLS & RPC `admin_today_session_stats` | pgTAP | `db/tests/26_today_session_start.test.sql` | User thường bị 42501, user A/B cách ly RLS, admin nhận đúng tổng 7 ngày |
| Review: Admin mở `/today` không thấy bài `draft` | unit | `src/features/today/data.test.ts` | Truy vấn SQL luôn có `status = 'published'` |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên): `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db` và kiểm tra UI Playwright 375 / 768 / 1280 px.

## 10. Không được làm

- Không sửa migration cũ đã merge.
- Không thêm thư viện npm mới.
- Không đọc hoặc sửa `.env*`.
- Không dùng màu hex hay px rời trong component; dùng token trong `src/app/globals.css`.
- Không commit/push (điều phối viên làm ở Pha 4).

## 11. Câu hỏi còn mở

(Không có)
