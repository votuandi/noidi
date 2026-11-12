---
id: E03-US01
status: implemented
implementer: codex
updated: 2026-11-08
pr: https://github.com/votuandi/noidi/pull/23
---

# Cooking · E03-US01 · Học từ khó trước khi nghe

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** bước **Từ vựng** trước phần nghe ở `/lesson/[slug]/learn` (người học) và `/admin/lessons/[slug]/preview` (admin, không lưu); thẻ lần lượt, nghe từ ±150 ms bằng audio riêng, nghe cả câu, ký hiệu đọc gần đúng tính lúc hiển thị; **Đã biết** → `localStorage`; **Lưu vào sổ từ** → `POST /api/vocab` → `vocab_item`; migration chống trùng; sửa 4 spec e2e cũ cho bước mới.

**Không làm:** trang sổ từ/SRS; lưu từ khi chạm phụ đề; sửa `lesson.schema.json`, pipeline Python, tab Chú thích; ghi `lesson_progress.step = 'vocab'`; đồng bộ "Đã biết" giữa thiết bị.

## 2. Chuẩn bị

Không có gói mới, không biến môi trường mới. Migration + pgTAP + e2e cần Docker: người implement viết code, ghi "chưa xác minh được"; điều phối viên chạy mục 9.

Sự thật đã kiểm:

- `vocab_item` (`db/migrations/20261107150000_baseline.sql:284`): `id, user_id, term (char_length > 0), lesson_id (nullable), segment_id (^s[1-9][0-9]*$), ease, interval_days, due_at, created_at`; RLS chủ nhân đủ 4 thao tác, GRANT cho `noidi_app` đã có (dòng 646). Chưa có ràng buộc duy nhất. `db/tests/02_user_data.test.sql` chèn `vocab_item` với `lesson_id` null — unique với null vẫn cho trùng (NULL khác nhau), không vỡ test cũ.
- Bài seed `standup-delay-b1` v1 có 6 vocab, thứ tự `startMs` tăng: `finished` s1 865–1300, `extra days` s2 4221–5171, `failing checks` s3, `review` s4, `deliver` s5, `update` s6.
- Catalog analytics đã có `step_completed{lesson_slug, lesson_version, step:'vocab', active_ms}` và `vocab_saved{lesson_slug, lesson_version, source:'pre_listen'}` (`src/lib/analytics/catalog.ts`); gọi bằng `track(name, props)` (`src/lib/analytics/track.ts:45`); đếm thời gian bằng `createActiveTimer()` (`src/lib/analytics/active-timer.ts`).
- Spec e2e đang vào thẳng `/learn` như người mới: `tests/e2e/e03-us04-player.spec.ts`, `e03-us04-player-perf.spec.ts`, `e03-us03-captions.spec.ts`, `e05-us01-mic-check.spec.ts` — sau story phải bấm **Bỏ qua** trước.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261108150000_vocab_item_unique.sql` | tạo | unique + giới hạn độ dài term | 1 |
| `db/tests/10_vocab_item.test.sql` | tạo | pgTAP | 1 |
| `src/features/vocab/cards.ts` (+ `.test.ts`) | tạo | kiểu thẻ, đọc payload, sắp, khoảng phát, ký hiệu đọc | 2 |
| `src/features/vocab/known-storage.ts` (+ `.test.ts`) | tạo | Đã biết trong localStorage | 2 |
| `src/features/vocab/save.ts` (+ `.test.ts`) | tạo | `parseVocabBody` | 3 |
| `src/lib/http/read-limited.ts` | tạo | tách `readLimited` từ route progress | 3 |
| `src/app/api/progress/route.ts` | sửa | import `readLimited` | 3 |
| `src/app/api/vocab/route.ts` (+ `route.test.ts`) | tạo | lưu/bỏ lưu | 3 |
| `src/features/player/data.ts` | sửa | trả `vocab`, `savedTerms`, `hasProgress` | 4 |
| `src/features/admin/annotation-state.ts` (+ test) | sửa | `annotatedVocab` | 4 |
| `src/features/admin/data.ts` | sửa | `getPreviewLesson` trả `vocab` | 4 |
| `src/content/vocab.ts` | tạo | chuỗi giao diện | 5 |
| `src/features/vocab/use-clip-player.ts` | tạo | phát một khoảng audio | 5 |
| `src/features/vocab/components/vocab-step.tsx`, `vocab-card.tsx`, `lesson-steps.tsx` | tạo | UI | 5 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | gắn `LessonSteps` | 6 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | sửa | gắn `LessonSteps` mode preview | 6 |
| `tests/e2e/e03-us01-vocab.spec.ts` | tạo | e2e | 7 |
| 4 spec e2e ở mục 2 | sửa | bấm Bỏ qua | 7 |
| `docs/context/architecture.md` | sửa | một gạch đầu dòng về bước Từ vựng + `/api/vocab` | 7 |

## 4. Dữ liệu

```sql
-- db/migrations/20261108150000_vocab_item_unique.sql
alter table public.vocab_item add constraint vocab_item_term_length check (char_length(term) <= 60);
alter table public.vocab_item add constraint vocab_item_user_lesson_term_key unique (user_id, lesson_id, term);
```

Không bảng mới, RLS/GRANT giữ nguyên. Kiểu: `VocabCard` ở bước 2.

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/vocab` | POST | người học đã đăng nhập (`VocabStep` mode learner) | JSON đúng 4 khóa `{slug, version, term, saved}`; `version` số nguyên ≥ 1; `term` chuỗi 1–60 ký tự sau `trim`, không ký tự điều khiển; `saved` boolean | 204, `Cache-Control: no-store`, body rỗng | 403 Origin sai (trước khi đọc phiên) · 401 chưa đăng nhập · 413 > 1024 byte · 400 body sai · 404 slug sai định dạng / bài không `published` / không có `lesson_content` của (bài, version) / term không nằm trong `vocab` của payload đó · 500 lỗi DB, body rỗng |

