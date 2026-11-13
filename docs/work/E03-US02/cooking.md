---
id: E03-US02
status: implemented
implementer: codex
updated: 2026-11-12
pr: https://github.com/votuandi/noidi/pull/25
---

# Cooking · E03-US02 · Nghe 3 lượt có hướng dẫn

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. **Là Ruling, không phải Chặn:** sửa test đã có mà spec này đổi hành vi/SQL (ví dụ `src/app/api/progress/route.test.ts`, `tests/e2e/e03-us01-vocab.spec.ts`, `tests/e2e/e03-us04-player.spec.ts`); ví dụ/ngưỡng/chi tiết thuật toán lệch nhau; tên biến, chia file nhỏ. Dừng và báo ở mục **Chặn** chỉ khi: phải đổi migration đã chuẩn bị, cần thư viện mới, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** thanh bước 7 bước; 3 lượt nghe (hướng dẫn, phụ đề theo lượt, ẩn lặp câu/A–B ở lượt 1/3, nút xong khi nghe tới cuối); câu ý chính lượt 1 chấm ở server; tự đánh giá 5 mức sau lượt 1 và 3; nhảy tới bài test sau lượt 1; tiếp tục đúng lượt + vị trí; xem trước admin đủ bước không ghi; ô dashboard "Lượt nghe hoàn thành (7 ngày)"; PostHog.

**Không làm:** chạm từ để tra (E03-US05), bài test thật, shadowing thật, tổng kết, làm lại bài sau khi xong 3 lượt; không đổi `lesson.schema.json`.

## 2. Chuẩn bị (điều phối viên làm trước)

Không có gói npm hay biến môi trường mới.

### Đã chuẩn bị và sự thật đã kiểm

| Đường dẫn | Nội dung — **không sửa** |
| --- | --- |
| `db/migrations/20261112150000_listen_pass.sql` | Bảng `public.listen_pass` (id, user_id, lesson_id, content_version, pass 1–3, captions_used, main_idea_answer 0–3 \| null, main_idea_correct \| null, self_rating ∈ {0,25,50,75,100} \| null, completed_at). Ràng buộc: câu ý chính chỉ ở pass 1 và answer/correct cùng null hoặc cùng có; pass 2 không có rating. RLS: chủ nhân select + insert (bài published); **không** grant update/delete. `lesson_progress.listen_passes <= 3`. Hàm `public.admin_listen_pass_count(p_days integer) returns integer` (security definer, kiểm `is_admin()` → 42501; `p_days` ngoài 1–365 → 22023) |
| `db/tests/12_listen_pass.test.sql` | 13 ca pgTAP, đã đạt |
| `src/lib/db/types.ts` | Đã sinh lại (`Tables<"listen_pass">`, hàm `admin_listen_pass_count`) |

