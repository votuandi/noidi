---
id: E02-US02
status: implemented
implementer: codex
updated: 2026-11-07
pr: https://github.com/votuandi/noidi/pull/17
---

# Cooking · E02-US02 · Thư viện bài và bộ lọc

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** trường `situation` trong schema gói bài + seed; DAL thư viện; `/library` có bộ lọc 4 nhóm nhớ qua URL + `localStorage`, thẻ bài có trạng thái học; `/lesson/[slug]` giới thiệu + nghe thử 10 giây; proxy bảo vệ `/lesson/*`; liên kết "Xem trong Thư viện" ở admin; unit, pgTAP, e2e.

**Không làm:** trình phát, tab điều hướng dưới, tìm kiếm chữ, phân trang, analytics, pipeline sinh `situation`, lưu lọc vào DB.

## 2. Chuẩn bị (điều phối viên làm trước)

Không gói mới, không biến môi trường mới.

### Đã chuẩn bị và sự thật đã kiểm

Không sửa các file sau; sai thì báo Chặn:

| Đường dẫn | Nội dung |
| --- | --- |
| `supabase/migrations/20261107120000_lesson_situation.sql` | `alter table public.lesson add column situation text check (char_length(situation) between 1 and 160)` — đã áp lên Supabase local |
| `src/lib/supabase/database.types.ts` | Đã sinh lại: `lesson.Row.situation: string \| null` |

Sự thật đã kiểm:

- RLS: `lesson` cho mọi người đọc bài `published`, admin đọc thêm mọi bài qua `is_admin()` (policy cộng dồn) → **mọi truy vấn phía người học phải có `.eq("status", "published")`**. `lesson_progress`, `test_attempt`: chủ nhân đọc (`supabase/migrations/20261103120100_rls_and_storage.sql:25-45`).
- `lesson.media.audio` là đường dẫn trong bucket công khai `lessons`, ví dụ `standup-delay-b1/v1/audio.m4a`; URL public lấy bằng `client.storage.from("lessons").getPublicUrl(path).data.publicUrl`.
- Seed: `supabase/scripts/seed-sql.mjs` sinh `supabase/seed.sql` từ `supabase/seed/lessons/*/v1/lesson.json`; `verify.mjs seed` chạy `--check`.
- Next 16.4 + `cacheComponents`: đọc phiên/searchParams ngoài `<Suspense>` chặn prerender (`node_modules/next/dist/docs/01-app/02-guides/interactive-apps.md:700`). Component client dùng `useSearchParams` phải nằm trong `<Suspense>` (`.../04-functions/use-search-params.md:80-88`). `window.history.replaceState` được Next đồng bộ với `useSearchParams` mà không gọi server (`01-getting-started/04-linking-and-navigating.md:346-400`) — **dùng cách này, không dùng `router.replace`** (trang động → `router.replace` tải lại RSC mỗi lần bấm lọc).

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json`, `packages/lesson-schema/src/lesson.generated.ts` | sửa, sinh | trường `situation` | 1 |
| `supabase/seed/lessons/{standup-delay-b1,repeat-on-call-b1}/v1/lesson.json`, `packages/lesson-schema/fixtures/valid/standup-delay-b1.json` | sửa | thêm `situation` | 1 |
| `supabase/scripts/seed-sql.mjs`, `supabase/seed.sql` | sửa, sinh | ghi cột `situation` | 1 |
| `supabase/tests/08_lesson_situation.test.sql` | tạo | pgTAP cột mới | 1 |
| `src/content/library.ts` | tạo | chữ + nhãn | 2 |
| `src/features/library/filters.ts`, `filters.test.ts` | tạo | lọc, URL, lưu trữ | 2 |
| `src/features/library/status.ts`, `status.test.ts` | tạo | trạng thái học | 2 |
| `src/features/library/data.ts` | tạo | DAL server-only | 3 |
| `src/features/library/components/library-browser.tsx`, `lesson-card.tsx`, `filter-group.tsx` | tạo | UI thư viện | 4 |
| `src/app/(app)/library/page.tsx` | sửa | trang thư viện | 4 |
| `src/features/library/components/preview-player.tsx`, `src/features/library/preview.ts`, `preview.test.ts` | tạo | nghe thử | 5 |
| `src/app/(app)/lesson/[slug]/page.tsx`, `not-found.tsx` | tạo | trang giới thiệu | 5 |
| `src/proxy.ts` | sửa | matcher `/lesson/:path*` | 5 |
| `src/app/admin/lessons/system/[slug]/page.tsx`, `src/content/admin.ts` | sửa | liên kết Xem trong Thư viện | 6 |
| `tests/e2e/e02-us02-library.spec.ts`, `tests/e2e/e02-us02-library-perf.spec.ts`, `tests/e2e/helpers/lessons.ts` | tạo | e2e + đo | 7 |
| `docs/context/architecture.md` | sửa | ghi thư viện | 7 |

## 4. Dữ liệu

Migration đã có (mục 2). Schema gói bài thêm vào `properties` (sau `title`), **không** thêm vào `required`:

```json
"situation": { "type": "string", "minLength": 1, "maxLength": 160, "description": "Tình huống tiếng Việt hiện trên thẻ Thư viện" }
```

Chuỗi seed (chép chính xác):

- `standup-delay-b1`: `Báo trong daily standup rằng phần kiểm thử chậm hai ngày và nhờ đồng nghiệp hỗ trợ.`
- `repeat-on-call-b1`: `Nhờ nhắc lại khi nghe không rõ ngày phát hành trong cuộc gọi và xác nhận việc cần làm.`

## 5. API / hợp đồng

Không route mới. Hợp đồng DAL ở bước 3.

## 6. UI spec

Container: layout `(app)` đã có (`shell`, `py-10 sm:py-16`). Chữ trong `src/content/library.ts` (`libraryCopy`), chép chính xác bảng cuối mục.

### Thư viện — `/library`

```
┌ 375 px ──────────────────────────┐
│ Thư viện                         │  h1 (kiểu tiêu đề trang)
│ Chọn bài theo đúng tình huống…   │  text-lg text-ink-soft
│ Chủ đề  [Tất cả][Họp][Gọi điện]→ │  mỗi nhóm: nhãn + hàng chip cuộn ngang
│ Trình độ [Tất cả][A2][B1][B2]    │
│ Giọng   [Tất cả][Mỹ]             │
│ Thời lượng [Tất cả][Dưới 1 phút] │
│ 2 bài              Xóa lọc       │  Xóa lọc chỉ hiện khi có lọc
│ ┌──────────────────────────────┐ │
│ │ ● Chưa học           Họp     │ │  thẻ
│ │ Báo trễ tiến độ trong…       │ │
│ │ Báo trong daily standup…     │ │
│ │ B1 · Mỹ · 0:17 · 144 từ/phút │ │
│ └──────────────────────────────┘ │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Đầu trang | h1 dùng kiểu tiêu đề trang của design system; mô tả `mt-3 max-w-2xl text-lg leading-relaxed text-ink-soft` |
| Bộ lọc | `<section aria-label="Bộ lọc">` `mt-8 flex flex-col gap-4`. Mỗi nhóm: `role="group"` `aria-labelledby` nhãn `text-sm font-semibold text-ink`; chip trong `flex gap-2 overflow-x-auto pb-1` (cuộn ngang ở 375, `md:flex-wrap md:overflow-visible`). ≥ 1280: nhãn và chip cùng hàng (`xl:flex-row xl:items-center`, nhãn `xl:w-28 shrink-0`) |
| Chip | `<button type="button" aria-pressed>` `min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none`. Chưa chọn: `border-2 border-ink/15 bg-white text-ink hover:bg-mist`; đã chọn: `border-2 border-azure bg-azure text-white`; `active:scale-[0.97]`. Focus dùng viền toàn cục |
| Hàng đếm | `mt-6 flex min-h-11 items-center justify-between`; trái `text-sm text-ink-soft` có `aria-live="polite"`; phải nút chữ "Xóa lọc" `min-h-11 px-2 text-sm font-semibold text-azure hover:text-azure-deep underline-offset-4 hover:underline` |
| Lưới thẻ | `<ul>` `mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3` |
| Thẻ | `<li>` chứa `next/link` phủ cả thẻ: `flex h-full flex-col gap-3 rounded-3xl border border-ink/10 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-azure/40 hover:shadow active:scale-[0.99] motion-reduce:transition-none motion-reduce:hover:translate-y-0`. Hàng 1 `flex justify-between gap-3`: trạng thái (trái) + chủ đề `rounded-full bg-mist px-3 py-1 text-xs font-semibold text-ink`. Tiêu đề `h2 font-display text-xl font-bold leading-snug text-ink`. Tình huống `text-base text-ink-soft line-clamp-2` (ẩn khi `null`). Dòng meta `mt-auto text-sm text-ink-soft`: `CEFR · giọng · m:ss · N từ/phút` (CEFR `font-semibold text-ink`) |
| Trạng thái thẻ | icon `lucide-react` `size-4` + chữ `text-sm font-semibold`: Chưa học `Circle` `text-ink-soft`; Đang học `CirclePlay` `text-azure`; Đã xong `CircleCheck` `text-good` + " · N điểm" khi có điểm |
| Rỗng (có bài nhưng không khớp) | thay lưới: `rounded-3xl bg-mist p-6 sm:p-8 flex flex-col items-start gap-4`, icon `SearchX size-10 text-azure`, h2 `font-display text-2xl font-bold`, mô tả, `Button tone="blue"` "Xóa lọc" |
| Chưa có bài nào | cùng khối, icon `LibraryBig`, không có nút, không hiện bộ lọc và hàng đếm |
| Lỗi tải | `StateNotice tone="error"` (`src/features/admin/components/state-notice.tsx`) + `ButtonLink tone="mist" href="/library"` "Tải lại" |
| Đang tải (Suspense fallback) | 3 khung thẻ `h-44 rounded-3xl bg-mist animate-pulse motion-reduce:animate-none` trong lưới, `aria-hidden`; kèm `<p className="sr-only" role="status">Đang tải bài…</p>` |
| Thông báo `?notice=no-admin` | giữ nguyên `LibraryNotice` hiện có, đặt trên h1 |

