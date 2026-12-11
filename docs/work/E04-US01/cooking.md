---
id: E04-US01
status: implemented
implementer: story-implementer
updated: 2026-12-11
pr: https://github.com/votuandi/noidi/pull/28
---

# Cooking · E04-US01 · Trắc nghiệm có phát lại đoạn chứa đáp án

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Thêm trường tùy chọn `explanation` (giải thích tiếng Việt) cho `Mcq` trong `packages/lesson-schema/lesson.schema.json`, sinh lại kiểu TS, cập nhật pipeline Python (`tests.schema.json`, `prompts/tests.md`, `tests_workflow.py`, `package.py`) và ô sửa trong `TestsEditor`.
- Xây dựng `src/features/tests/` (logic thuần xáo trộn/chấm điểm/parser + `PracticeAudioBar`, `McqTest`, `TestStep`).
- Tạo route `POST /api/test-attempt` chấm MCQ ở server và lưu `public.test_attempt` (`type = 'mcq'`).
- Mở bước **Bài test** trong `StepBar` / `LessonFlow` cho người học (`/lesson/[slug]/learn`) và Xem trước admin (`/admin/lessons/[slug]/preview`); bắn `track("test_submitted", ...)` chỉ ở chế độ người học.
- Thêm nút **Làm thử trắc nghiệm** ngay mục Trắc nghiệm của Admin tab **Bài test** (`/admin/lessons/[slug]/tests`), đọc trực tiếp state `edits.mcq` đang sửa (không gọi API, không ghi DB).

**Không làm:**
- Không làm Điền từ (E04-US02), Chép chính tả (E04-US03), Tóm tắt (E04-US04), Tổng kết (E04-US05).
- Không tạo migration DB mới (bảng `public.test_attempt` + RLS đã có sẵn).
- Không thêm gói npm/pip hay biến môi trường mới.

## 2. Chuẩn bị (điều phối viên làm trước)

Không cần cài gói mới, không cần biến môi trường mới, không cần migration DB.

### Sự thật đã kiểm