- `lesson_progress.step` vẫn là text tự do; story này chỉ dùng `'listen'` (đang nghe lượt `listen_passes + 1`) và `'test'`. Dòng cũ `step='listen', listen_passes=0` = đang ở lượt 1.
- Payload bài: `payload.tests.mcq[]` mỗi câu `{ id, kind: "main-idea"|"detail"|"inference", question, options[4], answer 0–3, … }`. File local `content/lessons/<slug>/tests.json` có `mcq` ở gốc. Luật pipeline bảo đảm đúng 1 câu `main-idea`, nhưng bài cũ có thể không có `tests`.
- Sự kiện có sẵn trong `src/lib/analytics/catalog.ts`: `listen_pass_completed { lesson_slug, lesson_version, pass }`, `step_completed { …, step: "listen", active_ms }`; dùng `track()` và `createActiveTimer()` như `src/features/vocab/components/vocab-step.tsx`.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/features/listening/passes.ts` (+ `.test.ts`) | tạo | Kiểu, cấu hình lượt, trạng thái bước, câu ý chính, parser body | 1 |
| `src/content/listening.ts` | tạo | Chuỗi giao diện | 1 |
| `src/features/player/progress.ts`, `src/app/api/progress/route.ts` (+ tests) | sửa | Thêm `pass`, bỏ vị trí cũ | 2 |
| `src/app/api/listen-pass/route.ts` (+ `route.test.ts`) | tạo | Chuyển lượt / chấm ý chính / nhảy bài test | 3 |
| `src/features/player/data.ts` | sửa | Trả `step`, `listenPasses`, `mainIdea`, `firstRating` | 3 |
| `src/features/player/components/lesson-player.tsx`, `learner-player.tsx` | sửa | Prop mới | 4 |
| `src/features/vocab/use-vocab-save.ts` | tạo | Tách logic lưu từ khỏi `lesson-steps.tsx` | 5 |
| `src/features/vocab/components/lesson-steps.tsx` | xóa | Thay bằng `LessonFlow` | 5 |
| `src/features/listening/components/{lesson-flow,step-bar,listen-pass-view,main-idea-card,self-rating,soon-step}.tsx` | tạo | UI | 5–6 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx`, `src/app/admin/lessons/[slug]/preview/page.tsx` | sửa | Dùng `LessonFlow` | 6 |
| `src/features/admin/data.ts`, `src/app/admin/dashboard/page.tsx`, `src/content/admin.ts` | sửa | Ô dashboard + `mainIdea` cho preview | 7 |
| `tests/e2e/e03-us02-listen-passes.spec.ts` | tạo | E2E | 8 |
| `docs/context/architecture.md` | sửa | Một đoạn về luồng 3 lượt | 8 |

## 4. Dữ liệu

Đã có (mục 2). Kiểu TS trong `passes.ts`:

```ts
export type PassNumber = 1 | 2 | 3;
export type LessonStepId = "vocab" | "listen-1" | "listen-2" | "listen-3" | "test" | "shadowing" | "summary";
export type ListenProgress = { step: "listen" | "test"; listenPasses: 0 | 1 | 2 | 3 };
export const SELF_RATINGS = [0, 25, 50, 75, 100] as const;
export type SelfRating = typeof SELF_RATINGS[number];
export type MainIdeaQuestion = { question: string; options: string[] };
```

## 5. API / hợp đồng

Cả hai route: kiểm Origin bằng `resolveAppOrigin` trước phiên (403), `getCurrentUser` (401), `readLimited(request, 1024)` (413), slug sai định dạng → 404, body sai → 400, bài không `published` → 404, `version` không có `lesson_content` hoặc > `coalesce(published_version, version)` → 400, lỗi DB → 500 body rỗng, header `Cache-Control: no-store`. Chép khung của `src/app/api/progress/route.ts`.

| Route | Request (đúng các khóa, không thừa) | Response |
| --- | --- | --- |
| `POST /api/progress` | `{ slug, positionMs, version, pass: 1\|2\|3 }` | 204 (kể cả khi bỏ qua vì lượt cũ) |
| `POST /api/listen-pass` | `{ action: "check-main-idea", slug, version, answer: 0–3 }` | 200 `{ "correct": boolean }`; bài không có câu ý chính → 404. Không ghi |
| | `{ action: "complete", slug, version, pass, captionsUsed: boolean, answer: 0–3 \| null, rating: SelfRating \| null }` | 204; sai lượt → 409 |
| | `{ action: "skip-to-test", slug, version }` | 204; `listen_passes < 1` hoặc `step <> 'listen'` → 409 |

Luật `complete` (400 nếu sai): pass 1 → `rating` bắt buộc, `answer` bắt buộc khi bài có câu ý chính và phải `null` khi không có; pass 2 → `answer` và `rating` đều `null`; pass 3 → `answer` null, `rating` bắt buộc.

## 6. UI spec

Mọi chuỗi trong `src/content/listening.ts` (`listeningCopy`), chép chính xác:

```
steps: vocab "Từ vựng" · listen-1 "Nghe 1" · listen-2 "Nghe 2" · listen-3 "Nghe 3" · test "Bài test" · shadowing "Shadowing" · summary "Tổng kết"
nav: "Các bước của bài" · soon: "Sắp có" · sr: done "đã xong", current "đang làm", locked "chưa mở", soon "sắp có"
counter(n): "Lượt {n}/3"
pass1: title "Nắm ý chính" · guide "Nghe một mạch, không phụ đề. Đừng cố hiểu từng từ — chỉ cần nắm cuộc trò chuyện nói về chuyện gì."
pass2: title "Nghe chi tiết" · guide "Bật phụ đề, dừng lại và lặp những câu chưa nghe ra. Đây là lúc gỡ từng chỗ khó."
pass3: title "Kiểm chứng" · guide "Tắt phụ đề và nghe lại liền một mạch. Xem lần này bạn hiểu thêm được bao nhiêu."
done(n): "Xong lượt {n}" · doneHint "Nghe tới cuối bài để hoàn thành lượt này."
captionsNote: "Bạn đã bật phụ đề ở lượt này — không sao, app sẽ ghi lại để theo dõi."
mainIdea: heading "Câu hỏi ý chính" · correct "Đúng rồi!" · wrong "Chưa đúng — lượt 2 nghe kỹ lại nhé." · checkError "Chưa kiểm tra được. Thử lại."
rating: first "Bạn hiểu khoảng bao nhiêu?" · again "Giờ bạn hiểu khoảng bao nhiêu?" · previous(r) "Sau lượt 1 bạn chọn {r}%." · label(r) "{r}%"
next: 2 "Sang lượt 2" · 3 "Sang lượt 3" · test "Sang bài test" · saving "Đang lưu…" · saveError "Chưa lưu được. Thử lại."
skip: "Bài dễ? Làm bài test luôn"
revisit: "Bạn đã xong lượt này. Nghe lại thoải mái — tiến độ không đổi." · back "Về lượt đang nghe"
soonBody: test "Bài test sắp có. Tiến độ nghe của bạn đã được lưu." · summary "Tổng kết sắp có."
preview: "Xem trước — không ghi tiến độ"
```

### Thanh bước — `step-bar.tsx`

```
375: ┌[✓ Từ vựng][● Nghe 1][🔒 Nghe 2][🔒 Nghe 3][Bài test ·Sắp có]…┐ → cuộn ngang
```

| Mục | Giá trị |
| --- | --- |
| Khung | `<nav aria-label>` > `<ol class="flex gap-2 overflow-x-auto rounded-3xl bg-mist p-2">`, mục `shrink-0` |
| Mục | `inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold`; bấm được → `<button>`, không → `<span aria-disabled="true">` |
| Đang xem | `bg-ink text-white`, `aria-current="step"` |
| Đã xong | `bg-white text-ink`, icon `Check` `size-4 text-good` |
| Lượt đang làm (không xem) | `bg-white text-azure`, icon `CircleDot` `size-4` |
| Chưa mở | `text-ink-soft`, icon `Lock` `size-4` |
| Sắp có | `text-ink-soft` + chip `rounded-full bg-sun/60 px-2 py-0.5 text-xs text-ink` "Sắp có" |
| Hover/active | nút: `hover:bg-white/70 active:scale-95 motion-reduce:transform-none`, `transition-transform duration-100` |
| A11y | mỗi mục có `<span class="sr-only">` trạng thái; icon `aria-hidden`; đổi bước → `scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduced ? "auto" : "smooth" })` |

### Màn lượt nghe — `listen-pass-view.tsx`

```
Lượt 1/3                         (text-sm font-semibold text-azure)
Nắm ý chính                      (h2 font-display text-2xl font-bold text-ink, tabIndex=-1)
Nghe một mạch, không phụ đề…     (text-base text-ink-soft)
[ LessonPlayer ]
[ Xong lượt 1 ]  Nghe tới cuối…  (Button tone="blue" w-full sm:w-auto; hint text-sm text-ink-soft, aria-describedby)
── sau khi bấm (pass 1) ──
[Câu hỏi ý chính] → [Tự đánh giá 5 mức] → [Sang lượt 2]
[Bài dễ? Làm bài test luôn]      (Button tone="outlineInk", chỉ ở lượt 2–3 hiện hành, learner)
```

