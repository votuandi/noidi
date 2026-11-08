---
id: E03-US04
status: implemented
implementer: codex
updated: 2026-11-08
pr: https://github.com/votuandi/noidi/pull/19
---

# Cooking · E03-US04 · Điều khiển phát: tốc độ, từng câu, lặp lại

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** trình phát dùng chung `src/features/player/` (phát/dừng, ◀ ▶ câu, lặp câu, lặp A–B theo câu, 6 tốc độ giữ cao độ, thanh tua, phím Space ← → R S); trang học `/lesson/[slug]/learn` (tiếp tục từ vị trí đã lưu, lưu mỗi 5 s và khi rời trang qua `POST /api/progress`); bật nút **Bắt đầu**; admin: trang `/admin/lessons/[slug]/preview` (local ưu tiên, `?source=db`, không ghi tiến độ), nút **Xem như người học** ở tab Audio và trang bài hệ thống, tab Audio thay `<audio controls>` bằng trình phát chung.

**Không làm:** phụ đề/chữ câu (E03-US03), thanh bước, `listen_passes`, `completed_at` (E03-US02), từ vựng, Media Session, sửa trình nghe thử 10 s, migration DB.

## 2. Chuẩn bị (điều phối viên làm trước)

Không gói mới, không biến môi trường mới. Dùng `lucide-react` (đã có) cho icon.

### Sự thật đã kiểm

- `lesson_progress(user_id, lesson_id, step text not null, position_ms int ≥ 0, listen_passes, completed_at, updated_at)`, PK `(user_id, lesson_id)`; policy insert chỉ khi `lesson_is_published(lesson_id)`, update/select chủ nhân (`db/migrations/20261107150000_baseline.sql:201`, `:518`). GRANT select/insert/update/delete cho `noidi_app` đã có (`:646`).
- `lesson.media.audio` là đường dẫn kho; URL `lessonMediaUrl(path)` (`src/lib/storage/objects.ts:47`), route `/media/lessons` hỗ trợ Range.
- Payload DB (`lesson_content.payload`, phiên bản = `lesson.version`) có `segments[]: { id, speaker: "A".."Z", startMs, endMs, text, vi, words, shadow }` — **không có tên người nói**.
- Bài local: `getAudioTab(slug)` (`src/features/admin/data.ts:179`) trả `audio: AudioView | null` (`lines[]` có `id, speaker, startMs, endMs`), `audioState`, và `lesson.data.scriptData?.speakers ?? lesson.data.brief?.speakers` (`{id,name}`). File audio local: `/admin/lessons/<slug>/audio/file/audio.m4a?v=<createdAt>` (chỉ admin, Range).
- `resolveAppOrigin(requestOrigin, env)` (`src/lib/auth/origin.ts`) trả origin hợp lệ của app (APP_URL ưu tiên; production thiếu APP_URL → `null`).
- `getCurrentUser()` (`src/lib/auth/session.ts:11`) trả `{ id, email, isAdmin } | null`; `withUser(user, fn)` với `db.one/query` (`src/lib/db/pool.ts`).
- Chrome chặn `sendBeacon` với Blob có Content-Type không thuộc CORS-safelisted → gửi **chuỗi** (thành `text/plain`). Route đọc `request.text()` rồi `JSON.parse`, không kiểm Content-Type.
- E2E 4G của repo: `latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8`, chạy khi có `PERF_BASE_URL` (`tests/e2e/e02-us02-library-perf.spec.ts`). Audio seed 138–205 KB.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/features/player/controls.ts` (+ `.test.ts`) | tạo | Logic thuần | 1 |
| `src/content/player.ts` | tạo | Chữ giao diện | 1 |
| `src/features/player/components/lesson-player.tsx` | tạo | Trình phát client | 2 |
| `src/features/player/progress.ts` (+ `.test.ts`) | tạo | Xác thực body tiến độ | 3 |
| `src/app/api/progress/route.ts` (+ `route.test.ts`) | tạo | Lưu vị trí | 3 |
| `src/features/player/data.ts` | tạo | `getLearnLesson` (server-only) | 4 |
| `src/features/player/components/learner-player.tsx` | tạo | Wrapper lưu tiến độ | 4 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx`, `not-found.tsx` | tạo | Trang học | 4 |
| `src/app/(app)/lesson/[slug]/page.tsx` | sửa | Bật **Bắt đầu** | 4 |
| `src/features/admin/preview.ts` (+ `.test.ts`) | tạo | Chọn nguồn xem trước (thuần) | 5 |
| `src/features/admin/data.ts` | sửa | `getPreviewLesson` | 5 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | tạo | Trang xem trước | 5 |
| `src/app/admin/lessons/[slug]/audio/page.tsx`, `src/app/admin/lessons/system/[slug]/page.tsx`, `src/content/admin.ts` | sửa | Nút + trình phát chung | 5 |
| `tests/e2e/e03-us04-player.spec.ts`, `tests/e2e/e03-us04-player-perf.spec.ts` | tạo | E2E | 6 |
| `docs/context/architecture.md` | sửa | Ghi player, `/learn`, `/api/progress`, preview | 6 |