- Bảng `public.test_attempt` (`db/migrations/20261107150000_baseline.sql:218-226`) đã có cột: `id uuid`, `user_id uuid`, `lesson_id uuid`, `type text check (type in ('mcq', 'gap', 'dictation'))`, `answers jsonb`, `score numeric(5, 2) check (score between 0 and 100)`, `created_at timestamptz`; RLS bật + GRANT cho `noidi_app`.
- Sự kiện analytics `test_submitted` (`src/lib/analytics/catalog.ts:37`) nhận `{ lesson_slug: string, lesson_version: number, type: "mcq" | "gap" | "dictation" | "summary", score: number }` với `score` trong `[0, 100]`.
- `useClipPlayer(audioRef)` (`src/features/vocab/use-clip-player.ts:4-73`) phát khoảng `{ startMs, endMs }` trên `<audio ref={audioRef} />`, tự dừng ở `endMs`, trả `{ playing, error, play, stop }` — tái sử dụng trực tiếp.
- Audio local admin phục vụ tại `/admin/lessons/${slug}/audio/file/audio.m4a?v=${encodeURIComponent(audio.createdAt)}` (`src/features/admin/data.ts:291`).

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json` | sửa | Thêm `explanation` tùy chọn vào `Mcq` | 1 |
| `packages/lesson-schema/src/lesson.generated.ts` | sửa (sinh) | Chạy script sinh kiểu TS từ schema | 1 |
| `packages/lesson-schema/fixtures/valid/mcq-co-giai-thich.json` | tạo | Fixture kiểm tra `Mcq.explanation` hợp lệ | 1 |
| `pipeline/src/noidi_pipeline/lesson/data/tests.schema.json` | sửa | Thêm `explanation` tùy chọn cho MCQ | 1 |
| `pipeline/src/noidi_pipeline/lesson/prompts/tests.md` | sửa | Yêu cầu sinh giải thích ngắn bằng tiếng Việt | 1 |
| `pipeline/src/noidi_pipeline/lesson/tests_workflow.py` | sửa | Chấp nhận `explanation` tùy chọn (≤ 400 ký tự) khi lưu/sinh | 1 |
| `pipeline/src/noidi_pipeline/lesson/package.py` | sửa | Đóng gói `explanation` nếu khác rỗng | 1 |
| `pipeline/tests/test_tests_workflow.py` | sửa | Thêm test `explanation` qua `tests-save` và `package` | 1 |
| `src/features/tests/mcq.ts` | tạo | Kiểu dữ liệu, trích xuất an toàn, xáo trộn, chấm điểm, parser | 2 |
| `src/features/tests/mcq.test.ts` | tạo | Unit test logic MCQ & parser | 2 |
| `src/app/api/test-attempt/route.ts` | tạo | Route POST chấm MCQ ở server và lưu `test_attempt` | 3 |
| `src/app/api/test-attempt/route.test.ts` | tạo | Route test bảo mật, chấm điểm, mã lỗi | 3 |
| `src/content/tests.ts` | tạo | Toàn bộ chuỗi chữ tiếng Việt của bước Bài test & Trắc nghiệm | 4 |
| `src/features/tests/components/practice-audio-bar.tsx` | tạo | Trình phát audio gọn (không phụ đề) cho Chế độ luyện | 4 |
| `src/features/tests/components/mcq-test.tsx` | tạo | Component Trắc nghiệm dùng chung (người học + preview/admin) | 4 |
| `src/features/tests/components/test-step.tsx` | tạo | Khung bước Bài test có thanh 4 phần | 4 |
| `src/features/listening/passes.ts` & `passes.test.ts` | sửa | Mở trạng thái hoạt động cho bước `test` trong `stepStates` | 5 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Thay `SoonStep` của `test` bằng `TestStep`, bắn analytics | 5 |
| `src/features/player/data.ts` | sửa | Trả `mcq: McqPublicQuestion[]` trong `getLearnLesson` | 5 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Truyền `mcq` vào `LessonFlow` | 5 |
| `src/features/admin/data.ts` | sửa | `getPreviewLesson` trả `previewMcq`; `getTestsTab` trả thêm `audioUrl`, `durationMs`, `segments` có `startMs/endMs/vi` | 5, 6 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | sửa | Truyền `mcq` + `previewMcq` vào `LessonFlow` | 5 |
| `src/content/admin.ts` | sửa | Thêm chuỗi chữ cho ô `explanation` và nút Làm thử | 6 |
| `src/features/admin/tests-state.ts` | sửa | Cho phép `explanation?: string` trong `TestsFile["mcq"][number]` | 6 |
| `src/app/admin/lessons/[slug]/tests/page.tsx` | sửa | Truyền `audioUrl`, `durationMs`, `segments` đủ thời gian & `vi` vào `TestsEditor` | 6 |
| `src/features/admin/components/tests-editor.tsx` | sửa | Thêm ô sửa `explanation` + nút/panel Làm thử dùng `McqTest` | 6 |

## 4. Dữ liệu

Không có migration SQL. Ghi vào `public.test_attempt` hiện có với `type = 'mcq'`, `score` là `numeric(5,2)` (0..100), và `answers` JSONB:

```ts
export type StoredMcqAnswers = {
  version: number;
  practiceMode: boolean;
  items: { id: string; selected: number; correct: boolean; segmentId: string }[];
};
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/test-attempt` | `POST` | Người học đã đăng nhập (`mode="learner"`) | `{ type: "mcq", slug: string, version: number, practiceMode: boolean, answers: Record<string, number> }` (tối đa 4096 byte) | `200` (`Cache-Control: no-store`): `{ score: number, correctCount: number, totalCount: number, results: McqResultItem[] }` | `403` sai Origin; `401` chưa đăng nhập; `413` > 4096 B; `404` slug sai định dạng hoặc bài không `published`; `400` JSON/trường thừa/thiếu câu/chỉ số ngoài `0..3`/version > published; `500` lỗi DB |

## 6. UI spec

### Màn hình 1 · Bước Bài test — `/lesson/[slug]/learn` và `/admin/lessons/[slug]/preview`

Layout cha: `max-w-3xl` trong `LearnPage` / `PreviewPage`, nằm trong vùng nội dung của `LessonFlow`.

Wireframe (375 px):

```
┌──────────────────────────────────┐
│ [Trắc nghiệm] [Điền từ·Sắp có]…  │  ← thanh cuộn ngang 4 phần (bg-mist)
├──────────────────────────────────┤
│ Trắc nghiệm                      │  ← font-display text-2xl
│ [ ] Chế độ luyện (nghe lại)      │  ← switch/checkbox ≥ 44px
│ ┌──────────────────────────────┐ │  ← chỉ hiện khi bật Chế độ luyện
│ │ ▶  ━━━━━●━━━━  0:12 / 1:05 1×│ │
│ └──────────────────────────────┘ │
│ ┌──────────────────────────────┐ │
│ │ Câu 1/3 · Ý chính            │ │
│ │ Câu hỏi…                     │ │
│ │ ○ Phương án 1                │ │  ← 4 lựa chọn đã xáo trộn
│ │ ○ Phương án 2                │ │
│ │ ○ Phương án 3                │ │
│ │ ○ Phương án 4                │ │
│ └──────────────────────────────┘ │
│ [          Nộp bài             ] │  ← Button tone="blue", w-full sm:w-auto
└──────────────────────────────────┘
```

Sau khi nộp (375 px):

```
┌──────────────────────────────────┐
│ Kết quả: 2/3 câu đúng · 67%      │  ← thẻ tóm tắt bg-white border-ink/10
│ [ Làm lại ]                      │  ← Button tone="outlineInk"
├──────────────────────────────────┤
│ ┌──────────────────────────────┐ │
│ │ Câu 2/3 · Chi tiết [✗ Chưa đúng]│
│ │ Câu hỏi…                     │ │
│ │ (✓) Phương án đúng (border-good)│
│ │ (✗) Bạn chọn (border-bad)    │ │
│ │ ── Giải thích ────────────── │ │
│ │ <giải thích tiếng Việt>      │ │
│ │ ── Đoạn bằng chứng ───────── │ │
│ │ "English sentence…" (en)     │ │
│ │ Bản dịch tiếng Việt          │ │
│ │ [ 🔊 Nghe lại đoạn này ]     │ │
│ └──────────────────────────────┘ │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Khối bọc `section` `rounded-3xl bg-mist p-5 sm:p-8 flex flex-col gap-6`; mỗi thẻ câu `rounded-2xl bg-white p-5 flex flex-col gap-4 border border-ink/10` |
| Khoảng cách | Khối chính `gap-6` (24 px); trong thẻ câu `gap-4` (16 px); các lựa chọn `gap-3` (12 px) |
| Màu | Nền khung `bg-mist`, thẻ `bg-white`, chữ chính `text-ink`, phụ `text-ink-soft`; chọn `border-azure ring-2 ring-azure bg-mist/40`; đúng `border-good bg-good/10 text-good`; sai `border-bad bg-bad/10 text-bad`; nhãn làm thử `bg-sun/40 text-ink` |
| Kiểu chữ | Tiêu đề phần `font-display text-2xl font-bold text-ink`; số điểm `font-display text-2xl font-extrabold text-ink`; câu hỏi `text-base font-semibold text-ink`; phương án `text-base text-ink`; giải thích `text-sm text-ink leading-relaxed`; câu bằng chứng tiếng Anh `lang="en" text-base font-medium text-ink`; dịch `text-sm text-ink-soft` |
| Bo góc, bóng | Khung `rounded-3xl`, thẻ `rounded-2xl`, nút `rounded-full`, không thêm bóng thừa |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`), `useClipPlayer` (`src/features/vocab/use-clip-player.ts`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), icon `lucide-react` (`CheckCircle2`, `XCircle`, `Volume2`, `Square`, `Play`, `Pause`, `RotateCcw`, `Eye`) |
| Trạng thái | **Chưa chọn đủ:** nút Nộp bài `disabled` (`opacity-50 cursor-not-allowed`) + ghi chú số câu đã chọn (`Đã chọn X/Y câu`). **Đang nộp:** nút ghi `Đang chấm…`, `disabled`. **Lỗi nộp:** `role="alert"` màu `text-bad` + nút `Thử lại`. **Đang phát bằng chứng:** nút đổi nhãn `Dừng` + icon `Square`, bấm lại để dừng; bấm câu khác tự dừng câu cũ. **Lỗi audio:** thông báo nhỏ `text-bad` dưới nút phát. **Rỗng (bài chưa có câu MCQ):** thẻ thông báo `Bài này chưa có câu hỏi trắc nghiệm.` |
| Responsive | 375 px: thanh 4 phần cuộn ngang `overflow-x-auto`, nút Nộp bài / Làm lại `w-full`; 768 px & 1280 px: nút `sm:w-auto`, thanh đầu căn ngang `sm:flex-row sm:items-center sm:justify-between` |
| Chuyển động | `motion/react` `initial={{ opacity: 0, y: reduced ? 0 : 8 }}` `animate={{ opacity: 1, y: 0 }}` `transition={reduced ? { duration: 0.2 } : { type: "spring", bounce: 0, duration: 0.35 }}` khi hiện khối kết quả và thanh audio chế độ luyện; nhấn lựa chọn `active:scale-[0.99] transition-transform duration-100 motion-reduce:transform-none` |
| A11y | Mỗi câu bọc `<fieldset>` + `<legend>`; radio input `sr-only peer` với label `min-h-11` và `peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-tangerine`; đúng/sai luôn có icon + nhãn chữ; nút phát audio có `aria-pressed={isPlaying}`; khối tóm tắt kết quả có `role="status"` và focus vào heading kết quả sau khi nộp; tiếng Anh đặt `lang="en"` |
| Chữ trên giao diện | Xem bảng chuỗi chính xác ở Bước 4 (`src/content/tests.ts`) |

### Màn hình 2 · Admin tab Bài test → Làm thử — `/admin/lessons/[slug]/tests`

Đặt trong `McqSection` của `TestsEditor`:
- Ngay cạnh nút `Sinh lại phần này` ở đầu mục Trắc nghiệm: thêm `Button` tone `mist` nhãn `Làm thử trắc nghiệm` (khi đang mở đổi nhãn `Đóng làm thử`).
- Khi bật: hiển thị khung `<McqTest mode="preview" ... />` ngay dưới tiêu đề mục Trắc nghiệm (trên danh sách form sửa), đọc trực tiếp `edits.mcq` hiện tại và `segments` (`startMs`, `endMs`, `text`, `vi`) + `audioUrl` local.
- Trong mỗi thẻ câu MCQ của `McqSection`: thêm `<label>` `Giải thích tiếng Việt (tùy chọn)` + `<textarea rows={2} maxLength={400} />` ngay dưới ô `Trích dẫn bằng chứng`.

## 7. Các bước thực hiện

### Bước 1 — Schema bài học và Pipeline Python (`explanation` tùy chọn)

- [x] Xong
- **File:** `packages/lesson-schema/lesson.schema.json` (sửa), `packages/lesson-schema/src/lesson.generated.ts` (sinh lại), `packages/lesson-schema/fixtures/valid/mcq-co-giai-thich.json` (tạo), `pipeline/src/noidi_pipeline/lesson/data/tests.schema.json` (sửa), `pipeline/src/noidi_pipeline/lesson/prompts/tests.md` (sửa), `pipeline/src/noidi_pipeline/lesson/tests_workflow.py` (sửa), `pipeline/src/noidi_pipeline/lesson/package.py` (sửa), `pipeline/tests/test_tests_workflow.py` (sửa).
- **Làm gì:**
  1. Trong `packages/lesson-schema/lesson.schema.json` mục `definitions.Mcq.properties`, thêm `"explanation": { "$ref": "#/definitions/NonEmptyText", "description": "Giải thích ngắn bằng tiếng Việt" }` (không đưa vào `required`). Chạy `node packages/lesson-schema/scripts/generate.mjs` (hoặc script tương ứng trong `packages/lesson-schema/package.json`) để cập nhật `src/lesson.generated.ts`. Tạo fixture hợp lệ `packages/lesson-schema/fixtures/valid/mcq-co-giai-thich.json` (dựa trên `standup-delay-b1.json` thêm `explanation` tiếng Việt cho ít nhất 1 câu MCQ).
  2. Trong `pipeline/src/noidi_pipeline/lesson/data/tests.schema.json`, thêm `"explanation": { "type": "string" }` vào `properties.mcq.items.properties` (không bắt buộc).
  3. Trong `pipeline/src/noidi_pipeline/lesson/prompts/tests.md`, bổ sung yêu cầu ngắn gọn: viết thêm `explanation` (1–2 câu tiếng Việt giải thích vì sao đáp án đúng dựa trên câu bằng chứng).
  4. Trong `pipeline/src/noidi_pipeline/lesson/tests_workflow.py` (`validate_edits` khoảng dòng 86–90): nếu `'explanation' in item` và `item['explanation'] is not None`: kiểm `isinstance(item['explanation'], str)` và `len(item['explanation'].strip()) <= 400`; nếu rỗng sau strip thì xóa khóa `explanation` hoặc lưu chuỗi đã strip khi `tests-save`.
  5. Trong `pipeline/src/noidi_pipeline/lesson/package.py` (dòng 40–41): với mỗi `q` trong `packed_tests['mcq']`, nếu `explanation` có mặt và `str(q['explanation']).strip()` khác rỗng thì giữ bản `.strip()`, ngược lại `q.pop('explanation', None)`.
  6. Thêm test trong `pipeline/tests/test_tests_workflow.py`: lưu `explanation` qua `tests-save`, bỏ qua khi rỗng, từ chối khi > 400 ký tự, và `package` giữ `explanation` hợp lệ đạt JSON Schema.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs schema` và `node scripts/agents/verify.mjs pipeline` → đều pass (exit 0).