- Khối dọc `flex flex-col gap-6`. Thẻ câu hỏi / tự đánh giá: `rounded-3xl bg-mist p-5 sm:p-6 flex flex-col gap-4`, tiêu đề `text-lg font-semibold text-ink`.
- Câu ý chính: `<fieldset>`, `<legend lang="en">` câu hỏi `text-base text-ink`; 4 `<label>` chứa `<input type="radio" class="sr-only peer">`, label `flex min-h-11 items-center rounded-2xl border border-ink/10 bg-white p-4 text-base text-ink lang="en"`, chọn: `border-azure ring-2 ring-azure`; focus-visible trên peer → viền tangerine toàn cục (`peer-focus-visible:outline …` như focus hiện có). Chọn → gửi kiểm ngay, khóa (`disabled`) cả nhóm khi có kết quả. Kết quả `role="status"`: `CheckCircle2 text-good` + "Đúng rồi!" hoặc `XCircle text-bad` + câu sai; lỗi `role="alert" text-bad` + nút "Thử lại" (`Button tone="mist"`). Thẻ tự đánh giá chỉ hiện sau khi có kết quả (hoặc ngay nếu không có câu ý chính).
- Tự đánh giá: `<fieldset>` + `<legend>`; `grid grid-cols-5 gap-2`; radio ẩn như trên, label `min-h-11 rounded-full bg-white text-sm font-semibold tabular-nums text-ink flex items-center justify-center`, chọn `bg-azure text-white`. Lượt 3 hiện thêm `previous(r)` (`text-sm text-ink-soft`) khi có `firstRating`.
- Nút chuyển (`Button tone="blue"`): tắt tới khi đã chọn mức; đang gửi: chữ "Đang lưu…", `disabled`; lỗi: `role="alert"` "Chưa lưu được. Thử lại." dưới nút, bấm lại được.
- Lượt đã xong (xem lại): ẩn nút xong/thẻ, hiện `revisit` (`text-sm text-ink-soft`) + `Button tone="mist"` "Về lượt đang nghe".
- Ghi chú phụ đề (lượt 1/3 khi đã bật): `text-sm text-ink-soft`.
- Bước "Sắp có" (`soon-step.tsx`): `rounded-3xl bg-mist p-5 sm:p-8`, h2 tên bước, `p text-ink-soft` soonBody.
- Xem trước: dòng `preview` `text-sm text-ink-soft` ngay dưới thanh bước.
- Chuyển động: nội dung bước và thẻ mới xuất hiện bằng `motion.div` `initial {opacity:0,y:8}` → `{opacity:1,y:0}`, `transition { type:"spring", bounce:0, duration:0.4 }`; `useReducedMotion()` → chỉ opacity, `duration:0.2`. Đổi bước: focus `h2` của bước mới.
- Responsive: 375 thanh bước cuộn, nút `w-full`; 768/1280 `sm:w-auto`, trang `max-w-3xl` như hiện tại.

### Dashboard admin

Section mới sau "Trên hệ thống": h2 `adminCopy.learners` = "Người học"; `<ul class="grid gap-4 sm:grid-cols-3">` một ô giống ô trạng thái (`rounded-2xl bg-mist p-5`, nhãn `text-sm text-ink-soft` "Lượt nghe hoàn thành (7 ngày)", số `mt-1 font-display text-4xl font-extrabold text-ink`). Suspense dùng `loading` có sẵn; lỗi → `StateNotice tone="error"` như `SystemCounts`.

## 7. Các bước thực hiện

### Bước 1 — Logic thuần và chuỗi