`saved: true` → `insert into public.vocab_item (user_id, term, lesson_id, segment_id) values ($1, $2, $3, $4) on conflict (user_id, lesson_id, term) do nothing` (segment_id lấy từ mục vocab khớp). `saved: false` → `delete from public.vocab_item where user_id = $1 and lesson_id = $2 and term = $3`. Mọi truy vấn trong `withUser(user, …)`; khớp term chính xác (phân biệt hoa thường) với `vocabFromPayload(payload)`.

## 6. UI spec

### Bước Từ vựng — `/lesson/[slug]/learn` và `/admin/lessons/[slug]/preview`

Đặt ngay dưới tiêu đề bài (thay chỗ player khi đang ở bước này). Wireframe 375 px:

```
┌ section bg-mist rounded-3xl p-5 ───────┐
│ Từ vựng trước khi nghe          (h2)   │
│ Khoảng 2–3 phút · 6 từ                 │
│ [ Bỏ qua ]  (full width ở 375)         │
│ (preview) ● Xem trước — đánh dấu …     │
│ ┌ article bg-white rounded-2xl p-5 ──┐ │
│ │ Thẻ 1/6                            │ │
│ │ extra days        (term, display)  │ │
│ │ /ˈekstrə ˈdeɪz/                    │ │
│ │ [Nghe như: extra‿days]   (chip)    │ │
│ │ những ngày thêm                    │ │
│ │ ┌ bg-mist rounded-2xl p-4 ────────┐│ │
│ │ │ We need two [extra days] for …  ││ │
│ │ │ Trong câu: want to → wanna      ││ │
│ │ │ Chúng tôi cần thêm hai ngày …   ││ │
│ │ └─────────────────────────────────┘│ │
│ │ [▶ Nghe từ]   [♫ Nghe cả câu]      │ │
│ │ [✓ Đã biết]   [🔖 Lưu vào sổ từ]   │ │
│ └────────────────────────────────────┘ │
│ [‹ Trước]              [Tiếp ›]        │
└────────────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Container | `section` `aria-labelledby` → h2; `flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8`; nằm trong cột `max-w-3xl` có sẵn của trang |
| Đầu bước | h2 `font-display text-2xl font-bold text-ink`, `tabIndex={-1}` (nhận focus khi chuyển bước); mô tả `text-sm text-ink-soft`; khối đầu `flex flex-col gap-3 md:flex-row md:items-start md:justify-between`; nút **Bỏ qua** `Button` tone `outlineInk`, `w-full md:w-auto` |
| Nhãn preview | chỉ mode preview: `p` `inline-flex w-fit items-center gap-2 rounded-full bg-sun/40 px-3 py-1 text-sm font-semibold text-ink`, icon `Eye` `size-4` |
| Thẻ | `article` `flex flex-col gap-4 rounded-2xl bg-white p-5 shadow sm:p-6`; đếm thẻ `p` `text-sm font-semibold text-ink-soft`, `aria-live="polite"` |
| Term | `p lang="en"` `font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl`; IPA `p` `text-lg text-ink-soft` dạng `/…/` |
| Chip đọc gần đúng | chỉ khi `cardHint` khác null: `p` `w-fit rounded-full bg-sun/60 px-3 py-1 text-sm font-semibold text-ink`, chữ `Nghe như: <hint>` (hint `lang="en"`) |
| Nghĩa | `p` `text-lg text-ink` |
| Câu ví dụ | khối `rounded-2xl bg-mist p-4 flex flex-col gap-2`; câu `p lang="en" text-base leading-relaxed text-ink`: các từ trong khoảng term bọc `mark` `rounded-md bg-sun/60 px-0.5 text-ink`; từ `weak` `text-ink-soft`; từ `linkNext` có `‿` nối liền sau; dòng `Trong câu: <cụm> → <hint>` (mỗi reduction của câu một dòng) `text-sm text-ink-soft`; bản dịch câu (nếu `vi` khác null) `p text-sm text-ink-soft` |
| Nút nghe | lưới `grid grid-cols-1 gap-3 sm:grid-cols-2`; **Nghe từ** `Button` tone `blue` icon `Volume2`; **Nghe cả câu** tone `mist` icon `AudioLines`; icon `size-5 aria-hidden`; khi đang phát đúng nút đó: chữ **Dừng** icon `Square`, bấm lại thì dừng. Thiếu `startMs/endMs` (chỉ preview local): **Nghe từ** disabled + `p text-sm text-ink-soft` "Chưa có thời gian của từ — chạy lại Chú thích." |
| Nút đánh dấu | lưới `grid grid-cols-1 gap-3 sm:grid-cols-2`; toggle `aria-pressed`; chưa bật tone `outlineInk`, đã bật tone `ink`. **Đã biết** icon `Check`. **Lưu vào sổ từ** icon `Bookmark`; đã lưu chữ **Đã lưu vào sổ** icon `BookmarkCheck`; đang gửi `disabled` + `aria-busy="true"` |
| Lỗi | `p role="alert" text-sm font-semibold text-bad` kèm icon `CircleAlert`: lưu lỗi "Chưa lưu được. Thử lại." (trạng thái nút hoàn lại); audio lỗi "Không phát được audio. Thử lại." |
| Điều hướng | `nav aria-label="Chuyển thẻ"` `flex items-center justify-between gap-3`; **Trước** tone `mist` icon `ChevronLeft`, disabled ở thẻ 1; **Tiếp** tone `blue` icon `ChevronRight` (bên phải chữ); ở thẻ cuối thay **Tiếp** bằng **Bắt đầu nghe** tone `orange` |
| Phím | `section onKeyDown`: `ArrowLeft`/`ArrowRight` (không kèm Ctrl/Meta/Alt) chuyển thẻ; không bắt phím khác |
| Chuyển động | đổi thẻ: `AnimatePresence mode="wait"`, `opacity 0→1`, `x 16→0` (lùi: `−16→0`), 0.25 s, ease `[0.22, 1, 0.36, 1]`; `useReducedMotion()` → không dịch `x`, `duration: 0` |
| Responsive | 375: như wireframe; 768: đầu bước một hàng, Bỏ qua tự rộng; 1280: giống 768 (cột `max-w-3xl`) |
| A11y | mọi nút là `button` thật, vùng chạm ≥ 52 px (`Button` có sẵn); thứ tự tab: Bỏ qua → nút nghe → đánh dấu → Trước/Tiếp; đổi thẻ không tự chuyển focus; sau Bỏ qua/Bắt đầu nghe focus vào khối nghe; trạng thái không chỉ bằng màu (chữ + icon đổi) |

### Bước nghe

Khối nghe là `div tabIndex={-1} aria-label="Phần nghe" className="flex flex-col gap-6 outline-none"` chứa nội dung cũ (player + shadowing). Có vocab (`cards.length > 0`) → đầu khối một `Button` tone `mist` icon `BookOpen` chữ **Xem lại từ vựng**, `w-full sm:w-auto`, bấm thì về bước Từ vựng ở thẻ 1. Không có vocab → không có bước Từ vựng, không có nút.

### Chữ trên giao diện — `src/content/vocab.ts`

```ts
export const vocabCopy = {
  title: "Từ vựng trước khi nghe", intro: (n: number) => `Khoảng 2–3 phút · ${n} từ`, skip: "Bỏ qua",
  counter: (i: number, n: number) => `Thẻ ${i}/${n}`, soundsLike: "Nghe như", inSentence: "Trong câu",
  playWord: "Nghe từ", playSentence: "Nghe cả câu", stop: "Dừng", known: "Đã biết",
  save: "Lưu vào sổ từ", saved: "Đã lưu vào sổ", saveError: "Chưa lưu được. Thử lại.",
  audioError: "Không phát được audio. Thử lại.", noTiming: "Chưa có thời gian của từ — chạy lại Chú thích.",
  prev: "Trước", next: "Tiếp", start: "Bắt đầu nghe", nav: "Chuyển thẻ",
  previewNote: "Xem trước — đánh dấu không được lưu", review: "Xem lại từ vựng", listenRegion: "Phần nghe",
} as const;
```

## 7. Các bước thực hiện

### Bước 1 — Migration + pgTAP

- [ ] Xong
- **File:** migration ở mục 4; `db/tests/10_vocab_item.test.sql` theo kiểu `db/tests/02_user_data.test.sql` (`begin; select plan(N); … rollback;`).
- **Ca:** có constraint `vocab_item_user_lesson_term_key`; chèn trùng (cùng user, lesson `standup-delay-b1`, term) → `throws_ok` 23505; term 61 ký tự → 23514; lesson null trùng term vẫn chèn được; với `set local role noidi_app; set local app.user_id = A`: không thấy/không xóa được dòng của B (`is` đếm 0, delete ảnh hưởng 0 dòng).
- **Kiểm tra xong bước:** chưa xác minh được trong sandbox (cần Docker) — điều phối viên chạy mục 9.

### Bước 2 — Logic thuần

- [x] Xong
- **File:** `src/features/vocab/cards.ts`, `src/features/vocab/known-storage.ts` + test cạnh file.
- **Tạo ra:**
  - `export type VocabCard = { term: string; ipa: string; vi: string; segmentId: string; startMs: number | null; endMs: number | null }`
  - `export function vocabFromPayload(payload: unknown): VocabCard[]` — đọc `payload.vocab`; bỏ qua mục sai kiểu (term/ipa/vi/segmentId chuỗi không rỗng, term ≤ 60, `startMs/endMs` số nguyên an toàn ≥ 0 và `endMs > startMs`); không mảng → `[]`. Không sắp.
  - `export function sortCards(cards: VocabCard[], segmentIds: string[]): VocabCard[]` — bản sao; có thời gian trước, theo `startMs` tăng; hòa → vị trí segment trong `segmentIds`; thiếu thời gian xếp cuối theo vị trí segment; ổn định theo thứ tự gốc.
  - `export const PAD_MS = 150`; `export function clipRange(range: { startMs: number; endMs: number }, durationMs: number, padMs = PAD_MS): { startMs: number; endMs: number }` — `max(0, start − pad)`, `min(durationMs, end + pad)`.
  - `export const REDUCTIONS: readonly { words: readonly string[]; hint: string }[]` — đúng bảng: want to→wanna, going to→gonna, got to→gotta, have to→hafta, has to→hasta, kind of→kinda, sort of→sorta, out of→outta, a lot of→a lotta, let me→lemme, give me→gimme, don't know→dunno, got you→gotcha, did you→didja, don't you→doncha, would you→wouldja, could you→couldja.
  - `export type SoundHint = { from: number; to: number; text: string; hint: string; kind: "reduction" | "linking" }` (`from/to` chỉ số từ, bao gồm `to`; `text` là các từ gốc nối bằng dấu cách, bỏ dấu câu đầu/cuối).
  - `export function soundHints(words: readonly { t: string; linkNext: boolean }[]): SoundHint[]` — chuẩn hóa từ: chữ thường, `’`→`'`, bỏ dấu câu đầu/cuối. Quét trái → phải: khớp REDUCTIONS dài nhất trước, không chồng nhau. Sau đó mỗi chuỗi liên tiếp `words[i].linkNext === true` (từ `i` tới từ kế tiếp cuối chuỗi) không chồng reduction → `kind: "linking"`, `hint` = các từ nối bằng `‿`. Sắp theo `from`.
  - `export function termSpan(term: string, words: readonly { t: string; s: number }[], startMs: number | null): { from: number; to: number } | null` — khớp chuỗi từ chuẩn hóa của term trong câu; nhiều chỗ khớp → chỗ có `words[from].s` gần `startMs` nhất (null → chỗ đầu).
  - `export function cardHint(span: { from: number; to: number } | null, hints: SoundHint[]): string | null` — các hint nằm trọn trong span nối bằng " · "; không có → null.
  - `known-storage.ts`: `export function knownKey(slug: string): string` = `` `noidi.vocab.known.${slug}` ``; `readKnown(slug): Set<string>` (JSON mảng chuỗi, tối đa 10 phần tử, sai/throw → Set rỗng); `writeKnown(slug, terms: ReadonlySet<string>): void` (try/catch, nuốt lỗi).