### Giới thiệu bài — `/lesson/[slug]`

```
┌ 375 px ──────────────────────────┐
│ ← Thư viện                       │
│ Họp                              │  chip chủ đề
│ Báo trễ tiến độ trong daily…     │  h1
│ Báo trong daily standup rằng…    │
│ [B1] [Giọng Mỹ] [0:17] [144 từ/phút]│
│ ┌ Nghe thử ────────────────────┐ │  rounded-3xl bg-mist p-5
│ │ (▶) Nghe thử 10 giây  0:00/0:10│
│ │ ▬▬▬▬▬▬░░░░░░░░░░░░░░░░░░░░░░ │ │
│ └──────────────────────────────┘ │
│ [   Bắt đầu  · Sắp có        ]   │  nút vô hiệu, rộng 100% ở 375
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Khung | `max-w-3xl flex flex-col gap-6` |
| Quay lại | `next/link` `/library`, `inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-azure hover:text-azure-deep`, icon `ArrowLeft size-4` |
| Tiêu đề | h1 kiểu tiêu đề trang; tình huống `text-lg leading-relaxed text-ink-soft` |
| Chip meta | `<ul className="flex flex-wrap gap-2">`, mỗi `li` `rounded-full bg-mist px-3 py-1 text-sm font-semibold text-ink` |
| Nghe thử | `PreviewPlayer`: khung `rounded-3xl bg-mist p-5 sm:p-6 flex flex-col gap-4`; tiêu đề `h2 font-display text-xl font-bold` "Nghe thử"; hàng: nút tròn `size-13 rounded-full bg-azure text-white hover:bg-azure-deep active:scale-95` (icon `Play`/`Pause` `size-6`, `aria-label` "Nghe thử 10 giây"/"Dừng nghe thử") + nhãn `text-base font-semibold text-ink` + thời gian `ml-auto text-sm tabular-nums text-ink-soft` (`0:04 / 0:10`); thanh `<div role="progressbar" aria-valuemin=0 aria-valuemax={limit giây} aria-valuenow aria-label="Tiến độ nghe thử">` cao 8 px `h-2 rounded-full bg-white`, phần đầy `bg-azure` đổi `width` theo `timeupdate` (không animation thêm). Lỗi: `text-sm text-bad` + icon `CircleAlert`, nội dung "Không phát được bản nghe thử. Thử lại sau." |
| Bắt đầu | `Button tone="orange" disabled className="w-full sm:w-auto"` nội dung "Bắt đầu" + `<span className="text-sm font-normal">· Sắp có</span>` |
| 404 | `not-found.tsx` cùng route: h1 "Không tìm thấy bài", mô tả, `ButtonLink tone="blue" href="/library"` "Về Thư viện" |
| Metadata | `export const metadata = { title: "Giới thiệu bài – NóiĐi" }`; Thư viện `{ title: "Thư viện – NóiĐi" }` |

A11y chung: vùng chạm ≥ 44 px (`min-h-11`), trạng thái luôn có chữ + icon, đoạn tiếng Anh không có trên các trang này. Chuyển động chỉ là hover/press ở trên; `motion-reduce` tắt.

**Chữ trên giao diện** (`libraryCopy`):

| Khóa | Chuỗi |
| --- | --- |
| `title` | `Thư viện` |
| `intro` | `Chọn bài theo đúng tình huống bạn sắp gặp ở công ty.` |
| `filtersLabel` | `Bộ lọc` |
| `groups` | `topic: "Chủ đề"`, `cefr: "Trình độ"`, `accent: "Giọng"`, `duration: "Thời lượng"` |
| `all` | `Tất cả` |
| `durations` | `short: "Dưới 1 phút"`, `medium: "1–2 phút"`, `long: "Trên 2 phút"` |
| `count(n)` | `${n} bài` |
| `clear` | `Xóa lọc` |
| `noMatchTitle` / `noMatchBody` | `Chưa có bài khớp bộ lọc` / `Thử bỏ bớt một bộ lọc để thấy thêm bài.` |
| `noLessonsTitle` / `noLessonsBody` | `Chưa có bài nào` / `Bài đầu tiên sẽ xuất hiện ở đây ngay khi được xuất bản.` |
| `loadError` / `reload` / `loading` | `Không tải được danh sách bài. Thử tải lại trang.` / `Tải lại` / `Đang tải bài…` |
| `states` | `new: "Chưa học"`, `inProgress: "Đang học"`, `done: "Đã xong"`, `score(n)`: `${n} điểm` |
| `wpm(n)` | `${n} từ/phút` |
| `accentChip(label)` | `Giọng ${label}` |
| `back` / `preview` / `previewPlay` / `previewPause` / `previewProgress` / `previewError` | `Thư viện` / `Nghe thử` / `Nghe thử 10 giây` / `Dừng nghe thử` / `Tiến độ nghe thử` / `Không phát được bản nghe thử. Thử lại sau.` |
| `start` / `soon` | `Bắt đầu` / `· Sắp có` |
| `notFoundTitle` / `notFoundBody` / `backToLibrary` | `Không tìm thấy bài` / `Bài này không tồn tại hoặc đã được gỡ khỏi Thư viện.` / `Về Thư viện` |
| `TOPIC_LABELS` | `meetings: "Họp"`, `calls: "Gọi điện"`, `presentations: "Thuyết trình"`, `clients: "Khách hàng"`, `small-talk: "Small talk"`, `news: "Tin tức"` |
| `ACCENT_LABELS` | `en-US: "Mỹ"`, `en-GB: "Anh"`, `en-IN: "Ấn Độ"`, `en-SG: "Singapore"`, `en-AU: "Úc"` |

Nhãn lạ: `topicLabel(slug)` / `accentLabel(code)` trả nguyên giá trị.

## 7. Các bước thực hiện

### Bước 1 — Trường `situation` ở schema và seed

- [ ] Xong
- **File:** schema (mục 4); chạy `node packages/lesson-schema/scripts/generate.mjs`; thêm `situation` (sau `title`) vào 2 `lesson.json` seed và fixture valid `standup-delay-b1.json` (fixture phải giống seed). `seed-sql.mjs`: thêm cột `situation` vào `insert` (sau `title`), giá trị `quote(lesson.situation)` hoặc `null` khi thiếu; chạy `node supabase/scripts/seed-sql.mjs`.
- **pgTAP** `supabase/tests/08_lesson_situation.test.sql` (mẫu: `01_lessons.test.sql`): `plan(3)` — seed `standup-delay-b1` có `situation` không null; update `situation = ''` ném `23514`; update chuỗi 161 ký tự ném `23514` (chạy với vai trò mặc định, trong `begin … rollback`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs schema seed pipeline` → ĐẠT. pgTAP chưa xác minh được trong sandbox (điều phối viên chạy).
- **AC:** thẻ có tình huống.

