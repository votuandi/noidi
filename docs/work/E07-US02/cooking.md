---
id: E07-US02
status: implemented
implementer: codex
updated: 2026-12-26
pr: https://github.com/votuandi/noidi/pull/52
---

# Cooking · E07-US02 · Sổ từ và ôn tập ngắt quãng

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Thuật toán SM-2 rút gọn (`ease`, `interval_days`, `due_at`) cho 4 mức: Quên (`again`), Khó (`hard`), Nhớ (`good`), Dễ (`easy`).
- DAL `getVocabNotebook(user)` và `getDueVocabCount(user)` đọc `public.vocab_item` (cả từ lưu từ E03-US01 và E03-US05), fallback snapshot từ `lesson_content.payload` cho bản ghi cũ, lọc `lesson.status = 'published'` tường minh.
- API `POST /api/vocab/review` (tính SM-2 ở server) và `DELETE /api/vocab/[id]` (xóa từ của chính user).
- Trang `/vocab` (hỗ trợ `?mode=review`), thêm mục **Sổ từ** vào `AppNav` và bảo vệ `/vocab/:path*` trong `src/proxy.ts`.
- UI phiên ôn: mặt trước chỉ phát audio câu ngữ cảnh (không lộ chữ/nghĩa), mặt sau hiện từ + IPA + nghĩa + câu tô sáng từ + link bài + tùy chọn đọc to câu chấm phát âm (`PronunciationFeedback`) + 4 nút SM-2 kèm nhãn khoảng ôn tiếp theo; thẻ "Quên" quay lại sớm trong phiên.
- UI danh sách sổ từ: tìm kiếm (từ/nghĩa/câu), lọc theo bài, lọc trạng thái (Tất cả / Cần ôn / Đã lên lịch), phát nhanh audio câu, xóa từ.

**Không làm:**
- Không thêm migration DB mới (`public.vocab_item` đã có đủ cột và RLS).
- Không sửa trang Hôm nay `/today` (E02-US03) hay thêm màn hình Admin.
- Không thêm thư viện npm mới.

## 2. Chuẩn bị (điều phối viên làm trước)

Không cần gói npm, biến môi trường hay migration mới.

### Sự thật đã kiểm

- `public.vocab_item` (trong `db/migrations/20261107150000_baseline.sql` và `20261211140000_vocab_lookup.sql`) có đủ cột: `id`, `user_id`, `term`, `lesson_id`, `segment_id`, `ease` (`numeric(4,2) not null default 2.5 check (ease >= 1.3)`), `interval_days` (`integer not null default 0 check (interval_days >= 0)`), `due_at` (`timestamptz not null default now()`), `created_at`, `content_version`, `context_text`, `start_ms`, `end_ms`, `ipa`, `meaning_vi`, `meaning_source`. RLS `user_id = auth.uid()` và `grant all` cho `noidi_app` đã bật.
- `POST /api/speech-assess` chấp nhận `mode=repeat`, `persist=0`, `purpose=sentence`, `referenceText`, `level`, `locale=en-US`, `audio` (WAV 16 kHz mono) với Bearer token từ `POST /api/speech-token`, trả `{ result: AssessmentResult, ... }`.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/features/vocab/sm2.ts` | tạo | Thuật toán SM-2 rút gọn + định dạng khoảng ôn tiếng Việt | 1 |
| `src/features/vocab/sm2.test.ts` | tạo | Unit test SM-2 và biên `ease`/`interval_days`/`due_at` | 1 |
| `src/features/vocab/notebook-filter.ts` | tạo | Lọc/tìm kiếm sổ từ, tô sáng từ trong câu, sắp xếp hàng đợi phiên ôn | 1 |
| `src/features/vocab/notebook-filter.test.ts` | tạo | Unit test bộ lọc, tìm kiếm, hàng đợi "Quên" | 1 |
| `src/content/vocab.ts` | sửa | Thêm `vocabNotebookCopy` tiếng Việt đầy đủ cho Sổ từ & phiên ôn | 1 |
| `src/features/vocab/notebook-data.ts` | tạo | DAL server-only: `getVocabNotebook`, `getDueVocabCount` | 2 |
| `src/features/vocab/notebook-data.test.ts` | tạo | Unit test DAL (fallback legacy, lọc `published`, đếm due) | 2 |
| `src/app/api/vocab/review/route.ts` | tạo | `POST /api/vocab/review` tính SM-2 ở server và cập nhật DB | 3 |
| `src/app/api/vocab/review/route.test.ts` | tạo | Route test review (Origin, 401, 400, 404, 200, từ chối key thừa) | 3 |
| `src/app/api/vocab/[id]/route.ts` | tạo | `DELETE /api/vocab/[id]` xóa từ theo UUID của user | 3 |
| `src/app/api/vocab/[id]/route.test.ts` | tạo | Route test delete (Origin, 401, 400, 404, 204) | 3 |
| `src/content/progress.ts` | sửa | Thêm `vocab: "Sổ từ"` vào `appNavCopy` | 4 |
| `src/components/app/app-nav.tsx` | sửa | Thêm mục điều hướng `/vocab` ("Sổ từ") | 4 |
| `src/proxy.ts` | sửa | Thêm `"/vocab/:path*"` vào `config.matcher` | 4 |
| `src/features/vocab/components/vocab-speak-practice.tsx` | tạo | Khối tùy chọn đọc to câu chấm phát âm trên mặt sau thẻ | 5 |
| `src/features/vocab/components/vocab-review-session.tsx` | tạo | Phiên ôn tập audio-first, lật thẻ, 4 nút SM-2, tổng kết | 5 |
| `src/features/vocab/components/vocab-notebook.tsx` | tạo | Shell `/vocab`: tổng quan, tìm kiếm, lọc bài/trạng thái, danh sách, chuyển sang phiên ôn | 6 |
| `src/app/(app)/vocab/page.tsx` | tạo | Server page `/vocab` (hỗ trợ `?mode=review`) | 6 |
| `src/features/vocab/components/vocab-review-session.test.tsx` | tạo | Component test mặt trước không lộ chữ, lật thẻ, "Quên" quay lại sớm, chặn double-submit | 6 |

## 4. Dữ liệu

Dùng nguyên `public.vocab_item` (`src/lib/db/types.ts`). Kiểu dữ liệu view-model trong `src/features/vocab/notebook-types.ts` (hoặc export từ `notebook-filter.ts`):

```ts
export type Sm2Rating = "again" | "hard" | "good" | "easy";