## 4. Dữ liệu

Không migration. Kiểu dùng chung (đặt trong `controls.ts`):

```ts
export type PlayerSegment = { id: string; speakerLabel: string; startMs: number; endMs: number };
export type PlayerLesson = { slug: string; title: string; audioUrl: string; durationMs: number; segments: PlayerSegment[] };
```

`speakerLabel`: bài DB → `Người nói ${speaker}`; bài local → tên trong `speakers` theo `id`, thiếu thì như bài DB. Segments sắp theo `startMs`, bỏ qua segment `endMs <= startMs`.

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/progress` | POST | Trang học (người đã đăng nhập) | body chuỗi JSON `{ "slug": string, "positionMs": int }`, ≤ 1024 byte | 204 | 403 Origin sai/thiếu hoặc `resolveAppOrigin` = null · 401 không phiên · 413 body > 1024 · 400 JSON/kiểu sai, `positionMs` âm, không nguyên, > `duration_ms` · 404 slug sai định dạng hoặc bài không `published` · 500 lỗi DB |

Thứ tự kiểm: Origin → phiên → kích thước → parse → bài. Ghi trong `withUser(user, …)`:

```sql
insert into public.lesson_progress (user_id, lesson_id, step, position_ms) values ($1, $2, 'listen', $3)
on conflict (user_id, lesson_id) do update set position_ms = excluded.position_ms
```

(Không đổi `step` của dòng đã có — E03-US02 quản lý.) Tra bài: `select id, duration_ms from public.lesson where slug = $1 and status = 'published'`.

## 6. UI spec

### `LessonPlayer` (client) — dùng ở trang học, trang xem trước, tab Audio

Wireframe 375 px (thẻ `rounded-3xl bg-mist p-5`, `sm:p-6`, các hàng `gap-4`):

```
┌───────────────────────────────┐
│ Câu 3/12 · Priya      0:41/2:05│  text-sm; trái font-semibold text-ink, phải tabular-nums text-ink-soft
│ ════════●──────────────────── │  input range thanh tua
│   [◀]      ( ▶ )      [▶|]    │  nút tròn: phụ 48 px, chính 64 px
│ [⟲ Lặp câu] [A–B]             │  nút viên, cao 44 px
│ Tốc độ                        │  text-sm font-semibold
│ [0.5×][0.75×][0.9×][1×][1.1×][1.25×] ← cuộn ngang nếu thiếu chỗ
│ (≥1024 px) Phím tắt: …        │  text-sm text-ink-soft
└───────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Container | `section` `flex flex-col gap-4 rounded-3xl bg-mist p-5 sm:p-6`; `aria-label="Trình phát bài nghe"` |
| Nút chính Phát/Dừng | `size-16` tròn `bg-azure text-white hover:bg-azure-deep active:scale-95 motion-reduce:transform-none`, icon `Play`/`Pause` `size-7` |
| Nút ◀ ▶ | `size-12` tròn `bg-white text-ink hover:bg-white/70 active:scale-95`, icon `SkipBack`/`SkipForward` `size-5`; disabled ở câu đầu/cuối: `disabled:opacity-50 disabled:cursor-not-allowed` |
| Lặp câu, A–B | `min-h-11 rounded-full px-4 text-sm font-semibold inline-flex items-center gap-2`; tắt: `bg-white text-ink`; bật: `bg-ink text-white`; `aria-pressed`; icon `Repeat1` / `Repeat` `size-4` |
| Tốc độ | `div role="radiogroup" aria-label="Tốc độ"` `flex gap-2 overflow-x-auto`; mỗi lựa chọn `button role="radio" aria-checked` `min-h-11 min-w-11 shrink-0 rounded-full px-3 text-sm font-semibold tabular-nums`; chọn: `bg-azure text-white`; chưa chọn: `bg-white text-ink` |
| Thanh tua | `input type="range"` `min=0 max=durationMs step=100` `w-full accent-azure min-h-11`, `aria-label="Vị trí phát"`, `aria-valuetext="0:41 trên 2:05"`; kéo cập nhật thời gian 1:1, đổi `currentTime` khi `input` |
| Kiểu chữ | Thời gian `formatDuration` (`src/features/library/filters.ts`) |
| Trạng thái | **loading** (chưa `canplay`): nút Phát vẫn bấm được, dưới hàng nút `p role="status" text-sm text-ink-soft` "Đang tải audio…"; **đang phát**: icon Pause; **lỗi** (`error` event hoặc `play()` reject không phải `AbortError`): `p role="alert" flex gap-2 text-sm text-bad` + icon `CircleAlert` + nút "Thử lại" (`min-h-11 rounded-full bg-white px-4 font-semibold text-ink`, gọi `audio.load()`); **A đã chọn, chờ B**: nút A–B bật, chữ "Chọn câu B" |
| Responsive | 375: như wireframe; ≥ 768: hàng Lặp + A–B và nhóm tốc độ cùng một hàng `md:flex-row md:items-center md:justify-between`; ≥ 1024 hiện dòng phím tắt (`hidden lg:block`) |
| Chuyển động | Chỉ `active:scale-95` 100 ms (`transition-transform duration-100`); `motion-reduce:transform-none`. Không animation khác |
| A11y | Mọi nút icon có `aria-label`; thứ tự tab: thanh tua → ◀ → Phát → ▶ → Lặp → A–B → tốc độ; vùng chạm ≥ 44 px; trạng thái không chỉ bằng màu (`aria-pressed`/`aria-checked` + chữ) |