- **AC:** AC 3 (giải thích tiếng Việt).

### Bước 2 — Logic thuần trắc nghiệm (`src/features/tests/mcq.ts`) và unit test

- [x] Xong
- **File:** `src/features/tests/mcq.ts` (tạo), `src/features/tests/mcq.test.ts` (tạo).
- **Tạo ra:**
  - `export type McqKind = "main-idea" | "detail" | "inference";`
  - `export type McqPublicQuestion = { id: string; kind: McqKind; question: string; options: [string, string, string, string] };`
  - `export type McqFullQuestion = McqPublicQuestion & { answer: number; segmentId: string; startMs: number; endMs: number; explanation?: string };`
  - `export type McqSegmentRef = { id: string; text: string; vi?: string; startMs: number; endMs: number };`
  - `export type McqResultItem = { id: string; selected: number; answer: number; correct: boolean; explanation: string; segmentId: string; startMs: number; endMs: number; evidenceText: string; evidenceVi: string | null };`
  - `export type McqGradeResponse = { score: number; correctCount: number; totalCount: number; results: McqResultItem[] };`
  - `export type McqAttemptBody = { type: "mcq"; slug: string; version: number; practiceMode: boolean; answers: Record<string, number> };`
  - `export function fullMcqFrom(payload: unknown): McqFullQuestion[]`
  - `export function publicMcqFrom(payload: unknown): McqPublicQuestion[]` (chỉ giữ `id, kind, question, options`, tuyệt đối không copy `answer`/`segmentId`/`startMs`/`endMs`/`explanation`)
  - `export function shuffleIndices(rng?: () => number): [number, number, number, number]` (Fisher–Yates trên `[0, 1, 2, 3]`)
  - `export function createShuffleMap(questions: readonly Pick<McqPublicQuestion, "id">[], rng?: () => number): Record<string, [number, number, number, number]>`
  - `export function gradeMcq(questions: readonly McqFullQuestion[], answers: Record<string, number>, segments: readonly McqSegmentRef[]): McqGradeResponse`
  - `export function parseMcqAttemptBody(text: string): McqAttemptBody | null`