- **Test (Vitest):** sắp theo startMs + thiếu thời gian xếp cuối; `clipRange({startMs:100,endMs:500}, 560)` → `{0, 560}` và `{865,1300}` → `{715,1450}`; "I want to check" → reduction want to→wanna; "We're going to, um" (dấu phẩy) vẫn khớp gonna; linkNext ở "extra" → `extra‿days`; reduction và linking chồng nhau → chỉ reduction; không khớp → `[]`; `termSpan` term 2 từ, term lặp 2 lần chọn theo startMs, không có → null; `vocabFromPayload` bỏ mục sai, payload null → `[]`; `readKnown` khi `localStorage.getItem` throw / JSON hỏng → Set rỗng; `writeKnown` khi `setItem` throw không ném.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass.
- **AC:** 1, 2, 3, 4 (Đã biết).

### Bước 3 — Route `/api/vocab`

- [x] Xong
- **File:** `src/lib/http/read-limited.ts` — `export async function readLimited(request: Request, maxBytes: number): Promise<string | null>`; chuyển nguyên thân hàm từ `src/app/api/progress/route.ts` (hàm `readLimited`), route progress import lại với `MAX_BYTES`; test progress phải pass nguyên. `src/features/vocab/save.ts` — `export function parseVocabBody(text: string): { slug: string; version: number; term: string; saved: boolean } | null` theo mục 5 (mẫu: `parseProgressBody` ở `src/features/player/progress.ts`; slug regex `^[a-z0-9]+(-[a-z0-9]+)*$`, ≤ 80; term trả về đã `trim`; ký tự điều khiển `/[\u0000-\u001f\u007f]/` → null). `src/app/api/vocab/route.ts` — `POST` theo mục 5, khung giống `src/app/api/progress/route.ts` (`resolveAppOrigin`, `getCurrentUser`, `reply(status)`); slug sai định dạng → 404 như route progress. Dùng `vocabFromPayload` (bước 2).
- **Test:** `save.test.ts` (thừa/thiếu khóa, term rỗng/61 ký tự/có `\n`, version 0/1.5, saved "true"). `route.test.ts` mock như `src/app/api/progress/route.test.ts`: Origin trước phiên; 401; 413 (1025 byte, 513 × "đ"); 400; 404 cho slug sai, bài không có, content không có, term không thuộc vocab (không gọi `query`); `saved:true` gọi đúng câu insert với `[user.id, term, lesson.id, segmentId]`; `saved:false` gọi đúng câu delete; lỗi DB → 500 body rỗng; mọi 204 có `no-store`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` và `node scripts/agents/verify.mjs types` → pass.
- **AC:** 4. **Trọng tâm review:** 1, 4.

### Bước 4 — Dữ liệu cho trang

- [x] Xong
- **File:** `src/features/player/data.ts` `getLearnLesson`: kết quả `ok` thêm `vocab: VocabCard[]` (`sortCards(vocabFromPayload(content.payload), segments.map(s => s.id))` — cùng payload phiên bản đã chọn), `savedTerms: string[]` (`select term from public.vocab_item where user_id = $1 and lesson_id = $2`, chạy song song với truy vấn `lesson_content` bằng `Promise.all`), `hasProgress: progress !== null`.
- `src/features/admin/annotation-state.ts`: `export function annotatedVocab(view: AnnotationView): VocabCard[]` (map `view.vocab`, giữ null thời gian; mục có `startMs/endMs` không hợp lệ → null cả hai). Test trong `annotation-state.test.ts`.
- `src/features/admin/data.ts` `getPreviewLesson`: `PreviewResult` ok thêm `vocab: VocabCard[]`; local + `annotated` → `sortCards(annotatedVocab(tab.annotations!), segmentIds)`; local không annotated → `[]`; DB → `sortCards(vocabFromPayload(stored.content?.payload), …)`; không có `lesson` → `[]`.
- **Skill:** `react-best-practices`: `async-parallel`, `server-serialization` (chỉ truyền trường cần cho client).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types test` → pass.
- **AC:** 1, Kỳ vọng (preview đọc vocab từ Chú thích).