### Bước 2 — Logic thuần: chữ, lọc, trạng thái

- [x] Xong
- **File:** `src/content/library.ts` (mục 6). `src/features/library/filters.ts` (không `server-only`, không import React):
  - `export type Cefr = "A2" | "B1" | "B2"`; `export const CEFRS: readonly Cefr[]`.
  - `export type DurationBucket = "short" | "medium" | "long"`; `export const DURATION_BUCKETS`; `durationBucket(ms: number): DurationBucket` — `< 60_000` short, `<= 120_000` medium, còn lại long.
  - `export type LibraryFilters = { topic: string | null; cefr: Cefr | null; accent: string | null; duration: DurationBucket | null }`; `EMPTY_FILTERS`.
  - `export type LibraryLessonBase = { id: string; slug: string; title: string; situation: string | null; topic: string; cefr: Cefr; accent: string; durationMs: number; wpm: number }`.
  - `parseFilters(params: URLSearchParams): LibraryFilters` — khóa `topic`, `cefr`, `accent`, `duration`; topic phải khớp `/^[a-z0-9]+(-[a-z0-9]+)*$/` và ≤ 80; accent khớp `/^en-[A-Z]{2}$/`; giá trị sai → `null`.
  - `serializeFilters(f): string` — `URLSearchParams` theo thứ tự topic, cefr, accent, duration, bỏ null; rỗng → `""`.
  - `hasFilters(f): boolean`.
  - `filterLessons<T extends LibraryLessonBase>(lessons: T[], f: LibraryFilters): T[]` — AND các nhóm khác null.
  - `filterOptions(lessons: LibraryLessonBase[]): { topics: string[]; cefrs: Cefr[]; accents: string[]; durations: DurationBucket[] }` — topics/accents duy nhất, sắp theo nhãn (`localeCompare(…, "vi")`); cefrs luôn `CEFRS`; durations chỉ nhóm có bài, theo thứ tự `DURATION_BUCKETS`.
  - `sortLessons<T>(lessons: T[]): T[]` — CEFR tăng dần rồi `title.localeCompare(…, "vi")`, không đổi mảng gốc.
  - `formatDuration(ms: number): string` — `m:ss`, làm tròn xuống giây.
  - `FILTER_STORAGE_KEY = "noidi.library.filters.v1"`; `readStoredFilters(storage: Pick<Storage, "getItem"> | null): LibraryFilters | null` — đọc chuỗi query, `parseFilters`; trả null nếu không có/không có lọc nào/ném lỗi. `writeStoredFilters(storage: Pick<Storage, "setItem" | "removeItem"> | null, f): void` — không lọc thì `removeItem`; nuốt mọi lỗi.
