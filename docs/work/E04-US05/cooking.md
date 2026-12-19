---
id: E04-US05
status: implemented
implementer: story-implementer
updated: 2026-12-19
pr: https://github.com/votuandi/noidi/pull/34
---

# Cooking · E04-US05 · Kết quả bài nghe

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Bảng `public.listening_test_result` (RLS chỉ chủ nhân `select`/`insert`, không `update`/`delete`) + 2 RPC `SECURITY DEFINER` cho admin (`admin_lesson_listening_stats`, `admin_lessons_listening_overview`) + pgTAP test.
- Logic thuần `src/features/tests/results.ts` (+ unit test): điểm trọng số (25/25/30/20, bỏ phần chưa làm), 5 nhóm lỗi so với trung bình tối đa 5 bài khác gần nhất, tối đa 5 câu nghe sót, tóm tắt lần đầu / lần cao nhất / lần gần nhất.
- API `POST /api/listening-result` (+ unit test): tính điểm và lưu trên server, idempotent khi không có lượt nộp mới.
- Nạp kết quả đã lưu + câu ưu tiên shadowing trong `getLearnLesson()` (`src/features/player/data.ts`).
- UI Người học: `ListeningResultView` + tab **Kết quả** trong `TestStep` + nút **Sang shadowing** / **Làm lại bài test** + mục **Câu ưu tiên từ bài test** trong `ShadowingStep` + hỗ trợ chế độ `preview` không lưu DB.
- UI Admin: ô **Kết quả bài nghe (số liệu gộp)** trên `/admin/lessons/system/[slug]` và cột **Điểm nghe TB** trên `/admin/lessons?group=system`.

**Không làm:**
- Tính năng phát danh sách **Nghe khi di chuyển** (`E03-US06`) — chỉ hiện nút trạng thái disabled `Sắp có`.
- Ghi âm/chấm phát âm shadowing (`E05-US02`, `E06-US01`).
- Trang `/progress` (`E07-US01`).

## 2. Chuẩn bị (điều phối viên làm trước)

Không cần gói npm mới, không thêm biến môi trường mới.

### Đã chuẩn bị và sự thật đã kiểm

- `useClipPlayer(audioRef)` có sẵn tại `src/features/vocab/use-clip-player.ts`: nhận `RefObject<HTMLAudioElement | null>`, trả `{ playing, error, play(key, { startMs, endMs }), stop }`.
- `Button` tại `src/components/ui/button.tsx` hỗ trợ `tone`: `"orange" | "yellow" | "blue" | "outline" | "outlineInk" | "ink" | "mist"`, `min-h-13`, `rounded-full`.
- `track("step_completed", { lesson_slug, lesson_version, step: "test", active_ms })` đã có trong `src/lib/analytics/catalog.ts:35`.
- Migration và `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db` cần Docker Postgres: người implement viết file migration + pgTAP và ghi `"chưa xác minh DB (cần Docker)"` trong báo cáo; điều phối viên sẽ chạy lệnh DB ở mục 9.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261219073000_listening_test_result.sql` | tạo | Bảng `listening_test_result`, RLS chủ nhân, 2 RPC admin | 1 |
| `db/tests/15_listening_test_result.test.sql` | tạo | Test pgTAP RLS, không update/delete, RPC admin chỉ trả số gộp | 1 |
| `src/features/tests/results.ts` | tạo | Logic thuần: trọng số, 5 nhóm lỗi, so sánh 5 bài, top 5 câu sót | 2 |
| `src/features/tests/results.test.ts` | tạo | Unit test đầy đủ cho `results.ts` | 2 |
| `src/app/api/listening-result/route.ts` | tạo | `POST /api/listening-result` tính & lưu server-only, idempotent | 3 |
| `src/app/api/listening-result/route.test.ts` | tạo | Unit test route: auth, Origin, trọng số, idempotency, bảo mật | 3 |
| `src/features/player/data.ts` | sửa | Nạp `listeningResult` (latest/first/best/comparison/missed/pendingParts) | 4 |
| `src/content/tests.ts` | sửa | Chuỗi tiếng Việt cho màn hình kết quả & câu ưu tiên shadowing | 5 |
| `src/features/tests/components/listening-result-view.tsx` | tạo | Màn hình Kết quả bài nghe (điểm, lần đầu/cao nhất, nhóm lỗi, 5 câu sót) | 5 |
| `src/features/tests/components/test-step.tsx` | sửa | Thêm tab Kết quả, đánh dấu phần đã làm, nút Xem kết quả & Làm lại | 5 |
| `src/features/shadowing/components/shadowing-step.tsx` | sửa | Nhận `prioritySegments` & `audioUrl`, hiện mục Câu ưu tiên từ bài test | 5 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Nối state kết quả, gọi `/api/listening-result`, hỗ trợ preview, sang shadowing | 5 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Truyền `initialListeningResult` vào `LessonFlow` | 5 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | sửa | Truyền props tương thích cho `LessonFlow` (mode `preview`) | 5 |
| `src/content/admin.ts` | sửa | Chuỗi tiếng Việt cho thống kê gộp bài nghe của Admin | 6 |
| `src/features/admin/data.ts` | sửa | Gọi 2 RPC admin trong `getSystemLesson` & `listSystemLessons` | 6 |
| `src/app/admin/lessons/system/[slug]/page.tsx` | sửa | Section "Kết quả bài nghe (số liệu gộp)" + 3 câu hay bị nghe sót nhất | 6 |
| `src/features/admin/components/system-lesson-list.tsx` | sửa | Thêm cột "Điểm nghe TB" trong bảng bài hệ thống | 6 |

## 4. Dữ liệu

```sql
-- db/migrations/20261219073000_listening_test_result.sql
create table public.listening_test_result (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lesson (id),
  content_version integer not null check (content_version >= 1),
  attempt_no integer not null check (attempt_no >= 1),
  mcq_score numeric(5, 2) check (mcq_score between 0 and 100),
  gap_score numeric(5, 2) check (gap_score between 0 and 100),
  dictation_score numeric(5, 2) check (dictation_score between 0 and 100),
  summary_score numeric(5, 2) check (summary_score between 0 and 100),
  overall_score numeric(5, 2) not null check (overall_score between 0 and 100),
  error_stats jsonb not null default '{}'::jsonb,
  missed_segment_ids text[] not null default '{}'::text[],
  missed_details jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint listening_test_result_user_lesson_attempt_uq unique (user_id, lesson_id, attempt_no),
  constraint listening_test_result_has_part check (
    mcq_score is not null or gap_score is not null or dictation_score is not null or summary_score is not null
  ),
  constraint listening_test_result_missed_max check (cardinality(missed_segment_ids) <= 5)
);