Chữ (`src/content/player.ts`, export `playerCopy`): `region: "Trình phát bài nghe"`, `play: "Phát"`, `pause: "Dừng"`, `prev: "Câu trước"`, `next: "Câu sau"`, `repeat: "Lặp câu"`, `ab: "A–B"`, `abPickB: "Chọn câu B"`, `abActive: (a,b) => \`A–B: câu ${a}–${b}\``, `abLabel: "Lặp đoạn A–B"`, `speed: "Tốc độ"`, `seek: "Vị trí phát"`, `seekText: (c,t) => \`${c} trên ${t}\``, `sentence: (i,n) => \`Câu ${i}/${n}\``, `loading: "Đang tải audio…"`, `error: "Không tải được audio. Kiểm tra mạng rồi thử lại."`, `retry: "Thử lại"`, `shortcuts: "Phím tắt: Space phát/dừng · ←/→ đổi câu · R lặp câu · S đổi tốc độ"`, `backToIntro: "Giới thiệu bài"`, `resumed: (i) => \`Tiếp tục từ câu ${i}\``, `preview: { banner: "Xem như người học · không lưu tiến độ", local: "Bản đang sản xuất", db: (status) => \`Bản trong DB · ${status}\``, `toDb: "Xem bản trong DB"`, `toLocal: "Xem bản đang sản xuất"`, `noAudio: "Bài chưa có audio. Tạo audio ở tab Audio."`, `openAudio: "Mở tab Audio"`, `button: "Xem như người học"` }`. Nhãn số tốc độ: `` `${s}×` `` với `0.5`, `0.75`, `0.9`, `1`, `1.1`, `1.25`.

### Trang học — `src/app/(app)/lesson/[slug]/learn/page.tsx`

`div flex max-w-3xl flex-col gap-6`: link quay lại (giống trang giới thiệu: `inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-azure`, icon `ArrowLeft`, chữ `playerCopy.backToIntro`, href `/lesson/<slug>`) → `h1 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl` tiêu đề bài → `p role="status" text-sm text-ink-soft` `resumed(i)` chỉ khi có vị trí đã lưu > 0 → `LearnerPlayer`. Fallback Suspense như trang giới thiệu (skeleton `h-64`).

### Trang xem trước — `src/app/admin/lessons/[slug]/preview/page.tsx`

`AdminPage` (title = tiêu đề bài, breadcrumb Admin › Bài học › tiêu đề) → dải `div rounded-2xl bg-sun/40 p-4 flex flex-wrap items-center gap-3 text-sm text-ink`: icon `Eye`, `preview.banner`, chip nguồn (`rounded-full bg-white px-3 py-1 font-semibold`), link chuyển nguồn (`ButtonLink tone="mist"`) khi `hasOther` → cùng khối thân như trang học (h1 + `LessonPlayer` không `onPosition`). Bài local chưa có audio / invalid → `StateNotice` `preview.noAudio` + `ButtonLink` `openAudio` tới `/admin/lessons/<slug>/audio`. Nút **Xem như người học**: `ButtonLink tone="mist"` (`src/features/admin/components/button-link.tsx`).

## 7. Các bước thực hiện

### Bước 1 — Logic thuần + chữ

- [x] Xong
- **File:** `src/features/player/controls.ts`, `controls.test.ts`, `src/content/player.ts`
- **Tạo ra:**
  - `export const SPEEDS = [0.5, 0.75, 0.9, 1, 1.1, 1.25] as const; export type Speed = typeof SPEEDS[number];`
  - `nextSpeed(s: Speed): Speed` — vòng tròn.
  - `parseSpeed(raw: string | null): Speed` — không thuộc `SPEEDS` → `1`.
  - `segmentIndexAt(segments: PlayerSegment[], ms: number): number` — câu chứa `ms`; trong khoảng nghỉ → câu kế tiếp; trước câu đầu → 0; sau câu cuối hoặc vượt độ dài → câu cuối; mảng rỗng → -1.
  - `type Loop = { kind: "none" } | { kind: "sentence" } | { kind: "pendingB"; a: number } | { kind: "ab"; a: number; b: number }` (a ≤ b, chỉ số câu).
  - `pressAB(loop: Loop, current: number): Loop` — none/sentence → pendingB(current); pendingB → ab(min, max); ab → none.
  - `loopRange(loop: Loop, segments, current): { startMs: number; endMs: number } | null` — sentence → câu hiện tại; ab → `startMs[a]…endMs[b]`; còn lại null.
  - `type KeyAction = "toggle" | "prev" | "next" | "repeat" | "speed" | null`; `keyAction(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: { tagName?: string; isContentEditable?: boolean; type?: string } | null }): KeyAction` — có modifier → null; target là `INPUT` (mọi type, kể cả range), `TEXTAREA`, `SELECT`, contenteditable → null; `" "` → toggle; `ArrowLeft`/`ArrowRight` → prev/next; `r`/`R` → repeat; `s`/`S` → speed.
- **Test (`controls.test.ts`):** vòng tốc độ 1.25 → 0.5; `parseSpeed("2")` = 1; `segmentIndexAt` trong câu, khoảng nghỉ, trước đầu, sau cuối, rỗng; `pressAB` theo thứ tự B < A → ab(min,max), ab → none; `loopRange` câu cuối; `keyAction` bỏ qua input/range/textarea/contenteditable/Ctrl+S.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass.
- **AC:** tốc độ, câu, lặp, phím.

### Bước 2 — `LessonPlayer`

- [x] Xong
- **File:** `src/features/player/components/lesson-player.tsx` (`"use client"`)
- **Dùng:** mọi thứ ở bước 1. **Tạo ra:** `export function LessonPlayer(props: { lesson: Pick<PlayerLesson, "audioUrl" | "durationMs" | "segments">; initialMs?: number; onPosition?: (ms: number, playing: boolean) => void }): JSX.Element`
- **Làm gì:**
  - `<audio preload="auto" src={audioUrl}>` (ẩn), ref. Khi mount và sau `loadedmetadata`: `currentTime = startMs` của `segmentIndexAt(initialMs ?? 0)`, `playbackRate = speed`, `preservesPitch = true`.
  - Tốc độ: khởi tạo `1`, đọc `localStorage["noidi.player.speed"]` trong `useEffect` (try/catch, `parseSpeed`), ghi khi đổi (try/catch).
  - Biên câu và lặp: khi đang phát chạy vòng `requestAnimationFrame` (hủy khi dừng/unmount): cập nhật `currentMs` state ≤ mỗi frame; nếu `loopRange` ≠ null và `currentTime*1000 >= endMs` → `currentTime = startMs/1000`. Không dùng `timeupdate` cho lặp.
  - ◀ ▶: nhảy tới `startMs` câu i∓1; ◀ khi đã quá 1500 ms tính từ đầu câu hiện tại → về đầu câu hiện tại (như trình phát nhạc). Khi loop = `sentence` thì lặp câu mới. Khi loop = `ab` và nhảy ra ngoài [a,b] → loop về `none`.
  - Phím: một listener `keydown` trên `window` (`useEffect`), dùng `keyAction`; xử lý xong gọi `e.preventDefault()`. Để Space không bị nút đang focus kích hoạt lần nữa: các nút của player đặt `onKeyDown` chặn `" "` (preventDefault) — hành động Space chỉ đi qua listener window. Enter vẫn kích hoạt nút bình thường.
  - `onPosition`: gọi khi `pause`, khi đổi câu bằng ◀ ▶/tua, và mỗi 5000 ms khi đang phát (`setInterval` chỉ chạy khi `playing`), truyền `Math.round(currentTime*1000)`.
  - Lỗi: theo UI spec; `play()` reject với `AbortError` bỏ qua.
- **Skill:** `react-best-practices`: `rerender-use-ref-transient-values` (thời gian rAF giữ trong ref, chỉ setState để vẽ), `client-event-listeners` (một listener, dọn khi unmount), `rerender-functional-setstate`; `composition-patterns`: `patterns-explicit-variants` — không thêm prop boolean `isPreview`; preview = không truyền `onPosition`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → pass.
- **AC:** tốc độ giữ cao độ, câu, lặp, A–B, phím, 44 px.

### Bước 3 — Route lưu tiến độ

- [x] Xong
- **File:** `src/features/player/progress.ts` (+ test), `src/app/api/progress/route.ts` (+ `route.test.ts`)
- **Tạo ra:** `parseProgressBody(text: string): { slug: string; positionMs: number } | null` — JSON object đúng 2 khóa, `slug` khớp `/^[a-z0-9]+(-[a-z0-9]+)*$/` dài ≤ 80, `positionMs` `Number.isSafeInteger` ≥ 0. `export async function POST(request: Request): Promise<Response>` theo bảng mục 5. Origin: `const expected = resolveAppOrigin(new URL(request.url).origin)`; 403 nếu `expected === null` hoặc header `origin` ≠ `expected`. Lỗi DB → 500, không lộ chi tiết. Không cache (`Cache-Control: no-store`).
- **Test (`route.test.ts`, mock `@/lib/auth/session` `getCurrentUser`, `@/lib/db` `withUser` như `src/app/admin/lessons/system/actions.test.ts`):** 403 thiếu Origin/Origin lạ; 401 không phiên; 413 body 1025 byte; 400 JSON hỏng, khóa thừa, `positionMs` -1 / 1.5 / "10"; 404 không có bài published (query trả null); 400 `positionMs` > `duration_ms`; 204 và câu SQL upsert nhận `[user.id, lesson.id, positionMs]`; Origin kiểm **trước** phiên (không gọi `getCurrentUser` khi Origin sai).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types` → pass.
- **AC:** lưu vị trí; Trọng tâm review 1.