- [x] Xong
- **File:** `src/features/listening/passes.ts`, `passes.test.ts`, `src/content/listening.ts`
- **Tạo ra:**
  - `currentPass(p: ListenProgress): PassNumber | null` — `step==='listen'` → `min(listenPasses+1, 3)`, ngược lại `null`.
  - `passConfig(pass)` → `{ captionScope: "listen-1"|"listen-2"|"listen-3"; defaultCaptionMode: CaptionMode; persistCaptions: boolean; showLoops: boolean; asksMainIdea: boolean; asksRating: boolean }`: 1 = off/false/false/true/true; 2 = en/true/true/false/false; 3 = off/false/false/false/true.
  - `stepStates(p: ListenProgress, mode: "learner"|"preview"): Record<LessonStepId, { status: "done"|"current"|"locked"|"soon"|"open"; enabled: boolean }>` — learner: `vocab` open/enabled; `listen-N` done nếu `N ≤ listenPasses`, current nếu `N === currentPass`, còn lại locked; done/current enabled; `test` soon, enabled khi `listenPasses ≥ 1 || step==='test'`; `shadowing` open/enabled; `summary` soon/không bấm. Preview: mọi bước enabled, trạng thái như learner với `{step:"listen", listenPasses:0}`.
  - `initialView(p, { hasProgress, wantsVocab }): LessonStepId` — `wantsVocab || !hasProgress` → `vocab`; `step==='test'` → `test`; còn lại `listen-${currentPass}`.
  - `mainIdeaFrom(tests: unknown): (MainIdeaQuestion & { answer: number }) | null` — câu đầu tiên trong `tests.mcq` có `kind==="main-idea"`, `question` chuỗi khác rỗng, đúng 4 `options` chuỗi, `answer` nguyên 0–3; sai → `null`.
  - `parseListenPassBody(text: string)` → union 3 hành động theo mục 5 hoặc `null` (khóa thừa/thiếu → `null`; slug regex và ≤ 80 như `parseProgressBody`; kiểm luật pass/answer/rating trừ điều kiện "bài có câu ý chính").
- **Kiểm tra:** `node scripts/agents/verify.mjs test` → `passes.test.ts` đạt; ca: bảng `stepStates` cho `listenPasses` 0/1/3 và `step:'test'`; preview mọi bước enabled; `mainIdeaFrom` với payload thiếu `tests`, câu thứ 2 là main-idea, answer 4; parser từ chối khóa thừa, `rating: 30`, pass 2 có rating, pass 3 có answer.
- **AC:** thanh bước, mặc định phụ đề, 5 mức.

### Bước 2 — `/api/progress` chỉ ghi cho lượt hiện hành

- [x] Xong
- **File:** `src/features/player/progress.ts`, `src/app/api/progress/route.ts`, test cạnh file.
- **Làm gì:** body thêm khóa bắt buộc `pass` (1–3), đúng 4 khóa. Route: `pass === 1` → câu insert hiện tại (`step='listen'`) với `on conflict … do update … where public.lesson_progress.step = 'listen' and public.lesson_progress.listen_passes = 0`; `pass > 1` → `update public.lesson_progress set position_ms = $3, content_version = coalesce(content_version, $4) where user_id = $1 and lesson_id = $2 and step = 'listen' and listen_passes = $5 - 1`. Cả hai trả 204.
- **Lý do:** flush vị trí lúc unmount player lượt cũ tới sau `complete` sẽ đè `position_ms = 0` của lượt mới.
- **Kiểm tra:** `verify.mjs test` → ca mới: body thiếu `pass` → 400; pass 2 dùng câu update có điều kiện `listen_passes = $5 - 1`.

### Bước 3 — `POST /api/listen-pass` + dữ liệu trang học