### Bước 5 — UI bước Từ vựng

- [x] Xong
- **File:** `src/content/vocab.ts` (mục 6, chép nguyên). `src/features/vocab/use-clip-player.ts` (`"use client"` hook): `useClipPlayer(audio: RefObject<HTMLAudioElement | null>): { playing: string | null; error: boolean; play(key: string, range: { startMs: number; endMs: number }): void; stop(): void }` — play: dừng lần trước, `currentTime = startMs / 1000`, `play()` (promise reject → `error = true`), vòng `requestAnimationFrame` dừng khi `currentTime * 1000 >= endMs`; gọi `play` với cùng `key` đang phát → `stop()`; sự kiện `error`/`ended` → dừng; unmount hủy rAF và pause.
- `src/features/vocab/components/vocab-card.tsx` (props: `card: VocabCard`, `segment: PlayerSegment | undefined`, `index`, `total`, `known: boolean`, `saved: boolean`, `saving: boolean`, `saveError: boolean`, `playing: string | null`, `audioError: boolean`, `onPlayWord()`, `onPlaySentence()`, `onToggleKnown()`, `onToggleSaved()`); tính span/hint bằng `termSpan`, `soundHints`, `cardHint` (bước 2). Key phát: `word:<term>` và `sentence:<segmentId>`.
- `src/features/vocab/components/vocab-step.tsx` (`"use client"`): `export type VocabStepData = { slug: string; version: number | null; audioUrl: string; durationMs: number; cards: VocabCard[]; segments: PlayerSegment[]; savedTerms: string[] }`; `export function VocabStep({ data, mode, onDone }: { data: VocabStepData; mode: "learner" | "preview"; onDone(reason: "skip" | "start"): void })`. Một `<audio src={data.audioUrl} preload="metadata" className="hidden" />`. Đổi thẻ → `stop()`. Nghe từ → `play(key, clipRange(card, durationMs))`; Nghe cả câu → `play(key, {segment.startMs, segment.endMs})`. Known: state khởi tạo rỗng, đọc `readKnown` trong `useEffect` (tránh lệch hydrate); learner ghi `writeKnown` mỗi lần đổi; preview không đọc/ghi. Saved: state từ `savedTerms`; learner bấm → cập nhật lạc quan, `fetch("/api/vocab", { method: "POST", body: JSON.stringify({ slug, version, term, saved }) })`, không ok/throw → hoàn lại + lỗi; ok và `saved` → `track("vocab_saved", { lesson_slug, lesson_version: version, source: "pre_listen" })`. Preview: chỉ đổi state, không fetch, không track. `createActiveTimer()` khi mount; **Bắt đầu nghe** (learner) → `track("step_completed", { …, step: "vocab", active_ms: timer.stop() })` rồi `onDone("start")`; **Bỏ qua** → `onDone("skip")` không track.
- `src/features/vocab/components/lesson-steps.tsx` (`"use client"`): `export function LessonSteps({ vocab, mode, initialStep, children }: { vocab: VocabStepData | null; mode: "learner" | "preview"; initialStep: "vocab" | "listen"; children: ReactNode })`. `vocab` null hoặc `cards` rỗng → luôn bước nghe. Bước nghe render khối nghe (mục 6) với `children` bên trong; bước vocab **không mount** `children` (player không chạy, không ghi tiến độ). Sau chuyển bước, focus h2 (vào vocab) hoặc khối nghe (ra nghe) trong `useEffect` theo bước, bỏ qua lần render đầu.
- **Skill:** `composition-patterns`: `patterns-children-over-render-props`, `architecture-avoid-boolean-props` (dùng `mode` union); `react-best-practices`: `rerender-functional-setstate`, `rerender-lazy-state-init`, `rendering-conditional-render`, `client-localstorage-schema`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → pass.
- **AC:** 1–4.