### Bước 4 — Trang học + nút Bắt đầu

- [x] Xong
- **File:** `src/features/player/data.ts`, `components/learner-player.tsx`, `src/app/(app)/lesson/[slug]/learn/page.tsx` + `not-found.tsx` (chép mẫu `src/app/(app)/lesson/[slug]/not-found.tsx`), sửa `src/app/(app)/lesson/[slug]/page.tsx`
- **Tạo ra:** `getLearnLesson(userId: string, slug: string): Promise<{ kind: "ok"; lesson: PlayerLesson; positionMs: number } | { kind: "not-found" } | { kind: "error" }>` (`import "server-only"`): trong một `withUser({ id: userId }, …)` đọc `lesson` (`status = 'published'` tường minh), `lesson_content` của `lesson.version`, `lesson_progress.position_ms` của chính user. Payload không có segments hợp lệ hoặc `media.audio` không phải chuỗi → `not-found`. `segmentsFromPayload(payload: unknown): PlayerSegment[] | null` đặt trong `controls.ts` (thuần, có test).
  `LearnerPlayer({ lesson, initialMs })` (client): render `LessonPlayer` với `onPosition` → `fetch("/api/progress", { method: "POST", body: JSON.stringify({ slug, positionMs }), keepalive: true })`; bỏ qua nếu bằng giá trị gửi lần trước; thêm listener `pagehide` và `visibilitychange` (khi `hidden`) gửi vị trí hiện tại bằng `navigator.sendBeacon("/api/progress", JSON.stringify(...))` (chuỗi). Vị trí hiện tại lấy từ ref cập nhật qua `onPosition` và qua lần gọi mới nhất.
  Trang học: `requireUser("/lesson/<slug>/learn")`, `kind` not-found → `notFound()`, error → `StateNotice` như trang giới thiệu.