create index listening_test_result_user_lesson_idx
  on public.listening_test_result (user_id, lesson_id, created_at desc);
create index listening_test_result_lesson_idx
  on public.listening_test_result (lesson_id, created_at desc);
create index listening_test_result_user_recent_idx
  on public.listening_test_result (user_id, created_at desc);

alter table public.listening_test_result enable row level security;

create policy "listening_test_result: chủ nhân đọc" on public.listening_test_result
  for select to noidi_app using ((select auth.uid()) = user_id);
create policy "listening_test_result: chủ nhân thêm cho bài published" on public.listening_test_result
  for insert to noidi_app
  with check ((select auth.uid()) = user_id and public.lesson_is_published(lesson_id));

grant select, insert on public.listening_test_result to noidi_app;

-- Admin RPC 1: chi tiết gộp 1 bài (không user_id, không email, mỗi người tính bản ghi mới nhất)
create function public.admin_lesson_listening_stats(p_lesson_id uuid)
returns table (
  learner_count integer,
  avg_score numeric(5, 2),
  top_missed jsonb
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  with latest_per_user as (
    select distinct on (r.user_id) r.overall_score, r.missed_segment_ids
    from public.listening_test_result r
    where r.lesson_id = p_lesson_id
    order by r.user_id, r.attempt_no desc, r.created_at desc
  ),
  missed_counts as (
    select seg_id, count(*)::int as miss_count
    from latest_per_user, unnest(missed_segment_ids) as seg_id
    group by seg_id
    order by miss_count desc, seg_id asc
    limit 3
  )
  select
    (select count(*)::int from latest_per_user) as learner_count,
    (select round(avg(overall_score), 2)::numeric(5, 2) from latest_per_user) as avg_score,
    coalesce(
      (select jsonb_agg(jsonb_build_object('segmentId', seg_id, 'missCount', miss_count) order by miss_count desc, seg_id asc) from missed_counts),
      '[]'::jsonb
    ) as top_missed;
end;
$$;

revoke all on function public.admin_lesson_listening_stats(uuid) from public;
grant execute on function public.admin_lesson_listening_stats(uuid) to noidi_app;

-- Admin RPC 2: tổng quan gộp danh sách bài
create function public.admin_lessons_listening_overview()
returns table (
  lesson_id uuid,
  learner_count integer,
  avg_score numeric(5, 2)
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  with latest_per_user as (
    select distinct on (r.lesson_id, r.user_id) r.lesson_id, r.overall_score
    from public.listening_test_result r
    order by r.lesson_id, r.user_id, r.attempt_no desc, r.created_at desc
  )
  select
    l.lesson_id,
    count(*)::int as learner_count,
    round(avg(l.overall_score), 2)::numeric(5, 2) as avg_score
  from latest_per_user l
  group by l.lesson_id;
end;
$$;

revoke all on function public.admin_lessons_listening_overview() from public;
grant execute on function public.admin_lessons_listening_overview() to noidi_app;
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/listening-result` | `POST` | Người học đã đăng nhập | `{ slug: string, version: number }` (đúng 2 khóa, không nhận điểm) | `200`: `ListeningResultPayload` (gồm `latest`, `first`, `best`, `totalAttempts`, `recentComparison`, `missedSentences`, `pendingParts: []`) | `400` payload sai / chưa làm phần nào (`{ code: "no_attempts", message }`), `401` chưa đăng nhập, `403` sai Origin, `404` bài không tồn tại/chưa published, `413` body > 4096 B, `500` |

## 6. UI spec

### 6.1 Màn hình Kết quả bài nghe — trong `TestStep` tại `/lesson/[slug]/learn` (và `/admin/lessons/[slug]/preview`)

Wireframe (375 px):
```
┌─────────────────────────────────┐
│ [Trắc nghiệm✓][Điền từ✓]...[KQ] │
├─────────────────────────────────┤
│ KẾT QUẢ BÀI NGHE                │
│ 82%   Điểm nghe tổng            │
│ Lần đầu: 74% · Cao nhất: 82%    │
│ ┌──────┐ ┌──────┐               │
│ │MCQ 80│ │Điền75│               │
│ └──────┘ └──────┘               │
│ ┌──────┐ ┌──────┐               │
│ │Chép85│ │Tóm90 │               │
│ └──────┘ └──────┘               │
├─────────────────────────────────┤
│ NHÓM LỖI SO VỚI 5 BÀI GẦN NHẤT  │
│ • Âm cuối: 2 lỗi (TB 3.0 · Giảm)│
│ • Từ đọc yếu: 1 (TB 1.0 · Bằng) │
├─────────────────────────────────┤
│ CÂU BẠN NGHE SÓT (tối đa 5)     │
│ ┌─────────────────────────────┐ │
│ │ "We'll finalize it Friday." │ │
│ │ [Điền từ] [Ưu tiên shadowing│ │
│ │ [▶ Nghe lại] [Di chuyển·Sắp]│ │
│ └─────────────────────────────┘ │
├─────────────────────────────────┤
│ [ Sang shadowing (ưu tiên) ]    │
│ [ Làm lại bài test ]            │
└─────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Nằm trong container `max-w-3xl` của `learn/page.tsx`; khối cách nhau `gap-6` (24 px), padding thẻ `p-5 sm:p-8` (20–32 px) |
| Màu | Thẻ tổng quan `bg-mist` chữ `text-ink` / `text-ink-soft`; điểm tổng `text-azure`; huy hiệu đúng/giảm lỗi `bg-good/15 text-ink` + icon `text-good`; cảnh báo/tăng lỗi `bg-bad/15 text-ink` + icon `text-bad`; trung tính `bg-white border border-ink/10` |
| Kiểu chữ | Tiêu đề section `font-display text-2xl font-bold text-ink`; điểm tổng `font-display text-4xl sm:text-5xl font-extrabold tabular-nums text-azure`; nội dung câu tiếng Anh `text-base sm:text-lg leading-relaxed text-ink` có `lang="en"`; chú thích `text-sm text-ink-soft` |
| Bo góc, bóng | Thẻ lớn `rounded-3xl`, thẻ con `rounded-2xl border border-ink/10 bg-white p-4`, nút/nhãn `rounded-full` |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), `useClipPlayer` (`src/features/vocab/use-clip-player.ts`) |
| Trạng thái | (1) Rỗng (chưa làm phần nào): thẻ hướng dẫn + nút về Trắc nghiệm; (2) Có phần mới chưa tổng kết: thanh CTA `Xem kết quả bài nghe` (loading: `Đang tổng hợp kết quả…`, disabled); (3) Đã có kết quả: đủ 4 khối + hành động; (4) Lỗi mạng: `StateNotice tone="error"` + nút `Thử lại`; (5) Preview: banner `Chế độ làm thử — không lưu kết quả.` |
| Responsive | 375 px: lưới 4 phần `grid-cols-2 gap-3`, nút hành động xếp dọc full-width; 768 px (`sm`/`md`): lưới 4 phần `sm:grid-cols-4`, nút hành động ngang `sm:flex-row` |
| Chuyển động | `motion/react` `initial={{ opacity: 0, y: reduced ? 0 : 8 }} animate={{ opacity: 1, y: 0 }}` spring `bounce: 0, duration: 0.4`; nút `active:scale-[0.98] motion-reduce:transform-none` |
| A11y | Heading `h2` (`tabIndex={-1}`) nhận focus khi tổng kết xong; nút nghe lại tối thiểu `min-h-11`, `aria-pressed={isPlaying}`; xu hướng lỗi luôn có icon (`TrendingDown`/`TrendingUp`/`Minus`) + chữ; câu tiếng Anh có `lang="en"` |
| Chữ trên giao diện | Xem đầy đủ trong Bước 5 (`testsCopy.result.*`) |

### 6.2 Mục "Câu ưu tiên từ bài test" trong `ShadowingStep`

- Hiện ở đầu `ShadowingStep` (trên `MicCheckPanel`) **khi** `prioritySegments.length > 0`.
- Khối `rounded-2xl border border-azure/20 bg-white p-4 sm:p-5` gồm tiêu đề `Câu ưu tiên từ bài test` + mô tả `Các câu bạn nghe sót được đưa lên đầu để luyện shadowing trước.` + danh sách tối đa 5 câu (`lang="en"`, nhãn `Ưu tiên shadowing`, nút `Nghe lại` dùng `useClipPlayer` khi có `audioUrl`).

### 6.3 Admin thống kê gộp — `/admin/lessons/system/[slug]` và `/admin/lessons?group=system`

- Trên `/admin/lessons/system/[slug]`: thêm `LessonSection` tiêu đề `Kết quả bài nghe (số liệu gộp)` sau mục Thông tin bài:
  - 3 ô chỉ số (`grid gap-3 sm:grid-cols-3`): **Số người đã làm**, **Điểm nghe trung bình của bài** (ví dụ `78.5%` hoặc `Chưa có dữ liệu`), **Câu hay bị nghe sót nhất** (số lượng câu ghi nhận).
  - Danh sách tối đa 3 câu hay bị nghe sót nhất (`ol` với `lang="en"`, tên người nói nếu có, và nhãn `N người nghe sót`). Không có `user_id`, email hay danh sách từng người.
  - Dòng chú thích nhỏ: `Chỉ hiển thị số liệu gộp ẩn danh; không theo dõi kết quả cá nhân tại trang này.`
- Trên `/admin/lessons?group=system`: thêm cột `Điểm nghe TB` vào `SystemLessonList` (hiện `78% (12 người)` hoặc `—` khi chưa có ai làm).

## 7. Các bước thực hiện

### Bước 1 — Migration DB & pgTAP test

- [x] Xong
- **File:** `db/migrations/20261219073000_listening_test_result.sql` (tạo), `db/tests/15_listening_test_result.test.sql` (tạo)
- **Tạo ra:** bảng `public.listening_test_result`, RPC `admin_lesson_listening_stats(uuid)`, `admin_lessons_listening_overview()`
- **Làm gì:**
  - Viết migration đúng SQL ở Mục 4 (nhớ `comment on table` và kiểm `public.is_admin()` trong 2 RPC).
  - Viết `db/tests/15_listening_test_result.test.sql` kiểm tối thiểu 12 assertions:
    1. User A insert kết quả cho bài published thành công; insert cho bài draft bị RLS chặn (`42501`).
    2. User A không `update` / `delete` được dòng của chính mình (không có grant/policy).
    3. User B không `select` / `insert` được dòng của User A.
    4. Admin (role `noidi_app` + `admin_user`) không `select` trực tiếp được dòng của User A trên `listening_test_result` (count = 0).
    5. User thường gọi `admin_lesson_listening_stats` và `admin_lessons_listening_overview` bị lỗi `42501`.
    6. User A làm lại 2 lần (điểm 60 rồi 80, missed `['s1','s2']` rồi `['s2']`), User B làm 1 lần (điểm 100, missed `['s2','s3']`): Admin gọi `admin_lesson_listening_stats` nhận `learner_count = 2`, `avg_score = 90.00` (tính theo bản ghi mới nhất của mỗi người: (80+100)/2), `top_missed` đứng đầu là `s2` với `missCount = 2`, không có trường `user_id`/`email`.
    7. Ràng buộc `missed_segment_ids` > 5 phần tử bị chặn bởi check constraint.
- **Kiểm tra xong bước:** ghi nhận `"chưa xác minh DB (cần Docker)"` trong báo cáo để điều phối viên chạy `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db`.
- **AC:** AC4, AC5 + Trọng tâm review 2, 4.

### Bước 2 — Logic thuần `src/features/tests/results.ts` + unit test

- [x] Xong
- **File:** `src/features/tests/results.ts` (tạo), `src/features/tests/results.test.ts` (tạo)
- **Dùng:** `StoredMcqAnswers` (`./mcq`), `StoredGapAnswers` (`./gaps`), `StoredDictationAnswers` (`./dictation`), `isValidLessonSlug` (`./mcq`)
- **Tạo ra:**
  - `LISTENING_WEIGHTS = { mcq: 0.25, gap: 0.25, dictation: 0.3, summary: 0.2 } as const`
  - `LISTENING_ERROR_GROUPS = ["final-sound", "weak-form", "linking", "number-name", "word-miss"] as const`
  - `type ListeningErrorGroup`, `type ListeningPartKey = "mcq" | "gap" | "dictation" | "summary"`
  - `type ListeningPartScores = Record<ListeningPartKey, number | null>`
  - `type ListeningErrorStats = Record<ListeningErrorGroup, number>`
  - `type MissedSentenceDetail = { segmentId: string; sources: ("mcq" | "gap" | "dictation")[]; errorCount: number; groups: ListeningErrorGroup[] }`
  - `type MissedSentenceView = MissedSentenceDetail & { speaker: string; text: string; vi: string | null; startMs: number; endMs: number }`
  - `type ErrorGroupComparison = { group: ListeningErrorGroup; current: number; recentAvg: number | null; delta: number | null; trend: "better" | "worse" | "same" | "none" }`
  - `type ListeningResultSnapshot = { id: string; attemptNo: number; createdAt: string; scores: ListeningPartScores; overallScore: number; errorStats: ListeningErrorStats; missedSegmentIds: string[]; missedDetails: MissedSentenceDetail[] }`
  - `type ListeningResultPayload = { latest: ListeningResultSnapshot | null; first: ListeningResultSnapshot | null; best: ListeningResultSnapshot | null; totalAttempts: number; recentLessonCount: number; recentComparison: ErrorGroupComparison[]; missedSentences: MissedSentenceView[]; pendingParts: ListeningPartKey[] }`
  - `parseListeningResultBody(text: string): { slug: string; version: number } | null` (chỉ chấp nhận đúng 2 khóa `slug`, `version`; từ chối khóa thừa như `score`)
  - `computeWeightedListeningScore(scores: ListeningPartScores): number | null` (trả số làm tròn 2 chữ số thập phân, bỏ qua phần `null`, trả `null` nếu cả 4 phần đều `null`)
  - `aggregateListeningErrors(input: { gap?: StoredGapAnswers | null; dictation?: StoredDictationAnswers | null }): ListeningErrorStats`
  - `compareWithRecentLessons(current: ListeningErrorStats, recentLessons: ListeningErrorStats[]): { recentLessonCount: number; items: ErrorGroupComparison[] }` (cắt tối đa 5 bài; `recentAvg` làm tròn 1 chữ số thập phân; `trend`: `delta <= -0.3` → `"better"`, `delta >= 0.3` → `"worse"`, còn lại `"same"`, nếu `recentLessonCount === 0` → `"none"`)
  - `extractMissedSentences(input: { mcq?: StoredMcqAnswers | null; gap?: StoredGapAnswers | null; dictation?: StoredDictationAnswers | null; validSegmentIds: readonly string[]; limit?: number }): MissedSentenceDetail[]` (mặc định `limit = 5`; trọng số xếp hạng: mỗi lỗi dictation `+2`, mỗi gap `wrong` `+2`, mỗi mcq `!correct` `+1.5`, tie-break theo thứ tự xuất hiện trong `validSegmentIds`)
  - `hydrateMissedSentences(details: readonly MissedSentenceDetail[], segments: readonly { id: string; speakerLabel: string; text: string; vi?: string | null; startMs: number; endMs: number }[]): MissedSentenceView[]`
  - `summarizeAttemptHistory(rows: readonly ListeningResultSnapshot[]): { latest: ListeningResultSnapshot | null; first: ListeningResultSnapshot | null; best: ListeningResultSnapshot | null; totalAttempts: number }` (`first`: `attemptNo` nhỏ nhất, `latest`: `attemptNo` lớn nhất, `best`: `overallScore` cao nhất, tie-break `attemptNo` mới nhất)
- **Làm gì:** viết thuần TypeScript strict (không `any`), không import DB/React. Viết unit test bao phủ đủ mọi ca biên (bỏ 1–3 phần, bỏ hết 4 phần, 0/2/6 bài gần nhất, >5 câu nghe sót chỉ lấy top 5, payload có trường `score` giả bị từ chối).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/tests/results.test.ts` → toàn bộ test xanh.
- **AC:** AC1, AC2, AC3, AC4 + Trọng tâm review 1.

### Bước 3 — API `POST /api/listening-result` + unit test

- [x] Xong
- **File:** `src/app/api/listening-result/route.ts` (tạo), `src/app/api/listening-result/route.test.ts` (tạo)
- **Dùng:** `resolveAppOrigin`, `getCurrentUser`, `withUser`, `readLimited`, `segmentsFromPayload`, các hàm từ `src/features/tests/results.ts`
- **Làm gì:**
  - Theo đúng mẫu `src/app/api/test-attempt/route.ts`: kiểm `Origin` (403), `getCurrentUser()` (401), `readLimited(request, 4096)` (413), `parseListeningResultBody` (400 / 404 nếu slug sai định dạng).
  - Trong `withUser(user, async (db) => ...)`:
    1. Lấy bài `published` theo `slug` (`id, coalesce(published_version, version) as published`) → 404 nếu không thấy; 400 nếu `version > published`.
    2. Lấy `pinnedVersion` từ `lesson_progress` (giống `test-attempt/route.ts`), đọc `lesson_content.payload` của `pinnedVersion` để lấy danh sách `segments`.
    3. Đọc mọi `listening_test_result` của `(user.id, lesson.id)` theo `attempt_no asc`.
    4. Xác định mốc `cutoff = latestRow?.created_at ?? null`.
    5. Lấy lần nộp mới nhất sau `cutoff` (nếu `cutoff` có giá trị: `and created_at > $3`) cho:
       - `test_attempt` từng `type in ('mcq', 'gap', 'dictation')` (`distinct on (type) type, answers, score, created_at order by type, created_at desc`)
       - `summary_attempt` có `score is not null` (`order by created_at desc limit 1`)
    6. Nếu **không có** lượt nộp mới nào sau `cutoff`:
       - Nếu đã có `latestRow` → **idempotent**, không insert, trả `200` với lịch sử + so sánh 5 bài gần nhất + `missedSentences`.
       - Nếu chưa có `latestRow` → trả `400` `{ code: "no_attempts", message: "Bạn cần làm ít nhất một phần trước khi xem kết quả." }`.
    7. Nếu có ít nhất 1 lượt nộp mới → tính `overallScore`, `errorStats`, `missedDetails`, `missedSegmentIds` trên server; insert dòng mới với `attempt_no = (latestRow?.attemptNo ?? 0) + 1` (bắt mã PG `23505` do double-click đồng thời → đọc lại dòng vừa tạo và trả `200` thay vì 500).
    8. Truy vấn `error_stats` mới nhất của tối đa 5 bài khác gần nhất (`distinct on (lesson_id) ... where user_id = $1 and lesson_id <> $2`, sắp `created_at desc limit 5`), gọi `compareWithRecentLessons` + `hydrateMissedSentences`, trả `200` với `Cache-Control: no-store`.
  - Viết `route.test.ts` mock `getCurrentUser`, `withUser`, `resolveAppOrigin` (giống `src/app/api/test-attempt/route.test.ts`) kiểm: 403, 401, 400 trường `score` giả, 404 bài draft/slug sai, 400 chưa làm phần nào, 200 đủ 4 phần & bỏ qua phần chưa làm, 200 idempotent khi gọi 2 lần, 200 giữ lần đầu + lần cao nhất khi làm lại.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/api/listening-result/route.test.ts` → xanh.
- **AC:** AC1, AC2, AC3, AC4 + Trọng tâm review 1, 3.

### Bước 4 — Nạp kết quả bài nghe trong `getLearnLesson()`

- [x] Xong
- **File:** `src/features/player/data.ts` (sửa)
- **Dùng:** các hàm từ `src/features/tests/results.ts`
- **Tạo ra:** thêm trường `listeningResult: ListeningResultPayload` vào `LearnResult` (`kind: "ok"`).
- **Skill:** `react-best-practices`: `async-parallel` (gộp các truy vấn đọc `listening_test_result`, `test_attempt`, `summary_attempt` mới nhất vào `Promise.all`).
- **Làm gì:**
  - Trong `getLearnLesson()`, đọc song song:
    - lịch sử `listening_test_result` của `(userId, lesson.id)`
    - 5 bài khác gần nhất của `userId` (`distinct on (lesson_id) ... where lesson_id <> $2 ... limit 5`)
    - các phần đã nộp sau mốc `latestResult.created_at` để điền `pendingParts: ListeningPartKey[]` (giúp hiển thị dấu tick trên tab và nút "Xem kết quả bài nghe" ngay cả sau khi F5).
  - Trả về `listeningResult` đầy đủ (`latest`, `first`, `best`, `totalAttempts`, `recentLessonCount`, `recentComparison`, `missedSentences`, `pendingParts`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → xanh (sau khi cập nhật call site ở Bước 5).
- **AC:** AC1, AC2, AC3, AC4.

### Bước 5 — UI Người học (`ListeningResultView`, `TestStep`, `ShadowingStep`, `LessonFlow`)

- [x] Xong
- **File:** `src/content/tests.ts` (sửa), `src/features/tests/components/listening-result-view.tsx` (tạo), `src/features/tests/components/test-step.tsx` (sửa), `src/features/shadowing/components/shadowing-step.tsx` (sửa), `src/features/listening/components/lesson-flow.tsx` (sửa), `src/app/(app)/lesson/[slug]/learn/page.tsx` (sửa), `src/app/admin/lessons/[slug]/preview/page.tsx` (sửa)
- **Skill:** `react-best-practices`: `rerender-derived-state-no-effect`, `rerender-memo` · `composition-patterns`: tránh boolean prop explosion, tách `ListeningResultView` sạch.
- **Làm gì:**
  - `src/content/tests.ts`: thêm `parts.result = "Kết quả"` và object `result` chứa toàn bộ chuỗi tiếng Việt:
    - `heading: "Kết quả bài nghe"`, `overallLabel: "Điểm nghe tổng"`, `firstLabel: "Lần đầu"`, `bestLabel: "Cao nhất"`, `attemptLabel: (n: number) => \`Lần ${n}\``, `skipped: "Bỏ qua"`, `weightHint: "Trọng số: Trắc nghiệm 25% · Điền từ 25% · Chép chính tả 30% · Tóm tắt 20% (phần bỏ qua không tính)."`
    - `viewResultCta: "Xem kết quả bài nghe"`, `finalizing: "Đang tổng hợp kết quả…"`, `finalizeError: "Chưa tổng hợp được kết quả. Thử lại nhé."`, `pendingNotice: "Bạn vừa hoàn thành phần mới — bấm để cập nhật kết quả bài nghe."`
    - `emptyTitle: "Chưa có kết quả bài nghe"`, `emptyBody: "Hoàn thành ít nhất một phần bài test để xem điểm tổng và các câu bạn nghe sót."`, `emptyAction: "Làm bài trắc nghiệm"`
    - `errorStatsHeading: "Nhóm lỗi so với trung bình gần đây"`, `recentBaseline: (n: number) => \`So với trung bình ${n} bài gần nhất\``, `noRecentBaseline: "Chưa có dữ liệu các bài trước — hoàn thành thêm bài để so sánh."`, `errorCount: (n: number) => \`${n} lỗi\``, `avgCount: (n: number) => \`TB ${n}\``
    - `trends: { better: "Ít lỗi hơn", worse: "Nhiều lỗi hơn", same: "Tương đương", none: "Bài đầu tiên" }`
    - `errorGroups: { "final-sound": "Âm cuối", "weak-form": "Từ đọc yếu / chức năng", linking: "Nối âm", "number-name": "Số / Tên riêng", "word-miss": "Nghe sót / sai từ" }`
    - `missedHeading: "Câu bạn nghe sót"`, `missedSub: "Tối đa 5 câu cần nghe lại nhất — đã được đánh dấu ưu tiên cho bước Shadowing."`, `missedEmpty: "Tuyệt vời — không có câu nào bị nghe sót ở lượt này."`, `priorityBadge: "Ưu tiên shadowing"`, `replay: "Nghe lại"`, `stopReplay: "Dừng"`, `commuteSoon: "Nghe khi di chuyển · Sắp có"`
    - `toShadowing: "Sang shadowing"`, `retakeTest: "Làm lại bài test"`
    - `shadowPriorityHeading: "Câu ưu tiên từ bài test"`, `shadowPrioritySub: "Những câu bạn nghe sót được đưa lên đầu để luyện shadowing trước."`
  - `ListeningResultView`: hiển thị đúng UI spec Mục 6.1, dùng `useClipPlayer` để nghe lại từng câu nghe sót `[startMs, endMs]`, nút `Sang shadowing` (`Button tone="blue"`), nút `Làm lại bài test` (`Button tone="outlineInk"`).
  - `TestStep`:
    - Thêm tab `"result"` vào `TEST_PARTS`. Hiện icon `Check` nhỏ cạnh tên phần đã làm trong vòng hiện tại (`completedParts`).
    - Dưới nội dung 4 phần thi: nếu `completedParts.length > 0`, hiện thanh CTA gọn với nút **Xem kết quả bài nghe** (`onFinalizeResult`).
    - Khi bấm **Làm lại bài test**: tăng `roundKey` (truyền làm `key` cho `McqTest`, `GapTest`, `DictationTest`, `SummaryTest` để reset sạch state), xóa `completedParts` vòng hiện tại và chuyển về tab `"mcq"`.
  - `LessonFlow`:
    - Nhận `initialListeningResult: ListeningResultPayload`.
    - Lưu kết quả làm thử trong bộ nhớ khi `mode === "preview"` để tính `ListeningResultPayload` ngay ở client (không gọi `/api/listening-result`, không ghi DB).
    - Ở `mode === "learner"`, khi hoàn thành từng phần test thì thêm vào `pendingParts`; khi gọi `finalizeResult()` → `POST /api/listening-result`, cập nhật state `listeningResult` (và bắn `track("step_completed", { lesson_slug, lesson_version, step: "test", active_ms })` khi `totalAttempts === 1`).
    - Truyền `onGoShadowing={() => setView("shadowing")}` vào `TestStep`.
    - Truyền `prioritySegments={listeningResult.missedSentences}` và `audioUrl={lesson.audioUrl}` vào `ShadowingStep` (hoặc render `<ShadowingStep prioritySegments={...} audioUrl={...} />` trực tiếp thay vì slot cứng nếu gọn hơn — giữ prop `shadowing` tùy chọn hoặc truyền props cho `ShadowingStep`).
  - `ShadowingStep`: thêm props tùy chọn `prioritySegments?: MissedSentenceView[]` và `audioUrl?: string | null`; khi `prioritySegments.length > 0` hiển thị khối **Câu ưu tiên từ bài test** kèm nút `Nghe lại` (`useClipPlayer`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint` và `node scripts/agents/verify.mjs types` → xanh.
- **AC:** AC1, AC2, AC3, AC4 + Trọng tâm review 5.

### Bước 6 — Admin thống kê gộp + unit test

- [x] Xong
- **File:** `src/content/admin.ts` (sửa), `src/features/admin/data.ts` (sửa), `src/features/admin/data.test.ts` (hoặc thêm test vào file test admin phù hợp), `src/app/admin/lessons/system/[slug]/page.tsx` (sửa), `src/features/admin/components/system-lesson-list.tsx` (sửa)
- **Làm gì:**
  - `src/content/admin.ts`: thêm chuỗi vào `adminCopy.review`:
    - `columns.avgScore: "Điểm nghe TB"`
    - `listeningStats`: `{ heading: "Kết quả bài nghe (số liệu gộp)", learnerCount: "Số người đã làm", avgScore: "Điểm nghe trung bình của bài", topMissed: "Câu hay bị nghe sót nhất", empty: "Chưa có người học nào hoàn thành bài test của bài này.", emptyMissed: "Chưa ghi nhận câu nghe sót nổi bật.", missCount: (n: number) => \`${n} người nghe sót\`, scoreWithLearners: (score: number, n: number) => \`${Math.round(score)}% (${n} người)\`, privacyNote: "Chỉ hiển thị số liệu gộp ẩn danh; không hiển thị kết quả của từng cá nhân tại trang này." }`
  - `src/features/admin/data.ts`:
    - Kiểu `AdminLessonListeningStats = { learnerCount: number; avgScore: number | null; topMissed: { segmentId: string; missCount: number; speaker: string | null; text: string | null }[] }`.
    - Trong `getSystemLesson(slug)`: gọi thêm `db.one("select learner_count, avg_score, top_missed from public.admin_lesson_listening_stats($1)", [lesson.id])` trong `Promise.all`, ghép `segmentId` với `transcript` để lấy `speaker` & `text` (tối đa 3 câu).
    - Trong `listSystemLessons(status)`: gọi song song `db.query("select lesson_id, learner_count, avg_score from public.admin_lessons_listening_overview()")`, gắn `learnerCount` và `avgScore` vào `SystemLessonSummary`.
  - `src/app/admin/lessons/system/[slug]/page.tsx`: thêm `LessonSection` **Kết quả bài nghe (số liệu gộp)** đúng UI spec Mục 6.3.
  - `src/features/admin/components/system-lesson-list.tsx`: thêm cột `avgScore` (desktop table + mobile card).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint`, `node scripts/agents/verify.mjs types`, `node scripts/agents/verify.mjs test` → xanh.
- **AC:** AC5.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1 (Trọng số 25/25/30/20, bỏ qua phần chưa làm) | unit | `src/features/tests/results.test.ts`, `src/app/api/listening-result/route.test.ts` | Đủ 4 phần, bỏ 1–3 phần, bỏ hết 4 phần, làm tròn |
| AC2 (Nhóm lỗi so với TB 5 bài gần nhất) | unit | `src/features/tests/results.test.ts` | 0 bài trước, 2 bài trước, 6 bài chỉ lấy 5 bài gần nhất, xu hướng better/worse/same |
| AC3 (Tối đa 5 câu nghe sót + ưu tiên shadowing) | unit | `src/features/tests/results.test.ts` | Xếp hạng theo mức độ sót, cắt đúng 5 câu, bỏ `segmentId` không tồn tại |
| AC4 (Làm lại giữ lần đầu và lần cao nhất) | unit + pgTAP | `src/features/tests/results.test.ts`, `route.test.ts`, `db/tests/15_listening_test_result.test.sql` | Làm lại 2–3 lần vẫn giữ `first` (`attemptNo=1`) và `best`; không update/delete |
| AC5 (Admin chỉ số liệu gộp, không lộ cá nhân) | pgTAP | `db/tests/15_listening_test_result.test.sql` | Admin không SELECT trực tiếp được bảng; RPC chỉ trả `learner_count`, `avg_score`, `top_missed` |
| Review 1 (Client gửi `score` giả / bài draft) | unit | `src/app/api/listening-result/route.test.ts` | Payload có khóa `score` → 400; bài draft → 404 |
| Review 2 (Non-admin gọi RPC / User A đọc User B) | pgTAP | `db/tests/15_listening_test_result.test.sql` | Non-admin gọi RPC → `42501`; User B không đọc được User A |
| Review 3 (Double-click / idempotent) | unit | `src/app/api/listening-result/route.test.ts` | Gọi 2 lần khi không có lượt nộp mới → không insert thêm |
| Review 4 (1 người làm nhiều lần không lệch TB admin) | pgTAP | `db/tests/15_listening_test_result.test.sql` | 1 người làm 2 lần + 1 người làm 1 lần → `learner_count = 2`, TB tính theo bản mới nhất mỗi người |
| Review 5 (Admin preview không lưu DB) | UI / Playwright | `docs/work/E04-US05/screens/` | Mở `/admin/lessons/[slug]/preview`, làm thử test, xem tab Kết quả không gọi `/api/listening-result` |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox (lint, types, test, schema, build)
```

Ngoài sandbox (điều phối viên):
```bash
npm run db:start
npm run db:reset
npm run db:types
node scripts/agents/verify.mjs db
```

## 10. Không được làm

- Không dùng `any`, không viết hex/px rời trong component.
- Không thêm thư viện npm mới.
- Không mở policy `SELECT` cho admin trên `listening_test_result`, `test_attempt`, `summary_attempt`.
- Không sửa các migration đã merge trước đó.
- Không nhận điểm từ client trong `POST /api/listening-result`.

## 11. Câu hỏi còn mở

(Không có)