- [x] Xong
- **File:** `src/app/api/listen-pass/route.ts`, `route.test.ts`; `src/features/player/data.ts`.
- **Dùng:** `parseListenPassBody`, `mainIdeaFrom` (bước 1).
- **Làm gì (một `withUser`):** tra bài + kiểm version như `/api/progress`. Đọc `payload` của `lesson_content (lesson_id, version)` để có câu ý chính khi cần.
  - `complete`: `insert into public.lesson_progress (user_id, lesson_id, step, content_version) values ($1,$2,'listen',$3) on conflict do nothing`; rồi `select step, listen_passes, content_version … for update`. Không phải `step='listen' and listen_passes = pass-1` → 409. Chấm theo payload của `coalesce(content_version, body.version)`; luật answer/có câu ý chính → 400. Insert `listen_pass` (correct tính ở server, `captions_used` chỉ giữ cho pass 1/3, pass 2 luôn false); update `listen_passes = pass, position_ms = 0, step = case when pass = 3 then 'test' else 'listen' end, content_version = coalesce(content_version, $v)`.
  - `skip-to-test`: `select … for update`; cần `step='listen' and listen_passes >= 1` → update `step='test'`; không có dòng hoặc sai → 409.
  - `check-main-idea`: trả `{ correct: answer === q.answer }`; không có câu → 404.
- `getLearnLesson`: query tiến độ thêm `p.step, p.listen_passes`, và `select self_rating from public.listen_pass where user_id=$1 and lesson_id=$2 and pass=1 order by completed_at desc limit 1`. Kết quả `ok` thêm `progress: ListenProgress` (`step` khác `'test'` → `'listen'`), `mainIdea: MainIdeaQuestion | null` (**không có `answer`**), `firstRating: number | null`.
- **Kiểm tra:** `verify.mjs test`; ca: 403/401/413/404/400 như progress; `complete` pass 3 khi `listen_passes=1` → 409 và không insert; gửi lại pass 1 khi `listen_passes=1` → 409; pass 1 không answer khi bài có câu ý chính → 400; `skip-to-test` khi 0 → 409; `check-main-idea` trả JSON đúng/sai; lỗi DB → 500 rỗng.
- **AC:** tự đánh giá lưu, nhảy bài test, tiếp tục đúng lượt.

### Bước 4 — Prop mới cho player

- [x] Xong
- **File:** `src/features/player/components/lesson-player.tsx`, `learner-player.tsx`.
- **Tạo ra (đều tùy chọn, mặc định giữ hành vi cũ):** `persistCaptions = true` (false → không đọc/ghi localStorage chế độ phụ đề, luôn bắt đầu ở `defaultCaptionMode`); `showLoops = true` (false → không render nút Lặp câu, A–B; phím R không làm gì); `onReachedEnd?: () => void` (gọi đầu hàm `ended`, và trong `seek` khi `value >= durationMs - 500`); `onCaptionsChange?: (mode: CaptionMode) => void` (gọi trong `setCaptionMode`).
- `LearnerPlayer` thêm prop `pass: PassNumber | null` (null = không gửi vị trí) gửi kèm vào body `/api/progress`, và chuyển tiếp 4 prop trên.
- **Code hiện tại:** `setCaptionMode` và `useEffect` đọc `captionStorageKey(captionScope)` ở đầu `LessonPlayer`; nút lặp trong khối `flex flex-col gap-4 md:flex-row`.
- **Skill:** `react-best-practices`: `rerender-functional-setstate`, `advanced-event-handler-refs` (callback mới gọi qua `useEffectEvent`).
- **Kiểm tra:** `verify.mjs lint types test` → đạt; tab Audio, preview cũ không đổi.

### Bước 5 — `LessonFlow` và các phần UI