- **Làm gì:**
  - `gradeMcq`: tính `correctCount`, `totalCount = questions.length`, `score = totalCount ? Math.round((correctCount / totalCount) * 10000) / 100 : 0`. Với mỗi câu tìm `seg = segments.find(s => s.id === q.segmentId)`. `explanation` ưu tiên `q.explanation?.trim()`, fallback `seg?.vi?.trim() ?? ""`. `startMs`/`endMs` lấy từ `q.startMs`/`q.endMs` (nếu không hợp lệ thì fallback `seg?.startMs ?? 0`, `seg?.endMs ?? 0`). `evidenceText = seg?.text ?? ""`, `evidenceVi = seg?.vi?.trim() || null`.
  - `parseMcqAttemptBody`: kiểm JSON object không phải mảng, đúng chính xác 5 khóa `["type", "slug", "version", "practiceMode", "answers"]` (từ chối mọi khóa thừa như `score`), `type === "mcq"`, `slug` khớp `/^[a-z0-9]+(-[a-z0-9]+)*$/` (≤ 80 ký tự), `version` là `Number.isSafeInteger` ≥ 1, `practiceMode` là `boolean`, `answers` là plain object có 1..20 khóa, mỗi khóa khớp `/^q[1-9][0-9]*$/`, mỗi giá trị là số nguyên `0..3`.
  - `mcq.test.ts`: kiểm tra `publicMcqFrom` không chứa `answer`/`segmentId`, `shuffleIndices` bảo toàn đủ 4 phần tử và thay đổi theo RNG, `gradeMcq` tính đúng điểm (ví dụ 2/3 → `66.67`) và fallback `segment.vi`, `parseMcqAttemptBody` từ chối `score`, khóa thừa, chỉ số `-1`/`4`/`1.5`, slug xấu.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass.