- **Code hiện tại:** `page.tsx` giới thiệu: `<Button tone="orange" disabled …>{libraryCopy.start}<span …>{libraryCopy.soon}</span></Button>` → thay bằng `ButtonLink` tone `orange` (`src/components/button-link.tsx`) href `/lesson/${slug}/learn`, chữ `libraryCopy.start`, `w-full sm:w-auto`. Xóa `soon` khỏi `src/content/library.ts` nếu không còn chỗ dùng.
- **Skill:** `react-best-practices`: `async-parallel` (ba truy vấn `Promise.all` trong `withUser`), `server-serialization` (chỉ truyền `PlayerLesson` gọn xuống client, không truyền payload).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → pass.
- **AC:** tải trước, tiếp tục đúng câu, lưu 5 s và khi rời trang.

### Bước 5 — Admin: xem trước, nút, tab Audio

- [x] Xong
- **File:** `src/features/admin/preview.ts` (+ test), sửa `src/features/admin/data.ts`, tạo `src/app/admin/lessons/[slug]/preview/page.tsx`, sửa trang Audio, trang hệ thống, `src/content/admin.ts` (nếu cần chữ admin; chữ preview nằm ở `playerCopy.preview`)
- **Tạo ra:**
  - `choosePreviewSource(input: { requested: "db" | null; hasLocal: boolean; hasDb: boolean }): "local" | "db" | null` — `requested === "db" && hasDb` → db; `hasLocal` → local; `hasDb` → db; còn lại null.
  - `localSegments(lines: AudioView["lines"], speakers: { id: string; name: string }[]): PlayerSegment[]`.
  - `getPreviewLesson(slug: string, requested: "db" | null): Promise<{ kind: "ok"; source: "local" | "db"; dbStatus: LessonStatus | null; hasOther: boolean; lesson: PlayerLesson | null } | { kind: "not-found" } | { kind: "error" }>` — `requireAdmin(\`/admin/lessons/${slug}/preview\`)` đầu hàm (slug sai → `/admin/lessons`); local có = thư mục bài tồn tại (`getProductionLesson(slug).kind === "ok"`); DB có = `lesson` theo slug (mọi trạng thái, `withUser(admin)`). Nguồn local: `getAudioTab` → `lesson = null` nếu `audio` null hoặc `audioState` là `missing`/`invalid`; `audioUrl` = URL file admin kèm `?v=`. Nguồn DB: payload phiên bản hiện hành, `lessonMediaUrl(media.audio)`.