- [x] Xong
- **File:** `src/features/vocab/use-vocab-save.ts` (chuyển nguyên logic `toggleSaved` + 3 state + `pending` từ `lesson-steps.tsx`, trả `VocabSaveState`), xóa `lesson-steps.tsx`, tạo các component ở mục 3.
- **Props `LessonFlow` ("use client"):** `{ mode: "learner"|"preview"; lesson: PlayerLesson; version: number | null; vocab: VocabStepData | null; progress: ListenProgress; hasProgress: boolean; wantsVocab: boolean; positionMs: number; mainIdea: MainIdeaQuestion | null; previewAnswer?: number | null; firstRating: number | null; shadowing: ReactNode; pass2Player?: ReactNode }`.
- **Hành vi:** state `view: LessonStepId` (khởi tạo `initialView`) và `progress` (cập nhật lạc quan sau 204/409). Vocab: `VocabStep` như cũ, `onDone` → view lượt hiện hành (hoặc `listen-1`). Không có từ vựng → bước Từ vựng vẫn hiện, view đầu là lượt hiện hành. Lượt N: `key={view}`; `initialMs = positionMs` chỉ khi N là lượt hiện hành lúc tải trang, còn lại 0; learner chỉ truyền `pass` cho lượt hiện hành; `reachedEnd` reset mỗi lần vào lượt. Preview: không `fetch`, chấm bằng `previewAnswer`, "xong" chỉ đổi view; `pass2Player` (TranscriptEditor) thay player ở lượt 2.
- `captionsUsed`: `onCaptionsChange(mode !== "off")` ở lượt 1/3 → true, lưu `sessionStorage["noidi.listen.captions.<slug>.<pass>"]="1"` (try/catch), đọc lại sau mount; xóa khóa sau 204.
- Sau 204 của `complete`: `track("listen_pass_completed", { lesson_slug, lesson_version: version, pass })`; pass 3 thêm `track("step_completed", { …, step: "listen", active_ms })` với `createActiveTimer()` tạo khi mount. 409 → coi như xong, đi tiếp.
- **Skill:** `composition-patterns`: `children-over-render-props` (slot `shadowing`, `pass2Player` là ReactNode), `avoid-boolean-props`; `react-best-practices`: `rerender-derived-state` (trạng thái bước tính từ `progress`, không lưu state riêng).
- **Kiểm tra:** `verify.mjs lint types` → đạt.
- **AC:** hướng dẫn mỗi lượt, phụ đề, tự đánh giá, nhảy bài test.

### Bước 6 — Nối trang

- [ ] Xong
- **File:** `src/app/(app)/lesson/[slug]/learn/page.tsx` — thay `LessonSteps`/`LearnerPlayer`/`ShadowingStep` bằng `<LessonFlow mode="learner" … shadowing={<ShadowingStep />} />`; thông báo "Tiếp tục từ câu N" (`playerCopy.resumed`) chuyển vào lượt hiện hành khi `positionMs > 0`. `src/app/admin/lessons/[slug]/preview/page.tsx` — `mode="preview"`, `progress={{ step:"listen", listenPasses:0 }}`, `pass2Player={<TranscriptEditor … />}`, `previewAnswer` + `mainIdea` từ bước 7.
- **Kiểm tra:** `verify.mjs types build` → đạt.

### Bước 7 — Admin

- [x] Xong
- **File:** `src/features/admin/data.ts`: `getListenPassCount(): Promise<{ kind: "ok"; count: number } | { kind: "error" }>` (`requireAdmin("/admin/dashboard")`, `withUser` → `select public.admin_listen_pass_count(7) as count`). `PreviewResult.ok` thêm `mainIdea: (MainIdeaQuestion & { answer: number }) | null`: local đọc `path.join(contentRoot(), slug, "tests.json")` (JSON lỗi/thiếu → null), DB từ `payload.tests`. Dashboard + chuỗi `learners`, `listenPasses7d` trong `src/content/admin.ts`.
- **Kiểm tra:** `verify.mjs types test` → đạt.
- **AC:** ô dashboard, xem trước đủ bước.

### Bước 8 — E2E và tài liệu