- **AC:** AC 1, AC 3, Trọng tâm review #1, #2.

### Bước 3 — API chấm điểm và lưu `POST /api/test-attempt`

- [x] Xong
- **File:** `src/app/api/test-attempt/route.ts` (tạo), `src/app/api/test-attempt/route.test.ts` (tạo).
- **Dùng:** `readLimited` (`src/lib/http/read-limited.ts`), `resolveAppOrigin` (`src/lib/auth/origin.ts`), `getCurrentUser` (`@/lib/auth/session`), `withUser` (`@/lib/db`), `fullMcqFrom`, `gradeMcq`, `parseMcqAttemptBody` (`src/features/tests/mcq.ts`), `segmentsFromPayload` (`src/features/player/controls.ts`).
- **Làm gì:**
  1. Theo đúng mẫu `src/app/api/listen-pass/route.ts`:
     - Kiểm `Origin === resolveAppOrigin(new URL(request.url).origin)` → sai trả `403`.
     - Kiểm `getCurrentUser()` → null trả `401`.
     - `readLimited(request, 4096)` → null trả `413`.
     - `parseMcqAttemptBody(text)` → null: nếu JSON hợp lệ có `slug` sai định dạng trả `404`, ngược lại `400`.
  2. Trong `withUser(user, async db => ...)`:
     - Tìm bài: `select id, coalesce(published_version, version) as published from public.lesson where slug = $1 and status = 'published'` → không có trả `404`.
     - Nếu `body.version > lesson.published` trả `400`.
     - Kiểm phiên bản đã ghim từ `lesson_progress` (`select content_version, completed_at from public.lesson_progress where user_id = $1 and lesson_id = $2`): nếu `completed_at === null && content_version !== null && content_version <= lesson.published`, dùng `pinnedVersion = content_version`, ngược lại dùng `body.version`.
     - Đọc `payload` từ `public.lesson_content where lesson_id = $1 and version = $2` → không có trả `400`.
     - Trích `questions = fullMcqFrom(content.payload)` và `segments = segmentsFromPayload(content.payload)?.segments ?? []`. Nếu `questions.length === 0` trả `404`.
     - Kiểm tập khóa của `body.answers` khớp **chính xác** tập `q.id` của `questions` (không thiếu câu, không thừa câu lạ) → sai trả `400`.
     - Gọi `result = gradeMcq(questions, body.answers, segments)`.
     - Lưu DB: `insert into public.test_attempt (user_id, lesson_id, type, answers, score) values ($1, $2, 'mcq', $3::jsonb, $4)` với `answers = { version: pinnedVersion, practiceMode: body.practiceMode, items: result.results.map(r => ({ id: r.id, selected: r.selected, correct: r.correct, segmentId: r.segmentId })) }`.
     - Trả `Response.json(result, { status: 200, headers: { "Cache-Control": "no-store" } })`.
  3. Viết `route.test.ts` theo mẫu `src/app/api/listen-pass/route.test.ts`: kiểm 403/401/413/404/400 (kèm case gửi `score: 100`, thiếu câu, thừa câu, bài chưa published), kiểm chấm đúng ở server theo phiên bản đã ghim, kiểm `insert into public.test_attempt` ghi đúng `answers` + `score`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` và `node scripts/agents/verify.mjs types` → pass.
- **AC:** AC 4, Trọng tâm review #1.

### Bước 4 — Copy tiếng Việt & UI Trắc nghiệm (`PracticeAudioBar`, `McqTest`, `TestStep`)

- [x] Xong
- **File:** `src/content/tests.ts` (tạo), `src/features/tests/components/practice-audio-bar.tsx` (tạo), `src/features/tests/components/mcq-test.tsx` (tạo), `src/features/tests/components/test-step.tsx` (tạo).
- **Dùng:** `Button` (`@/components/ui/button`), `StateNotice` (`@/features/admin/components/state-notice`), `useClipPlayer` (`@/features/vocab/use-clip-player`), `formatDuration` (`@/features/library/filters`), `createShuffleMap`, `gradeMcq`, các kiểu từ `../mcq`.
- **Skill:** `react-best-practices` (`rerender-derived-state-no-effect`, `rerender-functional-setstate`), `composition-patterns` (tách rõ `PracticeAudioBar` và `McqTest`, tránh boolean prop thừa bằng `mode: "learner" | "preview"` + `onSubmit`).
- **Làm gì:**
  1. `src/content/tests.ts`: định nghĩa `testsCopy` chứa đúng các chuỗi tiếng Việt:
     - Phần bài test: `parts: { mcq: "Trắc nghiệm", gaps: "Điền từ", dictation: "Chép chính tả", summary: "Tóm tắt" }`, `partNav: "Các phần của bài test"`, `soon: "Sắp có"`.
     - Trắc nghiệm: `mcqTitle: "Trắc nghiệm"`, `mcqGuide: "Chọn đáp án đúng nhất cho từng câu. Mặc định tắt audio để đo đúng khả năng nhớ sau khi nghe."`, `kinds: { "main-idea": "Ý chính", detail: "Chi tiết", inference: "Suy luận" }`, `questionCounter: (i: number, n: number) => \`Câu ${i}/${n}\``, `practiceLabel: "Chế độ luyện (cho nghe lại audio)"`, `practiceHint: "Audio không kèm phụ đề để bạn vẫn luyện tai."`, `practicePlay: "Phát bài nghe"`, `practicePause: "Tạm dừng"`, `practiceSpeed: (s: number) => \`Tốc độ ${s}×\``, `practiceSeek: "Tua vị trí bài nghe"`, `audioError: "Không phát được audio. Thử lại sau."`, `answeredCount: (done: number, total: number) => \`Đã chọn ${done}/${total} câu\``, `submit: "Nộp bài"`, `submitting: "Đang chấm…"`, `submitError: "Chưa nộp được bài. Kiểm tra mạng và thử lại."`, `retry: "Thử lại"`, `resultHeading: "Kết quả trắc nghiệm"`, `resultSummary: (c: number, t: number, s: number) => \`${c}/${t} câu đúng · ${Math.round(s)}%\``, `retake: "Làm lại"`, `correctBadge: "Đúng"`, `wrongBadge: "Chưa đúng"`, `correctOptionTag: "Đáp án đúng"`, `yourChoiceTag: "Bạn chọn"`, `explanationLabel: "Giải thích"`, `evidenceLabel: "Đoạn bằng chứng"`, `replayEvidence: "Nghe lại đoạn này"`, `stopEvidence: "Dừng"`, `noAudioNotice: "Chưa có audio để phát đoạn bằng chứng."`, `empty: "Bài này chưa có câu hỏi trắc nghiệm."`, `previewBanner: "Chế độ làm thử — không lưu kết quả."`.
  2. `practice-audio-bar.tsx`: `"use client"`, props `{ audioUrl: string; durationMs: number; active: boolean }`. Chỉ dùng `<audio>`, nút Play/Pause (`min-h-11 min-w-11`), `<input type="range">` tua vị trí, hiển thị thời gian `formatDuration`, nút xoay vòng tốc độ `[0.75, 1, 1.25]` (`preservesPitch = true`), KHÔNG có phụ đề. Khi `active === false` hoặc unmount thì tự `pause()`.
  3. `mcq-test.tsx`: `"use client"`, props:
     ```ts
     export type McqTestProps = {
       questions: McqPublicQuestion[];
       audioUrl: string | null;
       durationMs: number;
       mode: "learner" | "preview";
       onSubmit: (answers: Record<string, number>, practiceMode: boolean) => Promise<McqGradeResponse>;
     };
     ```
     - Khởi tạo `orderMap` bằng thứ tự mặc định `[0, 1, 2, 3]` ở SSR rồi xáo trộn ngay trong `useEffect` (tránh hydration mismatch) và xáo trộn lại mỗi lần bấm **Làm lại** (khi bấm Làm lại: `stop()` clip player, reset `selected`, `result`, `error`, tăng `attemptKey` để tạo hoán vị mới).
     - Khi nộp thành công: `stop()` clip player (và tắt `practiceMode` để dừng audio luyện), hiển thị thẻ kết quả, focus vào heading kết quả, hiển thị đúng/sai, giải thích tiếng Việt, hộp đoạn bằng chứng (`lang="en"` + `evidenceVi`), nút **Nghe lại đoạn này** gọi `play(item.id, { startMs: item.startMs, endMs: item.endMs })` (khi `audioUrl` khác null và `endMs > startMs`).
     - Dùng `<audio ref={clipAudioRef} src={audioUrl ?? undefined} preload="metadata" className="hidden" />` riêng cho `useClipPlayer`.
  4. `test-step.tsx`: `"use client"`, render thanh 4 phần (`Trắc nghiệm` đang chọn; 3 phần còn lại disabled kèm badge `Sắp có`), render `<McqTest ... />`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` và `node scripts/agents/verify.mjs lint` → pass.
- **AC:** AC 1, AC 2, AC 3, Trọng tâm review #3, #4.

### Bước 5 — Mở bước Bài test cho Người học & Xem trước Admin

- [x] Xong
- **File:** `src/features/listening/passes.ts` (sửa), `src/features/listening/passes.test.ts` (sửa), `src/features/listening/components/lesson-flow.tsx` (sửa), `src/features/player/data.ts` (sửa), `src/app/(app)/lesson/[slug]/learn/page.tsx` (sửa), `src/features/admin/data.ts` (sửa `getPreviewLesson`), `src/app/admin/lessons/[slug]/preview/page.tsx` (sửa).
- **Dùng:** `publicMcqFrom`, `fullMcqFrom`, `gradeMcq`, `McqPublicQuestion`, `McqFullQuestion`, `McqGradeResponse`, `TestStep`, `track`.
- **Làm gì:**
  1. `passes.ts` (`stepStates`, dòng 15): đổi `test` thành `{ status: p.step === "test" ? "current" : mode === "preview" || p.listenPasses >= 1 ? "open" : "locked", enabled: mode === "preview" || p.listenPasses >= 1 || p.step === "test" }`. Cập nhật `passes.test.ts` kiểm thêm `states.test.status`.
  2. `src/features/player/data.ts` (`getLearnLesson`): trả thêm `mcq: publicMcqFrom(content?.payload)` trong `LearnResult`.
  3. `src/app/(app)/lesson/[slug]/learn/page.tsx`: truyền `mcq={result.mcq}` vào `LessonFlow`.
  4. `src/features/admin/data.ts` (`getPreviewLesson`):
     - Với `source === "db"`: trích `previewMcq = fullMcqFrom(stored.content?.payload)`.
     - Với `source === "local"`: từ `tests.json` (nếu có) + `lesson.segments` (đã có `startMs/endMs/text/vi`), dựng `previewMcq: McqFullQuestion[]` (ánh xạ `startMs`/`endMs` theo `segmentId`).
     - Trả `previewMcq` trong `PreviewResult`.
  5. `src/app/admin/lessons/[slug]/preview/page.tsx`: truyền `mcq={result.previewMcq.map(({ id, kind, question, options }) => ({ id, kind, question, options }))}` và `previewMcq={result.previewMcq}` vào `LessonFlow`.
  6. `src/features/listening/components/lesson-flow.tsx`: nhận `mcq: McqPublicQuestion[]` và `previewMcq?: McqFullQuestion[]`; thay `<SoonStep step="test" />` (chỉ giữ `SoonStep` cho `summary`) bằng `<TestStep ... />`. Callback `onSubmit`:
     - `mode === "learner"`: `POST /api/test-attempt` với `{ type: "mcq", slug: lesson.slug, version, practiceMode, answers }`; nếu `!response.ok` ném lỗi; nếu `200`, parse JSON `McqGradeResponse`, gọi `if (version !== null) track("test_submitted", { lesson_slug: lesson.slug, lesson_version: version, type: "mcq", score: graded.score })`, trả `graded`.
     - `mode === "preview"`: trả `Promise.resolve(gradeMcq(previewMcq ?? [], answers, lesson.segments))` (tuyệt đối không `fetch`, không `track`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` và `node scripts/agents/verify.mjs test` → pass.