- Trang xem trước: `searchParams.source === "db"` → `"db"`, khác → null. `lesson === null` → `StateNotice` noAudio. **Không** dùng `LearnerPlayer`; dùng `LessonPlayer` không `onPosition`.
- Tab Audio (`src/app/admin/lessons/[slug]/audio/page.tsx`): thay `<audio controls … src={…audio.m4a?v=…} />` trong `LessonSection title={copy.player}` bằng `LessonPlayer` (segments từ `localSegments(audio.lines, speakers)`, `durationMs: audio.durationMs`); thêm `ButtonLink tone="mist" href={\`/admin/lessons/${slug}/preview\`}` chữ `playerCopy.preview.button` ngay dưới player. Trang hệ thống: thêm cùng nút với `?source=db` cạnh các hành động trạng thái (mọi trạng thái).
- **Test (`preview.test.ts`):** 4 tổ hợp `choosePreviewSource`; `localSegments` dùng tên, thiếu tên → `Người nói X`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → pass.
- **AC:** dùng chung trình phát, preview chỉ admin, đọc local và DB, preview không ghi tiến độ.

### Bước 6 — E2E + tài liệu

- [x] Xong
- **File:** `tests/e2e/e03-us04-player.spec.ts`, `tests/e2e/e03-us04-player-perf.spec.ts`, `docs/context/architecture.md`
- **`e03-us04-player.spec.ts`** (seed `standup-delay-b1` published; người học mới qua `loginWithCode`; viewport 375×800 cho phần đo nút):
  1. `/lesson/standup-delay-b1` → bấm **Bắt đầu** → URL `/learn`; bấm Phát → chờ `audio.paused === false`; chọn `0.75×` → `playbackRate === 0.75` và `preservesPitch === true`; nhấn `s` → `0.9`.
  2. Bấm "Câu sau" → "Câu 2/n"; nhấn `ArrowRight` → "Câu 3/n"; `ArrowLeft` → "Câu 2/n".
  3. Bấm "Lặp câu" (`aria-pressed=true`); `page.evaluate` đặt `currentTime` = `endMs` câu hiện tại − 0.2 s; sau 600 ms `currentTime*1000` nằm trong câu đó.
  4. A–B: ở câu 1 bấm A–B, sang câu 2 bấm "Chọn câu B" → nút chữ "A–B: câu 1–2".
  5. Tab tới nút Phát, nhấn Space → đang phát đổi đúng một lần.
  6. Mọi `button` trong `section[aria-label="Trình phát bài nghe"]` có `width ≥ 44` và `height ≥ 44` ở 375 px.
  7. Tiếp tục: chuyển tới câu 3, đợi 6 s khi phát (hoặc bấm Dừng), `page.reload()` → thấy "Tiếp tục từ câu 3" và "Câu 3/n"; đọc DB `lesson_progress.position_ms` > 0 (`withDb`).
  8. Admin (`runAdminRole("grant")`): mở `/admin/lessons/standup-delay-b1/preview` (bài chỉ có trong DB) → thấy banner, player phát; ghi lại `page.on("request")` → không có request tới `/api/progress` sau khi phát, dừng, chuyển câu, `page.goto("about:blank")`. Đặt bài về `draft` (`setLessonStatus`) → preview vẫn mở được; khôi phục `published` trong `finally`.
  9. Người học không phải admin mở `/admin/lessons/standup-delay-b1/preview` → không thấy player (bị chuyển hướng như các trang admin khác).
  10. `request.post("/api/progress")` (fixture `request` của page context) không có header Origin hợp lệ → 403; với Origin đúng và slug của bài `draft` → 404.