- [ ] Xong
- **File:** `tests/e2e/e03-us02-listen-passes.spec.ts` (theo mẫu `e03-us04-player.spec.ts`, bài `standup-delay-b1`, helper `tests/e2e/helpers/*`); sửa `e03-us01-vocab.spec.ts` nếu dùng nút "Xem lại từ vựng" (đã bỏ — dùng mục "Từ vựng" trên thanh bước). Cập nhật đoạn "Trình phát chung" trong `docs/context/architecture.md` (2–3 câu: `LessonFlow`, `listen_pass`, `/api/listen-pass`, `pass` trong `/api/progress`).
- Tua tới cuối: `fill` thanh tua `aria-label="…"` của player bằng `durationMs`.
- **Kiểm tra:** chưa chạy được trong sandbox (cần DB + dev server) — ghi "chưa xác minh" trong báo cáo.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca |
| --- | --- | --- | --- |
| Thanh 7 bước, "Sắp có" | unit + e2e | `passes.test.ts`, spec | `stepStates`; thấy 7 nhãn, "Sắp có" ở Bài test và Tổng kết |
| Hướng dẫn mỗi lượt | e2e | spec | thấy title + guide lượt 1, 2, 3 |
| Lượt 1/3 tắt phụ đề, bật thì ghi lại | unit + e2e | `passes.test.ts`, spec | đặt localStorage `noidi.player.captions.listen-1`="en" trước khi mở → vẫn "Phụ đề: Tắt"; bật rồi xong lượt → DB `captions_used=true`; lượt 2 mặc định "Phụ đề: Tiếng Anh"; lượt 3 không có nút "Lặp câu" |
| Tự đánh giá 5 mức, lưu 2 lần | route + pgTAP + e2e | `listen-pass/route.test.ts`, spec | rating 30 → 400; đi hết 3 lượt → DB pass 1 rating 50, pass 3 rating 75 |
| Nhảy bài test sau lượt 1 | route + e2e | route test, spec | 409 khi 0; người học mới xong lượt 1 bấm "Bài dễ? Làm bài test luôn" → bước Bài test, DB `step='test'` |
| Thoát giữa lượt 2, vào lại đúng chỗ | e2e | spec | xong lượt 1, sang câu 3 ở lượt 2, chờ request `/api/progress`, reload → "Nghe 2" là bước đang xem, "Tiếp tục từ câu 3" |
| Dashboard 7 ngày | pgTAP + e2e | `12_listen_pass.test.sql`, spec | admin thấy ô "Lượt nghe hoàn thành (7 ngày)" với số ≥ 1 |
| Xem trước không ghi | e2e | spec | admin đi qua mọi bước, xong lượt 1–3, không có request `/api/listen-pass` hay `/api/progress` |
| TR: client tự gọi API nhảy lượt / gửi lặp | route + e2e + pgTAP | route test, spec | `page.request.post` `complete` pass 3 sau lượt 1 (Origin đúng) → 409, DB vẫn 1 dòng |
| TR: đáp án lọt xuống trình duyệt | e2e | spec | HTML trang học (`response.text()` của document) không chứa `"answer"` |
| TR: nghe lại lượt cũ đè vị trí | unit route + e2e | progress route test | pass 1 khi `listen_passes=1` không đổi `position_ms` |
| TR: bấm "Xong" hai lần | route | route test | lần hai → 409, `listen_pass` insert đúng 1 lần |
| TR: bài không có câu ý chính | unit + route | `passes.test.ts`, route test | `mainIdeaFrom` → null; pass 1 với `answer:null` → 204 |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên): `npm run db:check`, rồi e2e `e03-us02`, `e03-us01`, `e03-us03`, `e03-us04`, `e05-us01` trên build production (:8051, `APP_URL` override).

## 10. Không được làm

- Không sửa migration, `db/tests/12_listen_pass.test.sql`, `src/lib/db/types.ts`, `lesson.schema.json`.
- Không gửi `answer` của câu ý chính xuống client người học (props, JSON).
- Không thêm thư viện; không hex/px rời.
- Không đổi hành vi player ở tab Audio admin.

## 11. Câu hỏi còn mở

(không có)