- **AC:** AC 1–4, Trọng tâm review #2, #3.

### Bước 6 — Admin tab Bài test: ô sửa `explanation` và nút Làm thử trắc nghiệm

- [x] Xong
- **File:** `src/content/admin.ts` (sửa), `src/features/admin/tests-state.ts` (sửa), `src/features/admin/data.ts` (sửa `getTestsTab`), `src/app/admin/lessons/[slug]/tests/page.tsx` (sửa), `src/features/admin/components/tests-editor.tsx` (sửa).
- **Dùng:** `McqTest`, `gradeMcq`, `McqFullQuestion`, `McqSegmentRef`.
- **Làm gì:**
  1. `src/content/admin.ts` (`testsTab`): thêm `explanation: "Giải thích tiếng Việt (tùy chọn)"`, `tryMcq: "Làm thử trắc nghiệm"`, `closeTryMcq: "Đóng làm thử"`.
  2. `src/features/admin/tests-state.ts`: thêm `explanation?: string` vào `TestsFile["mcq"][number]`; trong hàm `testsFile(v)` chấp nhận `q.explanation === undefined || typeof q.explanation === "string"`.
  3. `src/features/admin/data.ts` (`getTestsTab`): đọc thêm `annotations.json` an toàn (không lỗi nếu thiếu) để lấy `vi` theo `segmentId`, và trả thêm `audioUrl: audio ? \`/admin/lessons/${slug}/audio/file/audio.m4a?v=${encodeURIComponent(audio.createdAt)}\` : null`, `durationMs: audio?.durationMs ?? 0`, `annotationsVi: Record<string, string>`.
  4. `src/app/admin/lessons/[slug]/tests/page.tsx`: mở rộng `segments` gồm `{ id, text, words, startMs, endMs, vi }`; truyền thêm `audioUrl={data.audioUrl}` và `durationMs={data.durationMs}` vào `TestsEditor`.
  5. `src/features/admin/components/tests-editor.tsx`:
     - Mở rộng `TestsSegment` thêm `startMs: number; endMs: number; vi?: string`.
     - Trong `McqSection`: thêm ô `<textarea>` cho `q.explanation ?? ""` (`maxLength={400}`, `rows={2}`). Thêm state `trying` (`boolean`) và nút `Button tone="mist"` nhãn `copy.tryMcq` / `copy.closeTryMcq` cạnh `Heading`.
     - Khi `trying === true`: chuyển đổi `value` (`edits.mcq` hiện tại) + `segments` thành `McqFullQuestion[]` (ánh xạ `startMs`/`endMs` từ `segments.find(s => s.id === q.segmentId)`), render `<McqTest mode="preview" audioUrl={audioUrl} durationMs={durationMs} questions={...} onSubmit={async (answers) => gradeMcq(fullQuestions, answers, segments)} />`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs` (lint, types, test, schema, pipeline) → pass hết.
- **AC:** AC 3, AC 4, User journey Admin, Trọng tâm review #3, #5.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1: Xáo trộn phương án mỗi lần làm | unit | `src/features/tests/mcq.test.ts` | `shuffleIndices` giữ đủ 4 phần tử, cho thứ tự khác với RNG khác; ánh xạ ngược về chỉ số gốc chính xác |
| AC 2: Ẩn audio mặc định, bật Chế độ luyện thì nghe được | UI (Playwright) | kiểm tra Pha 3b | Mở bước Bài test: mặc định không có thanh phát audio; bật "Chế độ luyện" thấy thanh audio không phụ đề |
| AC 3: Giải thích tiếng Việt + phát đúng đoạn bằng chứng | unit + pytest + UI | `src/features/tests/mcq.test.ts`, `pipeline/tests/test_tests_workflow.py` | Ưu tiên `explanation`, fallback `segment.vi`; pipeline lưu & đóng gói `explanation`; bấm "Nghe lại đoạn này" phát đúng câu |
| AC 4: Lưu `test_attempt` cho learner, không cho admin | route test + UI | `src/app/api/test-attempt/route.test.ts` | Learner gọi POST → insert `test_attempt` với `answers` + `score`; admin Làm thử không gọi POST |
| Review #1: Client gửi `score` / đáp án sai / bài draft | route test + unit | `src/app/api/test-attempt/route.test.ts`, `mcq.test.ts` | Từ chối trường `score` (400), chỉ số ngoài 0..3 (400), thiếu/thừa câu (400), bài chưa published (404), tính điểm từ phiên bản ghim |
| Review #2: Không lộ đáp án cho learner trước khi nộp | unit | `src/features/tests/mcq.test.ts` | `publicMcqFrom` không có `answer`, `segmentId`, `startMs`, `endMs`, `explanation` |
| Review #3: Admin Làm thử không gọi API / không track | UI (Playwright) | kiểm tra Pha 3b | Theo dõi network trong `/admin/lessons/[slug]/tests`: nộp bài Làm thử không có request `/api/test-attempt` |
| Review #4: Chuyển câu nghe lại / unmount dừng audio cũ | unit / UI | kiểm tra Pha 3b | Bấm "Nghe lại đoạn này" ở câu 1 rồi câu 2 → nút câu 1 tự về trạng thái dừng |
| Review #5: Admin sửa form rồi Làm thử thấy ngay chưa cần Lưu | UI (Playwright) | kiểm tra Pha 3b | Sửa câu hỏi/giải thích trong `TestsEditor`, bấm "Làm thử trắc nghiệm" → thấy nội dung mới ngay |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên chạy sau khi implement xong): `node scripts/agents/verify.mjs build` và kiểm tra UI bằng Playwright MCP (375 / 768 / 1280 px).

## 10. Không được làm

- Không sửa `db/migrations/` hay tạo migration mới.
- Không thêm gói npm/pip hoặc biến môi trường mới.
- Không gửi `answer`/`segmentId`/`explanation` xuống client trong `getLearnLesson`.
- Không dùng hex màu hay px rời trong component; chỉ dùng token trong `src/app/globals.css`.
- Không commit/push trong bước implement.

## 11. Câu hỏi còn mở

(Rỗng.)