- `src/features/library/status.ts`: `export type LearnerState = { kind: "new" } | { kind: "in-progress" } | { kind: "done"; score: number | null }`; `learnerStates(progress: { lesson_id: string; completed_at: string | null }[], attempts: { lesson_id: string; score: number }[]): Map<string, LearnerState>` — có `completed_at` → done, score = `Math.round(max)` của attempts cùng bài hoặc null; có dòng progress không completed → in-progress; bài không có trong map coi là new (`stateOf(map, id)` trả `{ kind: "new" }`).
- **Test:** `filters.test.ts` — parse giá trị đúng; `?cefr=Z9&accent=vi&duration=x&topic=Bad Slug` → `EMPTY_FILTERS`; serialize/parse khứ hồi; serialize rỗng = `""`; `durationBucket(59_999)=short`, `60_000=medium`, `120_000=medium`, `120_001=long`; lọc từng nhóm và kết hợp 2 nhóm; `filterOptions` không trả nhóm thời lượng rỗng; `readStoredFilters` với storage ném lỗi → null, chuỗi rác → null; `writeStoredFilters(EMPTY)` gọi `removeItem`; storage `setItem` ném → không ném. `status.test.ts` — 4 ca: new, in-progress, done không điểm, done điểm max làm tròn (`[72.4, 88.6]` → 89); attempts của bài khác không lẫn.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → ĐẠT.
- **AC:** lọc, kết hợp, nhớ lọc, trạng thái.