export type VocabNotebookItem = {
  id: string;
  term: string;
  ipa: string | null;
  meaningVi: string | null;
  meaningSource: "approved" | "auto_dict" | "auto_ai" | null;
  contextText: string | null;
  startMs: number | null;
  endMs: number | null;
  lessonId: string | null;
  lessonSlug: string | null;
  lessonTitle: string | null;
  audioUrl: string | null;
  lessonDurationMs: number | null;
  ease: number;
  intervalDays: number;
  dueAt: string; // ISO string
  createdAt: string; // ISO string
};
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/vocab/review` | POST | Người học đã đăng nhập | JSON `{ id: string (UUID), rating: "again" \| "hard" \| "good" \| "easy" }` (tối đa 512 byte, đúng 2 key) | `200` `{ id, ease, intervalDays, dueAt }` (`Cache-Control: no-store`) | `403` sai Origin, `401` chưa đăng nhập, `413` body > 512B, `400` payload sai/thừa key, `404` không tìm thấy thẻ hoặc thuộc user khác, `500` lỗi DB |
| `/api/vocab/[id]` | DELETE | Người học đã đăng nhập | Path param `id` (UUID v4/chuẩn RFC 4122) | `204` (`Cache-Control: no-store`) | `403` sai Origin, `401` chưa đăng nhập, `400` UUID không hợp lệ, `404` không tìm thấy hoặc thuộc user khác, `500` lỗi DB |

## 6. UI spec

### Sổ từ — route `/vocab` (layout cha `src/app/(app)/layout.tsx`)

Wireframe (375 px — chế độ Danh sách):

```
┌─────────────────────────────────┐
│ Sổ từ                           │
│ Ôn từ đã lưu bằng cách nghe câu │
│                                 │
│ ┌─────────────────────────────┐ │
│ │ 12 từ cần ôn hôm nay        │ │
│ │ Tổng 28 từ đã lưu · <5 phút │ │
│ │ [     Ôn ngay (12 thẻ)    ] │ │
│ └─────────────────────────────┘ │
│                                 │
│ [ Tìm từ, nghĩa hoặc câu...   ] │
│ [ Tất cả bài học ▾ ]            │
│ [ Tất cả ] [ Cần ôn ] [ Đã nhớ ]│
│                                 │
│ ┌─────────────────────────────┐ │
│ │ deadline   /ˈded.laɪn/ [Cần ôn]│
│ │ hạn chót                      │
│ │ "We need to hit the deadline" │
│ │ Standup delay · [▶ Nghe] [🗑] │
│ └─────────────────────────────┘ │
└─────────────────────────────────┘
```

Wireframe (375 px — chế độ Phiên ôn `?mode=review`):

```
┌─────────────────────────────────┐
│ ← Quay lại sổ từ     Thẻ 1/12   │
│ ▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░ │
│                                 │
│ ┌─────────────────────────────┐ │
│ │  Nghe câu và tự nhớ nghĩa   │ │
│ │  (mặt trước — KHÔNG có chữ) │ │
│ │       [ ▶ Nghe câu ]        │ │
│ │       [ 0.8x ] [ 1x ]       │ │
│ │                             │ │
│ │   [   Lật thẻ xem nghĩa   ] │ │
│ └─────────────────────────────┘ │
└─────────────────────────────────┘
```

Mặt sau (khi đã lật): hiện `term` (`font-display text-3xl font-extrabold text-ink`, `lang="en"`), `ipa` (`font-mono text-sm text-ink-soft`), `meaningVi` (`text-lg font-semibold text-ink`), `contextText` (`text-base leading-relaxed text-ink`, `lang="en"`, từ khớp tô nền `bg-sun/60 rounded-md px-1`), nút nghe lại câu (`▶ Nghe lại`), link nhỏ mở bài học (`/lesson/<slug>/learn`), khối tùy chọn **Đọc to câu này** (mở ghi âm WAV → `PronunciationFeedback`), và lưới 2×2 (mobile) / 4 cột (`sm:grid-cols-4`) nút đánh giá:
- **Quên** (`border-bad/30 bg-bad/10 text-bad`, dòng phụ `10 phút`)
- **Khó** (`border-warn/30 bg-warn/10 text-warn`, dòng phụ dự đoán ví dụ `1 ngày`)
- **Nhớ** (`border-azure/30 bg-azure/10 text-azure`, dòng phụ dự đoán ví dụ `6 ngày`)
- **Dễ** (`border-good/30 bg-good/10 text-good`, dòng phụ dự đoán ví dụ `4 ngày`)

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Dùng `main.shell` có sẵn từ `(app)/layout.tsx`; nội dung chính `space-y-8`; thẻ phiên ôn giới hạn `mx-auto max-w-2xl` |
| Khoảng cách | Các khối `space-y-6 sm:space-y-8`; padding thẻ lớn `p-5 sm:p-8`, thẻ từ `p-5`; khoảng cách lưới `gap-3` hoặc `gap-4` |
| Màu | Nền thẻ tóm tắt `bg-mist`, viền `border border-ink/10`, nền thẻ từ/ôn `bg-white border border-ink/10`; badge Cần ôn `bg-tangerine/15 text-ink`, badge Đã lên lịch `bg-mist text-ink-soft`; chữ chính `text-ink`, chữ phụ `text-ink-soft` |
| Kiểu chữ | Tiêu đề trang `font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-ink`; tiêu đề khối `font-display text-2xl font-bold text-ink`; từ mặt sau `font-display text-3xl font-extrabold`; chú thích `text-sm text-ink-soft` |
| Bo góc, bóng | Thẻ lớn `rounded-3xl`, thẻ con/ô nhập `rounded-2xl`, nút `rounded-full` (`min-h-11` cho nút phụ, `min-h-13` cho nút chính `Button`) |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`), `ButtonLink` (`src/components/button-link.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), `PronunciationFeedback` (`src/features/scoring/components/pronunciation-feedback.tsx`), `useClipPlayer` (`src/features/vocab/use-clip-player.ts`), `createWavRecorder` (`src/features/scoring/recorder.ts`) |
| Trạng thái | Loading: skeleton `animate-pulse motion-reduce:animate-none rounded-3xl bg-mist`. Rỗng toàn sổ: thẻ `bg-mist rounded-3xl p-8` + CTA `ButtonLink` tới `/library`. Rỗng do lọc: chữ thông báo + nút "Xóa bộ lọc". Đang gửi SM-2/xóa: `disabled opacity-50 cursor-not-allowed`. Lỗi mạng/audio/micro: `StateNotice tone="error"` với nút thử lại |
| Responsive | 375: thanh lọc xếp dọc, nút SM-2 lưới 2×2, `AppNav` hiện `Sổ từ` gọn (`px-2 text-xs`); 768: thanh lọc 1 hàng (`md:flex-row`), nút SM-2 4 cột; 1280: danh sách thẻ 2 cột (`lg:grid-cols-2`) hoặc 1 cột thoáng `max-w-5xl` |
| Chuyển động | `motion/react` `AnimatePresence mode="wait"` khi chuyển mặt thẻ/đổi thẻ: `opacity` + `y: 8 -> 0`, `duration: 0.22`, easing `[0.22, 1, 0.36, 1]`; `useReducedMotion()` → chỉ đổi tức thì (`duration: 0`) |
| A11y | Nút icon có `aria-label`; mặt trước KHÔNG render `term`/`meaningVi`/`contextText` trong DOM hay `aria-label`; đoạn tiếng Anh có `lang="en"`; vùng chạm ≥ 44×44 px (`min-h-11 min-w-11`); nút SM-2 luôn có chữ + icon, không truyền đạt chỉ bằng màu |
| Chữ trên giao diện | Toàn bộ lưu trong `vocabNotebookCopy` tại `src/content/vocab.ts` (chi tiết ở Bước 1) |

## 7. Các bước thực hiện

### Bước 1 — Logic thuần SM-2, bộ lọc sổ từ và chuỗi giao diện

- [x] Xong
- **File:** `src/features/vocab/sm2.ts` (tạo), `src/features/vocab/sm2.test.ts` (tạo), `src/features/vocab/notebook-filter.ts` (tạo), `src/features/vocab/notebook-filter.test.ts` (tạo), `src/content/vocab.ts` (sửa)
- **Tạo ra:**
  - `sm2.ts`:
    - `export type Sm2Rating = "again" | "hard" | "good" | "easy";`
    - `export type Sm2State = { ease: number; intervalDays: number };`
    - `export type Sm2Result = { ease: number; intervalDays: number; dueAt: Date };`
    - `export const SM2_MIN_EASE = 1.3; export const SM2_MAX_EASE = 3.0; export const SM2_MAX_INTERVAL_DAYS = 365; export const SM2_AGAIN_DELAY_MS = 10 * 60 * 1000;`
    - `export function isSm2Rating(value: unknown): value is Sm2Rating`
    - `export function computeSm2Review(state: Sm2State, rating: Sm2Rating, now?: Date): Sm2Result`
    - `export function formatNextInterval(result: Sm2Result, now?: Date): string` (trả `"10 phút"` khi `intervalDays === 0`, `"1 ngày"` khi `1`, `"${n} ngày"` khi `> 1`)
    - `export function formatDueBadge(dueAtIso: string, now?: Date): { isDue: boolean; label: string }` (nếu `due <= now` → `{ isDue: true, label: "Cần ôn" }`; nếu `< 1 giờ` → `"Ôn sau N phút"`; `< 24 giờ` → `"Ôn sau N giờ"`; ngược lại `"Ôn sau N ngày"`)
  - `notebook-filter.ts`:
    - `export type VocabNotebookItem = { ... }` (như mục 4)
    - `export type VocabStatusFilter = "all" | "due" | "scheduled";`
    - `export const REVIEW_BATCH_LIMIT = 20;`
    - `export function filterNotebookItems(items: readonly VocabNotebookItem[], options: { query: string; lessonId: string; status: VocabStatusFilter; now?: Date }): VocabNotebookItem[]`
    - `export function buildDueQueue(items: readonly VocabNotebookItem[], now?: Date, limit?: number): VocabNotebookItem[]` (lọc `dueAt <= now`, sắp `dueAt asc, createdAt asc`, cắt tối đa `limit = REVIEW_BATCH_LIMIT`)
    - `export function requeueAgainCard<T extends { id: string }>(queue: readonly T[], currentIndex: number): T[]` (chèn lại thẻ hiện tại vào vị trí `min(queue.length, currentIndex + 3)` — hoặc cuối mảng nếu còn ít hơn 3 thẻ — để thẻ "Quên" quay lại sớm trong phiên)
    - `export function splitHighlightParts(sentence: string, term: string): Array<{ text: string; match: boolean }>` (tìm lần xuất hiện đầu tiên không phân biệt hoa thường, an toàn với ký tự regex)
  - `src/content/vocab.ts`: giữ nguyên `vocabCopy`, thêm `export const vocabNotebookCopy = { ... } as const` với đầy đủ chuỗi tiếng Việt (tiêu đề `"Sổ từ"`, phụ đề, tổng quan, nút `"Ôn ngay"`, tìm kiếm, lọc bài `"Tất cả bài học"`, lọc trạng thái, mặt trước `"Nghe câu ngữ cảnh và tự nhớ nghĩa"`, `"Nghe câu"`, `"Lật thẻ xem nghĩa"`, 4 mức `"Quên"`/`"Khó"`/`"Nhớ"`/`"Dễ"`, đọc to `"Đọc to câu này"`, tổng kết phiên, trạng thái rỗng, thông báo lỗi, xác nhận xóa).
- **Làm gì:**
  - Công thức `computeSm2Review`:
    - Chuẩn hóa `ease = Math.min(3.0, Math.max(1.3, Number.isFinite(state.ease) ? state.ease : 2.5))`, `prev = Math.max(0, Math.round(Number.isFinite(state.intervalDays) ? state.intervalDays : 0))`.
    - `again`: `ease = max(1.3, round2(ease - 0.2))`, `intervalDays = 0`, `dueAt = new Date(now.getTime() + 10 * 60 * 1000)`.
    - `hard`: `ease = max(1.3, round2(ease - 0.15))`, `intervalDays = prev === 0 ? 1 : min(365, max(1, Math.round(prev * 1.2)))`, `dueAt = addDays(now, intervalDays)`.
    - `good`: `ease = round2(ease)`, `intervalDays = prev === 0 ? 1 : prev === 1 ? 6 : min(365, Math.round(prev * ease))`, `dueAt = addDays(now, intervalDays)`.
    - `easy`: `ease = min(3.0, round2(ease + 0.15))`, `intervalDays = prev === 0 ? 4 : min(365, max(prev + 1, Math.round(prev * ease * 1.3)))`, `dueAt = addDays(now, intervalDays)`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/vocab/sm2.test.ts src/features/vocab/notebook-filter.test.ts` → mọi test pass.
- **AC:** AC1, AC3.

### Bước 2 — DAL server-only cho Sổ từ

- [x] Xong
- **File:** `src/features/vocab/notebook-data.ts` (tạo), `src/features/vocab/notebook-data.test.ts` (tạo)
- **Dùng:** `withUser`, `DbUser` (`@/lib/db`), `lessonMediaUrl` (`@/lib/storage/objects`), `vocabFromPayload` (`./cards`), `segmentsFromPayload` (`../player/controls`), `normalizeTermKey` (`./lookup`), `getActiveSpeechThresholds`, `isCefrLevel`, `resolveThresholdsForLevel` (`@/lib/scoring/thresholds`), `VocabNotebookItem` (`./notebook-filter`).
- **Tạo ra:**
  - `export type VocabNotebookData = { items: VocabNotebookItem[]; lessons: Array<{ id: string; slug: string; title: string }>; dueCount: number; learnerLevel: ThresholdLevelKey; speechThreshold: LevelThreshold };`
  - `export type VocabNotebookResult = { kind: "ok"; data: VocabNotebookData } | { kind: "error" };`
  - `export async function getVocabNotebook(user: DbUser, now?: Date): Promise<VocabNotebookResult>`
  - `export async function getDueVocabCount(user: DbUser, now?: Date): Promise<number>` (truy vấn gọn `select count(*)::int as count from public.vocab_item where user_id = $1 and due_at <= $2`, sẵn sàng cho E02-US03).
- **Làm gì:**
  - Trong `withUser(user, async (db) => ...)`, chạy song song (Promise.all):
    1. Truy vấn `vocab_item v` `left join public.lesson l on l.id = v.lesson_id and l.status = 'published'` `left join public.lesson_content lc on lc.lesson_id = l.id and lc.version = coalesce(v.content_version, l.published_version, l.version)` lọc `where v.user_id = $1 order by v.due_at asc, v.created_at desc`. (Bắt buộc lọc `l.status = 'published'` tường minh để admin không thấy bài nháp.)
    2. Truy vấn `profile.level` của user và `getActiveSpeechThresholds(db)` để lấy `learnerLevel` + `speechThreshold` cho `PronunciationFeedback`.
  - Chuyển đổi mỗi dòng sang `VocabNotebookItem`:
    - `ease`: `Number(row.ease)` (vì `pg` trả `numeric` dạng string).
    - `audioUrl`: đọc `lc.media?.audio` (fallback `l.media?.audio`), gọi `lessonMediaUrl()` trong `try/catch` (nếu lỗi → `null`).
    - Nếu thiếu `context_text` / `start_ms` / `end_ms` / `ipa` / `meaning_vi` (bản ghi cũ trước E03-US05), fallback tra trong `lc.payload` bằng `vocabFromPayload` (khớp `normalizeTermKey`) và `segmentsFromPayload` (khớp `segment_id`).
    - Gom danh sách `lessons` duy nhất (sắp theo tên bài tiếng Việt `localeCompare("vi")`) cho bộ lọc bài học.
- **Skill:** `react-best-practices`: `async-parallel`, `server-serialization` (không gửi `payload` thô xuống client).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/vocab/notebook-data.test.ts` → mọi test pass.
- **AC:** AC2, AC3, AC4 + Trọng tâm review (admin không thấy draft, bản ghi cũ fallback an toàn).

### Bước 3 — API `POST /api/vocab/review` và `DELETE /api/vocab/[id]`

- [x] Xong
- **File:** `src/app/api/vocab/review/route.ts` (tạo), `src/app/api/vocab/review/route.test.ts` (tạo), `src/app/api/vocab/[id]/route.ts` (tạo), `src/app/api/vocab/[id]/route.test.ts` (tạo)
- **Dùng:** `resolveAppOrigin` (`@/lib/auth/origin`), `getCurrentUser` (`@/lib/auth/session`), `withUser` (`@/lib/db`), `readLimited` (`@/lib/http/read-limited`), `computeSm2Review`, `isSm2Rating` (`@/features/vocab/sm2`).
- **Làm gì:**
  - `POST /api/vocab/review`:
    - Kiểm `origin === resolveAppOrigin(...)` → sai trả `403`.
    - Kiểm `getCurrentUser()` → null trả `401`.
    - `readLimited(request, 512)` → null trả `413`.
    - Parse JSON nghiêm ngặt: chỉ chấp nhận đúng 2 key (`id`, `rating`), `id` khớp UUID `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`, `isSm2Rating(rating)` → sai trả `400`. (Chặn client gửi kèm `ease`/`intervalDays`/`dueAt`.)
    - Trong `withUser`: `select id, ease, interval_days from public.vocab_item where id = $1 and user_id = $2`. Không có → `404`.
    - Gọi `computeSm2Review({ ease: Number(row.ease), intervalDays: row.interval_days }, rating)`.
    - `update public.vocab_item set ease = $1, interval_days = $2, due_at = $3 where id = $4 and user_id = $5 returning id, ease, interval_days, due_at`.
    - Trả JSON `200` `{ id, ease: Number(updated.ease), intervalDays: updated.interval_days, dueAt: new Date(updated.due_at).toISOString() }` với `Cache-Control: no-store`.
  - `DELETE /api/vocab/[id]`:
    - Chú ý Next.js 16: `context: { params: Promise<{ id: string }> }` → `const { id } = await context.params`.
    - Kiểm Origin (`403`), session (`401`), UUID regex (`400`).
    - Trong `withUser`: `delete from public.vocab_item where id = $1 and user_id = $2 returning id`. Không xóa được dòng nào → `404`, ngược lại `204` (`Cache-Control: no-store`).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/api/vocab/review/route.test.ts src/app/api/vocab/[id]/route.test.ts` → mọi test pass.
- **AC:** AC1, AC3 + Trọng tâm review (cô lập user, chặn payload giả SM-2).

### Bước 4 — Gắn Sổ từ vào điều hướng và proxy

- [x] Xong
- **File:** `src/content/progress.ts` (sửa), `src/components/app/app-nav.tsx` (sửa), `src/proxy.ts` (sửa)
- **Code hiện tại liên quan:**
  - `src/content/progress.ts`: `appNavCopy` hiện có `library`, `progress`, `commute`, `commuteShort`. Thêm `vocab: "Sổ từ"`.
  - `src/components/app/app-nav.tsx`: thêm `{ href: "/vocab", label: appNavCopy.vocab, shortLabel: appNavCopy.vocab }` vào `NAV_ITEMS` (giữa `library` và `progress`). Giữ `px-2 sm:px-3.5` để 4 mục vừa gọn ở 375 px không tràn ngang.
  - `src/proxy.ts`: thêm `"/vocab/:path*"` vào `config.matcher`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → pass.
- **AC:** User journey (vào Sổ từ từ điều hướng chính).

### Bước 5 — Component phiên ôn tập và khối đọc to chấm phát âm

- [x] Xong
- **File:** `src/features/vocab/components/vocab-speak-practice.tsx` (tạo), `src/features/vocab/components/vocab-review-session.tsx` (tạo)
- **Dùng:** `createWavRecorder` (`@/features/scoring/recorder`), `PronunciationFeedback` (`@/features/scoring/components/pronunciation-feedback`), `useClipPlayer` (`../use-clip-player`), `clipRange` (`../cards`), `computeSm2Review`, `formatNextInterval` (`../sm2`), `requeueAgainCard`, `splitHighlightParts` (`../notebook-filter`), `vocabNotebookCopy` (`@/content/vocab`), `Button` (`@/components/ui/button`), `StateNotice` (`@/features/admin/components/state-notice`).
- **Làm gì:**
  - `VocabSpeakPractice`: props `{ sentence: string; learnerLevel: ThresholdLevelKey; speechThreshold: LevelThreshold; referenceAudioUrl: string | null }`.
    - Mặc định thu gọn thành nút phụ `"Đọc to câu này"` (icon `Mic`). Bấm mở ra → nút `"Bắt đầu ghi âm"` / `"Dừng và chấm"` (khi đang ghi có chỉ báo `animate-ring` + `motion-reduce:animate-none`), tự xin quyền mic qua `createWavRecorder()`.
    - Khi dừng: lấy token từ `POST /api/speech-token`, gửi `FormData` (`audio`, `referenceText`, `mode="repeat"`, `persist="0"`, `purpose="sentence"`, `level=learnerLevel`, `locale="en-US"`) tới `POST /api/speech-assess`, hiển thị `PronunciationFeedback` kèm `userAudioUrl` (nhớ `URL.revokeObjectURL` khi unmount/đổi câu).
    - Lỗi mic hoặc API → `StateNotice tone="error"` với nút thử lại; không chặn người dùng chấm điểm SM-2.
  - `VocabReviewSession`: props `{ initialQueue: VocabNotebookItem[]; totalDueCount: number; learnerLevel: ThresholdLevelKey; speechThreshold: LevelThreshold; onCardReviewed: (updated: { id: string; ease: number; intervalDays: number; dueAt: string }) => void; onExit: () => void; onStartNextBatch?: () => void }`.
    - Dùng 1 `<audio ref={audioRef} src={current.audioUrl ?? undefined} preload="metadata" />` + `useClipPlayer(audioRef)`. Khi đổi thẻ gọi `stop()`.
    - **Mặt trước** (`!flipped`): KHÔNG render `term`, `ipa`, `meaningVi`, `contextText` ở bất kỳ đâu trong DOM. Hiện hướng dẫn `"Nghe câu ngữ cảnh và tự nhớ nghĩa"`, nút lớn `"Nghe câu"` / `"Dừng"` (gọi `play(current.id, clipRange({ startMs, endMs }, durationMs))`), chuyển tốc độ `0.8x` / `1x`, tên bài học (nếu có), thông báo nếu thiếu audio, và nút chính `"Lật thẻ xem nghĩa"`.
    - **Mặt sau** (`flipped`): hiện `term` (`lang="en"`), `ipa`, `meaningVi`, câu `contextText` (`lang="en"`) tô sáng bằng `splitHighlightParts`, nút `"Nghe lại câu"`, link nhỏ tới `/lesson/${current.lessonSlug}/learn` (nếu có), `<VocabSpeakPractice ... />` (nếu có `contextText`), và 4 nút SM-2 (**Quên**, **Khó**, **Nhớ**, **Dễ**) kèm nhãn dự đoán từ `formatNextInterval(computeSm2Review(...))`.
    - Khi bấm mức SM-2: khóa 4 nút (`submitting` state + `useRef` guard chống double-submit), gọi `POST /api/vocab/review`. Thành công → gọi `onCardReviewed`, nếu `rating === "again"` gọi `requeueAgainCard` để thẻ quay lại sớm trong phiên; tăng `currentIndex`, đặt `flipped = false`. Lỗi → hiện `StateNotice tone="error"`, mở khóa nút để thử lại.
    - Phím tắt (bỏ qua khi focus ở `input`/`textarea`/`select`): `r` phát/dừng audio, `Enter` lật thẻ khi chưa lật, `1`/`2`/`3`/`4` chọn Quên/Khó/Nhớ/Dễ khi đã lật.
    - Xong hàng đợi → màn hình tổng kết: số lượt ôn, tỷ lệ nhớ (% lần đầu đánh giá Nhớ/Dễ), nút `"Quay lại sổ từ"` và (nếu còn thẻ đến hạn ngoài lượt 20 thẻ) `"Ôn tiếp lượt kế"`.
- **Skill:** `react-best-practices`: `rerender-functional-setstate`, `rerender-derived-state-no-effect`, `client-event-listeners`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → pass.
- **AC:** AC1, AC2, Kỳ vọng ("Quên" quay lại sớm, tùy chọn đọc to chấm phát âm).

### Bước 6 — Trang `/vocab`, danh sách sổ từ và component test

- [x] Xong
- **File:** `src/features/vocab/components/vocab-notebook.tsx` (tạo), `src/app/(app)/vocab/page.tsx` (tạo), `src/features/vocab/components/vocab-review-session.test.tsx` (tạo)
- **Dùng:** `getVocabNotebook` (`@/features/vocab/notebook-data`), `requireUser` (`@/lib/auth/session`), `filterNotebookItems`, `buildDueQueue` (`../notebook-filter`), `formatDueBadge` (`../sm2`), `VocabReviewSession` (`./vocab-review-session`), `useClipPlayer` (`../use-clip-player`), `clipRange` (`../cards`).
- **Làm gì:**
  - `src/app/(app)/vocab/page.tsx`: Server Component bọc `<Suspense fallback={<VocabSkeleton />}>` giống `src/app/(app)/progress/page.tsx`; đọc `searchParams` (`mode === "review"` → `initialMode="review"`), gọi `requireUser("/vocab")` và `getVocabNotebook(user)`. Lỗi → `StateNotice tone="error"` với nút thử lại.
  - `VocabNotebook` (`"use client"`):
    - Quản lý state `items` (cập nhật ngay khi ôn xong thẻ hoặc xóa thẻ), `mode` (`"list"` | `"review"`), `query`, `lessonId` (`"all"` mặc định), `statusFilter` (`"all"` | `"due"` | `"scheduled"`), `deletingId`, `deleteError`.
    - Thẻ tổng quan trên cùng (`bg-mist rounded-3xl p-6 sm:p-8`): số từ cần ôn hôm nay, tổng số từ đã lưu, nút `Button tone="blue"` `"Ôn ngay (N thẻ)"` (khi `dueCount > 0`; khi `dueCount === 0` hiện chữ `"Hôm nay bạn đã ôn hết!"`).
    - Thanh tìm kiếm (`type="search"`, `aria-label`), `<select>` lọc theo bài học, nhóm nút lọc trạng thái (`Tất cả`, `Cần ôn`, `Đã lên lịch`).
    - Danh sách thẻ từ: mỗi thẻ hiện `term` (`lang="en"`), `ipa`, badge trạng thái (`formatDueBadge`), `meaningVi`, `contextText` tô sáng từ (`lang="en"`), tên bài học, nút phát audio câu ngữ cảnh (dùng 1 `<audio>` chung, chỉ nạp URL khi người dùng bấm phát), và nút xóa (`DELETE /api/vocab/[id]`, vô hiệu khi đang xóa, xóa khỏi state khi `204`, hiện lỗi nếu thất bại).
  - `vocab-review-session.test.tsx`: test bằng Vitest + Testing Library:
    1. Mặt trước không render `term`, `meaningVi`, `contextText` trong DOM trước khi bấm `"Lật thẻ xem nghĩa"`.
    2. Sau khi lật hiện đủ `term`, `ipa`, `meaningVi`, `contextText` và 4 nút Quên/Khó/Nhớ/Dễ.
    3. Bấm `"Quên"` gọi `POST /api/vocab/review` với `{ id, rating: "again" }` và xếp lại thẻ đó để quay lại sớm hơn trong phiên.
    4. Bấm liên tiếp 2 lần nút `"Nhớ"` khi fetch đang pending chỉ gửi 1 request (chống double-submit).
    5. Thẻ thiếu audio (`audioUrl: null`) vẫn không crash, hiện thông báo thiếu audio và cho phép lật thẻ + đánh giá.
- **Skill:** `react-best-practices`: `async-suspense-boundaries`, `rerender-derived-state-no-effect`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/vocab/components/vocab-review-session.test.tsx` → mọi test pass.
- **AC:** AC2, AC3, AC4 + Trọng tâm review.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1 · SM-2 rút gọn (`ease`, `interval_days`, `due_at`) | unit | `src/features/vocab/sm2.test.ts` | 4 mức again/hard/good/easy từ thẻ mới & thẻ đã ôn; kẹp `ease` `[1.3, 3.0]` và `interval_days` `[0, 365]`; `again` → 10 phút |
| AC1 · Lưu SM-2 qua API & chặn payload giả | unit | `src/app/api/vocab/review/route.test.ts` | Origin sai `403`, chưa đăng nhập `401`, body thừa `ease`/`dueAt` `400`, thẻ user khác `404`, hợp lệ `200` cập nhật DB |
| AC2 · Mặt trước chỉ có audio, không lộ chữ/nghĩa | unit | `src/features/vocab/components/vocab-review-session.test.tsx` | Khẳng định `queryByText(term)` và `queryByText(meaningVi)` là `null` trước khi lật; hiện đầy đủ sau khi lật |
| AC3 · Tìm kiếm, lọc theo bài, xóa từ | unit | `src/features/vocab/notebook-filter.test.ts`, `src/app/api/vocab/[id]/route.test.ts` | Lọc query không phân biệt hoa thường (từ/nghĩa/câu), lọc `lessonId`, lọc trạng thái; `DELETE` trả `204`/`404`/`400`/`401`/`403` |
| AC4 · Từ E03-US01 & E03-US05 + fallback bản ghi cũ + admin không thấy draft | unit | `src/features/vocab/notebook-data.test.ts` | Đọc cả `approved`/`auto_dict`/`auto_ai`; fallback payload khi snapshot null; SQL có `l.status = 'published'`; `getDueVocabCount` |
| Kỳ vọng · "Quên" quay lại sớm, chống double-submit, thiếu audio không crash | unit | `src/features/vocab/notebook-filter.test.ts`, `src/features/vocab/components/vocab-review-session.test.tsx` | `requeueAgainCard`, bấm Quên thấy thẻ xuất hiện lại, double-click chỉ 1 fetch, `audioUrl: null` an toàn |
| UI & responsive 375 / 768 / 1280 px | Playwright | Pha 3b (`ui-verifier`) | Kiểm tra `/vocab` và `/vocab?mode=review`, chụp 3 viewport, kiểm tra console không lỗi |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

(Gồm lint, typecheck, unit test, schema, pipeline, build.)

## 10. Không được làm

- Không tạo hoặc sửa file trong `db/migrations/`.
- Không thêm thư viện vào `package.json`.
- Không sửa các file unrelated đang dirty ở working tree (`.agents/plugins/noidi/scripts/safety-guard.*`, `.claude/settings.json`).
- Không hiển thị chữ tiếng Anh hay nghĩa tiếng Việt ở mặt trước thẻ ôn trước khi người học lật thẻ.
- Không nhận `ease`, `interval_days`, `due_at` từ client trong `POST /api/vocab/review`.
- Không commit hay push trong Pha 3 (điều phối viên commit ở Pha 4).

## 11. Câu hỏi còn mở

(không có)