- **`e03-us04-player-perf.spec.ts`**: `test.skip(!process.env.PERF_BASE_URL)`, cùng profile 4G mục 2; mở `/lesson/standup-delay-b1/learn`, đợi 1000 ms, ghi `performance.now()` trong trang lúc click Phát và lúc sự kiện `playing` → chênh < 1000 ms; lặp 3 lần (tải lại trang), lấy trung vị.
- **architecture.md:** thêm dòng hiện trạng: `src/features/player/` (`LessonPlayer` dùng chung, logic thuần `controls.ts`), `/lesson/[slug]/learn`, `POST /api/progress` (Origin + phiên + RLS, `step='listen'`), `/admin/lessons/[slug]/preview` (local ưu tiên, `?source=db`, không ghi tiến độ).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → pass (e2e do điều phối viên chạy, mục 9).
- **AC:** tất cả.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| 6 tốc độ, giữ cao độ, phím S | unit + e2e | `controls.test.ts`, spec #1 | vòng tốc độ; `playbackRate`, `preservesPitch` |
| Câu trước/sau, lặp câu, A–B | unit + e2e | `controls.test.ts`, spec #2–4 | `segmentIndexAt`, `pressAB`, `loopRange`; quay về đầu câu |
| Phím Space ←/→ R S, bỏ qua ô nhập | unit + e2e | `controls.test.ts`, spec #2, #5 | `keyAction`; Space trên nút focus đổi một lần |
| Lưu 5 s và khi rời trang, tiếp tục đúng câu | e2e | spec #7 | reload thấy câu 3; DB > 0 |
| Preview không ghi tiến độ | e2e | spec #8 | 0 request `/api/progress` |
| < 1 s trên 4G | e2e perf | `e03-us04-player-perf.spec.ts` | trung vị < 1000 ms |
| Nút ≥ 44 px | e2e | spec #6 | đo bounding box |
| Preview chỉ admin, đọc local + DB | unit + e2e | `preview.test.ts`, spec #8–9 | nguồn; draft vẫn xem; người thường bị chặn |
| TT1: tự gọi API cho bài nháp, giá trị sai, origin lạ | unit + e2e | `route.test.ts`, spec #10 | 403/401/413/400/404 |
| TT2: Space khi focus nút | e2e | spec #5 | |
| TT3: lặp câu cuối, B trước A, đổi câu khi lặp | unit | `controls.test.ts` | |
| TT4: vị trí lưu vượt độ dài / rơi khoảng nghỉ | unit | `controls.test.ts` | `segmentIndexAt` kẹp |
| TT5: bài local thiếu audio | unit | `preview.test.ts` + kiểm tay | `lesson: null` → thông báo |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên): `npm run db:start && npm run db:reset`, rồi `npx playwright test tests/e2e/e03-us04-player.spec.ts` (dev :8050 theo `playwright.config.ts`; dev server cũ có thể phục vụ code cũ → khởi động lại trước), prod build `npm run build && APP_URL=http://localhost:8051 npx next start -p 8051` và `PERF_BASE_URL=http://localhost:8051 npx playwright test tests/e2e/e03-us04-player-perf.spec.ts`; kiểm UI bằng `ui-verifier` ở 375/768/1280.

## 10. Không được làm

- Không thêm thư viện, không migration, không sửa `preview-player.tsx`, không sửa route `/media/*` hay route file audio admin.
- Không đổi `step`, `listen_passes`, `completed_at` của dòng `lesson_progress` đã có.
- Không hiện chữ câu, bản dịch trong player.
- Không dùng server action để lưu tiến độ; không gửi `sendBeacon` bằng Blob JSON.
- Không thêm prop kiểu `isPreview`/`readOnly` vào `LessonPlayer`.

## 11. Câu hỏi còn mở

(không có)