### Bước 3 — DAL `src/features/library/data.ts`

- [x] Xong
- **Dùng:** `createServerSupabaseClient` (`src/lib/supabase/server.ts`, cách dùng xem `src/features/admin/data.ts`), `learnerStates`, `LibraryLessonBase`.
- **Tạo ra:**
  - `export type LibraryLesson = LibraryLessonBase & { state: LearnerState }`.
  - `listLibrary(userId: string): Promise<{ kind: "ok"; lessons: LibraryLesson[] } | { kind: "error" }>` — `import "server-only"`; ba truy vấn song song (`Promise.all`): `lesson` chọn đúng `id, slug, title, situation, topic, cefr, accent, duration_ms, wpm` với `.eq("status", "published")`; `lesson_progress` `lesson_id, completed_at` `.eq("user_id", userId)`; `test_attempt` `lesson_id, score` `.eq("user_id", userId)`. Bất kỳ lỗi nào → `{ kind: "error" }`. Bỏ dòng có `cefr` ngoài `CEFRS`. Trả `sortLessons(...)`.
  - `export type LessonIntro = LibraryLessonBase & { audioUrl: string; previewMs: number }` với `previewMs = Math.min(10_000, durationMs)`.
  - `getPublishedLesson(slug: string): Promise<{ kind: "ok"; lesson: LessonIntro } | { kind: "not-found" } | { kind: "error" }>` — slug không khớp regex slug → not-found không truy vấn; `.eq("slug", slug).eq("status", "published").maybeSingle()`; `media.audio` không phải chuỗi → not-found.
- Không dùng khóa secret/service role.
- **Skill:** `react-best-practices`: `async-parallel`, `server-serialization` (chỉ truyền trường cần cho client).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → ĐẠT.
- **AC:** chỉ published; < 1 s (chỉ cột metadata, không đọc `lesson_content`).

### Bước 4 — Trang `/library`