### Bước 6 — Gắn vào trang

- [ ] Xong
- **File:** `src/app/(app)/lesson/[slug]/learn/page.tsx`: nhận `searchParams` (kiểu `PageProps<"/lesson/[slug]/learn">`, await cùng `params`); thay `<LearnerPlayer …/><ShadowingStep />` bằng `<LessonSteps mode="learner" initialStep={query.step === "vocab" || !result.hasProgress ? "vocab" : "listen"} vocab={{ slug, version: result.version, audioUrl: result.lesson.audioUrl, durationMs: result.lesson.durationMs, cards: result.vocab, segments: result.lesson.segments, savedTerms: result.savedTerms }}>` bọc player + shadowing; dòng "tiếp tục từ câu…" đưa vào trong children. 
- `src/app/admin/lessons/[slug]/preview/page.tsx`: bọc `<TranscriptEditor …/><ShadowingStep />` bằng `<LessonSteps mode="preview" initialStep="vocab" vocab={{ slug, version: result.version, audioUrl: result.lesson.audioUrl, durationMs: result.lesson.durationMs, cards: result.vocab, segments: result.lesson.segments, savedTerms: [] }}>`; giữ `key` của `TranscriptEditor`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test build` → pass.
- **AC:** 4 (Bỏ qua), User journey Admin 2.

### Bước 7 — E2E, sửa spec cũ, tài liệu

- [ ] Xong
- **File:** `tests/e2e/e03-us01-vocab.spec.ts` (viewport 375, mẫu đăng nhập/DB như `tests/e2e/e03-us04-player.spec.ts`, bài `standup-delay-b1`):
  1. Người mới vào `/learn` → thấy h2 "Từ vựng trước khi nghe", "Thẻ 1/6", term `finished`. Ghi lại request; bấm **Nghe từ** → poll `audio.currentTime` trong `[0.69, 0.9]` ngay sau khi phát và audio tự dừng với `currentTime ≤ 1.7`; suốt bước Từ vựng không có request `/api/progress`.
  2. Bấm **Lưu vào sổ từ** → chờ response `/api/vocab` 204 → nút "Đã lưu vào sổ" `aria-pressed=true`; DB có đúng 1 dòng `vocab_item` (user, term `finished`); bấm **Đã biết**; tải lại → cả hai vẫn bật. Bấm bỏ lưu → DB 0 dòng.
  3. **Tiếp** đến "Thẻ 6/6" → **Bắt đầu nghe** → thấy region "Trình phát bài nghe" và nút "Xem lại từ vựng"; bấm nút đó → về "Thẻ 1/6".
  4. Người mới bấm **Bỏ qua** → thấy player; phát vài giây, tải lại → vào thẳng player (đã có tiến độ); `?step=vocab` → mở bước Từ vựng.
  5. Admin `/admin/lessons/standup-delay-b1/preview?source=db` → thấy "Xem trước — đánh dấu không được lưu"; bấm Lưu → nút bật, không có request `/api/vocab`.
  6. `request.post("/api/vocab")` với term `"not-in-lesson"` (Origin đúng, phiên của mình) → 404.
- Sửa 4 spec ở mục 2: sau khi vào `/learn` lần đầu bấm `getByRole("button", { name: "Bỏ qua" })` trước khi tìm player; không đổi assert khác.
- `docs/context/architecture.md`: thêm một gạch đầu dòng sau dòng "Shadowing …": bước Từ vựng `src/features/vocab/` (hiện khi chưa có tiến độ hoặc `?step=vocab`, audio riêng không ghi tiến độ, Đã biết ở localStorage `noidi.vocab.known.<slug>`, `POST /api/vocab` lưu/bỏ lưu `vocab_item`, unique `(user_id, lesson_id, term)`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → pass; e2e chưa xác minh được (cần Postgres + Mailpit).
- **AC:** 1–4, Kỳ vọng.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1 6–10 thẻ theo thứ tự | unit + e2e | `cards.test.ts`, e2e 1/3 | `sortCards`; "Thẻ 1/6", term đầu `finished`, tới 6/6 |
| AC2 ±150 ms | unit + e2e | `cards.test.ts`, e2e 1 | `clipRange` kẹp biên; `currentTime` đầu/cuối |
| AC3 đọc gần đúng | unit | `cards.test.ts` | wanna/gonna/nối âm/không khớp |
| AC4 bỏ qua, lưu | unit + route + pgTAP + e2e | `save.test.ts`, `route.test.ts`, `10_vocab_item.test.sql`, e2e 2/4 | insert/delete, unique, tải lại vẫn lưu, Bỏ qua → player |
| Kỳ vọng preview theo Chú thích | unit + tay | `annotation-state.test.ts` | `annotatedVocab` giữ `vi` mới; kiểm tay ở 3b |
| Admin preview không lưu | e2e | e2e 5 | không request `/api/vocab` |
| TTR1 client tự gọi API | route + e2e + pgTAP | `route.test.ts`, e2e 6, pgTAP RLS | term lạ/bài draft/version lạ/413/không xóa được của B |
| TTR2 bấm nghe liên tục, biên | unit + tay | `cards.test.ts` | `clipRange` biên; bấm 2 lần = dừng (kiểm ở 3b) |
| TTR3 không ghi tiến độ | e2e | e2e 1 | không `/api/progress` ở bước Từ vựng |
| TTR4 phiên bản ghim | route | `route.test.ts` | content lấy theo `version` của body, không theo `lesson.version` |
| TTR5 localStorage hỏng | unit | `known-storage.test.ts` | throw / JSON hỏng |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên): `npm run db:start`, `npm run db:reset`, `node scripts/agents/verify.mjs db`, rồi `node scripts/agents/verify.mjs e2e`.

## 10. Không được làm

- Không sửa `packages/lesson-schema/*`, `pipeline/*`, `src/features/player/components/*`, catalog analytics, migration cũ.
- Không thêm thư viện. Không dùng `PlayerContext`/`LessonPlayer` để phát âm từ.
- Không gọi `/api/vocab`, không `track`, không ghi localStorage ở mode preview.
- Không đổi hợp đồng `POST /api/progress`.

## 11. Câu hỏi còn mở

(không có)