- [ ] Xong
- **File:** `page.tsx` giữ `LibraryNotice`; thêm `export const metadata`. Trang đồng bộ, render h1 + intro, rồi `<Suspense fallback={<LibrarySkeleton/>}><LibraryList/></Suspense>`; `LibraryList` (async server) gọi `requireUser("/library")` → `listLibrary(user.id)` → lỗi / chưa có bài / `<LibraryBrowser lessons={...} />`.
- `library-browser.tsx` (`"use client"`), props `{ lessons: LibraryLesson[] }`: lọc lấy từ `useSearchParams()` → `parseFilters`. `useEffect` chạy một lần khi mount: nếu URL không có lọc (`!hasFilters`) và `readStoredFilters(localStorage)` có giá trị → `window.history.replaceState(null, "", "?" + query)`. Đổi lọc: tính `next`, `replaceState` (rỗng → `window.location.pathname`), `writeStoredFilters`. Bấm lại chip đang chọn hoặc "Tất cả" → null. Truy cập `window.localStorage` trong try/catch (bị chặn → null). `filtered = useMemo(filterLessons…)`.
- `filter-group.tsx`: props `{ id: string; label: string; options: { value: string; label: string }[]; value: string | null; onChange(value: string | null): void }`; chip đầu là "Tất cả".
- `lesson-card.tsx` (server-safe, không `"use client"`): props `{ lesson: LibraryLesson }`.
- Trong `LibraryBrowser`, `<Suspense>` bọc nó ở `LibraryList` dùng chung fallback skeleton (đã có Suspense ngoài là đủ).
- **Skill:** `react-best-practices`: `rerender-derived-state` (lọc tính từ URL, không `useState` trùng), `client-localstorage-schema` (key có version, try/catch); `composition-patterns`: `architecture-avoid-boolean-props` (thẻ nhận `state` union, không cờ boolean).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test build` → ĐẠT (build không báo lỗi prerender `/library`).
- **AC:** lọc, kết hợp, nhớ lọc, thẻ, trạng thái rỗng, chưa có bài.

### Bước 5 — Trang `/lesson/[slug]` và nghe thử

- [x] Xong
- `src/features/library/preview.ts`: `previewLimitSeconds(previewMs: number): number` (= `previewMs / 1000`); `shouldStopPreview(currentTime: number, limitSeconds: number): boolean` (`currentTime >= limitSeconds - 0.05`). Test `preview.test.ts`: 17 051 ms → giới hạn 10 s; 4 000 ms → 4 s; dừng ở 9.96, chưa dừng ở 9.9.
- `preview-player.tsx` (`"use client"`), props `{ src: string; previewMs: number }`: `<audio preload="none" src>` ẩn; bấm phát: nếu `currentTime >= limit` thì về 0, rồi `play()` (catch → trạng thái lỗi); `timeupdate` → cập nhật tiến độ, `shouldStopPreview` → `pause()` và `currentTime = 0`; `ended` → về 0; `error` → lỗi. Trạng thái `"idle" | "playing" | "error"`. Gỡ listener khi unmount.
- `page.tsx`: trang đồng bộ, `<Suspense>` bọc component async đọc `params`, `requireUser("/lesson/" + slug)`, `getPublishedLesson` → `notFound()` / lỗi (`StateNotice` + `ButtonLink` "Tải lại" về chính URL) / nội dung (mục 6). `not-found.tsx` theo mục 6.
- `src/proxy.ts`: thêm `"/lesson/:path*"` vào `matcher`.
- **Skill:** `react-best-practices`: `rendering-hoist-jsx`, `bundle-dynamic-imports` không cần (component nhỏ).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → ĐẠT.
- **AC:** nghe thử 10 giây; chỉ published.

### Bước 6 — Liên kết admin

- [x] Xong
- `src/content/admin.ts` `review`: thêm `viewInLibrary: "Xem trong Thư viện"`. Trang `src/app/admin/lessons/system/[slug]/page.tsx`, cạnh dòng `copy.publishedNote` (chỉ khi `lesson.status === "published"`): `ButtonLink tone="mist"` (`@/features/admin/components/button-link`) `href={`/lesson/${lesson.slug}`}`. Cập nhật `src/content/admin.test.ts` nếu nó kiểm danh sách khóa.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → ĐẠT.

### Bước 7 — e2e, đo hiệu năng, tài liệu

- [ ] Xong
- `tests/e2e/helpers/lessons.ts`: client service role giống `profileCount` trong `helpers/auth.ts`; `setLessonStatus(slug, status)`; `insertPerfLessons(n: number)` tạo `n` bài `perf-lesson-001…` published (metadata hợp lệ, media `perf-lesson-xxx/v1/audio.m4a`, topic xoay vòng `meetings|calls`, cefr xoay vòng, accent `en-US`/`en-IN`, duration 30 000–170 000) và `deletePerfLessons()` xóa `slug like 'perf-lesson-%'`.
- `e02-us02-library.spec.ts` (mẫu đăng nhập: `e01-us05-review-publish.spec.ts`), viewport 1280:
  1. Người học mới: thấy 2 thẻ seed với tiêu đề, tình huống, `B1`, "Chưa học", "2 bài"; bấm chip "B1" → URL có `cefr=B1`; bấm "Giọng: Mỹ" → vẫn 2 bài; chọn "Thời lượng: Dưới 1 phút" + chủ đề "Họp" → 1 bài.
  2. Nhớ lọc: sau ca 1 `goto("/library")` → URL tự thành `?topic=meetings&cefr=B1&accent=en-US&duration=short`, 1 bài. `goto("/library?cefr=B2")` → giữ `cefr=B2` → khối "Chưa có bài khớp bộ lọc" → bấm "Xóa lọc" → 2 bài, URL `/library`.
  3. Trang bài: bấm thẻ `standup-delay-b1` → `/lesson/standup-delay-b1`, nút "Bắt đầu" disabled; bấm "Nghe thử 10 giây" → `audio.paused === false` (evaluate). `/lesson/khong-co` → "Không tìm thấy bài".
  4. Admin gỡ → mất: cấp admin (`runAdminRole`), `setLessonStatus("repeat-on-call-b1", "archived")` qua helper (trong `try/finally` khôi phục `published`); `/library` không còn bài đó (tài khoản admin vẫn không thấy), `/lesson/repeat-on-call-b1` 404; khôi phục → bài quay lại. Trang admin bài published có link "Xem trong Thư viện" trỏ `/lesson/standup-delay-b1`.
  5. Chưa có bài nào: archive cả 2 trong `try/finally` → "Chưa có bài nào", không có nhóm "Bộ lọc".
  6. Audio lỗi: `page.route("**/storage/v1/object/public/lessons/**", r => r.abort())` → bấm nghe thử → thấy "Không phát được bản nghe thử. Thử lại sau."
- `e02-us02-library-perf.spec.ts`: `test.skip(!process.env.PERF_BASE_URL)`; `use baseURL` từ biến đó; đăng nhập, `insertPerfLessons(100)` (`finally` xóa); CDP `Network.emulateNetworkConditions` `{ offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 }`; đo 3 lần `Date.now()` trước `goto("/library", { waitUntil: "commit" })` tới khi thẻ đầu tiên visible; `expect(median).toBeLessThan(1000)`; `console.log` 3 số đo.
- `docs/context/architecture.md`: dòng "thư viện đang là trang tạm" → thư viện `/library` + `/lesson/[slug]` (DAL `src/features/library/`, lọc ở client, lưu `localStorage` + URL); thêm `lesson.situation`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → ĐẠT; e2e chưa xác minh được trong sandbox.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca |
| --- | --- | --- | --- |
| Chỉ published | e2e | `e02-us02-library.spec.ts` | 4 |
| Lọc 4 nhóm + kết hợp | unit + e2e | `filters.test.ts`, spec | lọc từng nhóm/kết hợp; ca 1 |
| Nhớ lọc | unit + e2e | `filters.test.ts`, spec | khứ hồi, storage; ca 2 |
| Thẻ đủ thông tin + trạng thái | unit + e2e | `status.test.ts`, spec | 4 trạng thái; ca 1 |
| Nghe thử 10 s | unit + e2e | `preview.test.ts`, spec | giới hạn; ca 3 |
| < 1 s, 100 bài, 4G | e2e đo | `e02-us02-library-perf.spec.ts` | trung vị < 1000 ms |
| Rỗng + chưa có bài | e2e | spec | ca 2, 5 |
| Cột `situation` | pgTAP | `08_lesson_situation.test.sql` | 3 assert |
| TT review: admin thấy bài nháp | e2e | spec | ca 4 (tài khoản admin) |
| TT review: đọc dữ liệu người khác | pgTAP có sẵn + review | `supabase/tests/*`, `data.ts` | không service role, `.eq("user_id")` |
| TT review: URL/localStorage lạ | unit | `filters.test.ts` | giá trị sai, storage ném |
| TT review: khôi phục đè URL | e2e | spec | ca 2 (`?cefr=B2` giữ nguyên) |
| TT review: audio lỗi | e2e | spec | ca 6 |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên): `npm run db:reset`; `node scripts/agents/verify.mjs db`; `npx playwright test tests/e2e/e02-us02-library.spec.ts`; `npm run build && npx next start -p 8051` rồi `PERF_BASE_URL=http://localhost:8051 npx playwright test tests/e2e/e02-us02-library-perf.spec.ts` — ghi 3 số đo vào `implement-report.md`.

## 10. Không được làm

- Không sửa migration và `database.types.ts` đã chuẩn bị; không thêm thư viện; không dùng service role ở `src/`.
- Không đọc `lesson_content` ở trang người học; không dùng `router.replace`/`router.push` cho bộ lọc.
- Không đổi hành vi trang admin ngoài thêm liên kết.

## 11. Câu hỏi còn mở

(không có)
