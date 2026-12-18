---
id: E04-US03
status: implemented
implementer: story-implementer
updated: 2026-12-18
pr: https://github.com/votuandi/noidi/pull/30
---

# Cooking · E04-US03 · Chép chính tả từng câu

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Module thuần `src/features/tests/dictation.ts` + unit test `dictation.test.ts`: chuẩn hóa văn bản/viết tắt 2 chiều, căn chuỗi theo từ (Levenshtein), phân loại 5 loại lỗi nghe, tính điểm câu/bài, tính khoảng audio `[startMs, endMs]` từng lỗi, parser body gửi API.
- Mở rộng `useClipPlayer` hỗ trợ `playbackRate` (`1` / `0.75`, `preservesPitch = true`).
- Mở rộng `POST /api/test-attempt` + `route.test.ts` hỗ trợ `type: "dictation"`.
- Component dùng chung `src/features/tests/components/dictation-test.tsx` + chuỗi `src/content/tests.ts` & `src/content/admin.ts`.
- Bật tab **Chép chính tả** trong `TestStep`, nối vào `LessonFlow`, loader trang học và trang xem trước admin.
- Bổ sung nút **Thêm câu** (tối đa 5) và **Làm thử** (kèm word timings) trong `DictationSection` của `TestsEditor`.

**Không làm:**
- Migration DB mới, sửa `lesson.schema.json`, thêm thư viện npm, tổng kết điểm 4 phần (E04-US05), chấm tóm tắt (E04-US04), gọi LLM.

## 2. Chuẩn bị (điều phối viên làm trước)

Không cần gói npm mới, biến môi trường mới, hay dịch vụ ngoài mới.

### Sự thật đã kiểm

- `public.test_attempt` đã có `type text not null check (type in ('mcq', 'gap', 'dictation'))`, `answers jsonb`, `score numeric` với RLS + pgTAP (`db/migrations/20261107150000_baseline.sql:218-229`).
- `TEST_TYPES` trong `src/lib/analytics/catalog.ts:7` đã chứa `"dictation"`.
- `packages/lesson-schema/lesson.schema.json:422-439`: mỗi mục `tests.dictation[]` có `{ id: "^d[1-9][0-9]*$", segmentId }`, số lượng 3–5.
- `PlayerSegment.words` (`src/features/player/controls.ts:1`) đã có `{ t, s, e, stress, weak, linkNext }`.
- `data.audio?.lines` trong `src/app/admin/lessons/[slug]/tests/page.tsx:32` có `l.words` gồm `{ t, s, e }`.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/features/tests/dictation.ts` | tạo | Chuẩn hóa, viết tắt, Levenshtein, phân loại lỗi, tính điểm, khoảng audio, parser body | 1 |
| `src/features/tests/dictation.test.ts` | tạo | Unit test cho mọi AC và ca biên | 1 |
| `src/features/vocab/use-clip-player.ts` | sửa | Thêm tùy chọn `playbackRate` (mặc định `1`, `preservesPitch = true`) | 2 |
| `src/app/api/test-attempt/route.ts` | sửa | Thêm nhánh chấm & lưu `type: "dictation"` | 2 |
| `src/app/api/test-attempt/route.test.ts` | sửa | Thêm test route cho `type: "dictation"` và trọng tâm review | 2 |
| `src/content/tests.ts` | sửa | Thêm chuỗi tiếng Việt cho Chép chính tả | 3 |
| `src/content/admin.ts` | sửa | Thêm chuỗi `tryDictation`, `closeTryDictation`, `addSentence` | 3 |
| `src/features/tests/components/dictation-test.tsx` | tạo | UI Chép chính tả dùng chung (người học + preview + admin Làm thử) | 3 |
| `src/features/tests/components/test-step.tsx` | sửa | Bật tab `dictation`, gắn `DictationTest` | 4 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Truyền `dictation`, `dictationSegments`, `submitDictation` + `track("test_submitted")` | 4 |
| `src/features/player/data.ts` | sửa | Trả `dictation: publicDictationFrom(content?.payload)` | 4 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Truyền `dictation={result.dictation}` vào `LessonFlow` | 4 |
| `src/features/admin/data.ts` | sửa | Trả `previewDictation` cho `/admin/lessons/[slug]/preview` | 4 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | sửa | Truyền `dictation={result.previewDictation}` vào `LessonFlow` | 4 |
| `src/app/admin/lessons/[slug]/tests/page.tsx` | sửa | Truyền thêm `wordTimings` (t, s, e) trong `segments` | 5 |
| `src/features/admin/components/tests-editor.tsx` | sửa | Thêm nút **Làm thử** và **Thêm câu** (tối đa 5) vào `DictationSection` | 5 |

## 4. Dữ liệu

Không có migration SQL. `public.test_attempt.answers` khi `type = 'dictation'` lưu JSON theo `StoredDictationAnswers`:

```ts
export type DictationErrorKind =
  | "missing-final-sound"
  | "missing-function-word"
  | "missing-word"
  | "wrong-word"
  | "extra-word";

export type DictationWordTiming = {
  t: string;
  s: number;
  e: number;
  weak?: boolean;
};

export type DictationSegment = {
  id: string;
  speaker?: string | null;
  text: string;
  startMs: number;
  endMs: number;
  words: readonly DictationWordTiming[];
};

export type DictationPublicItem = {
  id: string;
  segmentId: string;
};

export type DictationDiffToken =
  | { status: "correct"; text: string; refIndex: number }
  | {
      status: "missing" | "wrong" | "extra";
      errorIndex: number;
      kind: DictationErrorKind;
      expected: string | null;
      actual: string | null;
      startMs: number;
      endMs: number;
    };

export type DictationErrorItem = {
  id: string; // `${itemId}-e${index + 1}`
  kind: DictationErrorKind;
  expected: string | null;
  actual: string | null;
  refIndex: number | null;
  startMs: number;
  endMs: number;
  explanation: string;
};

export type DictationResultItem = {
  id: string;
  segmentId: string;
  input: string;
  score: number;
  correctCount: number;
  totalRefWords: number;
  totalInputWords: number;
  tokens: DictationDiffToken[];
  errors: DictationErrorItem[];
};

export type DictationGradeResponse = {
  score: number;
  totalSentences: number;
  totalErrors: number;
  byKind: Partial<Record<DictationErrorKind, number>>;
  results: DictationResultItem[];
};

export type StoredDictationAnswers = {
  version: number;
  items: {
    id: string;
    segmentId: string;
    input: string;
    score: number;
    correctCount: number;
    totalRefWords: number;
    totalInputWords: number;
    errors: {
      kind: DictationErrorKind;
      expected: string | null;
      actual: string | null;
      refIndex: number | null;
      startMs: number;
      endMs: number;
    }[];
  }[];
  byKind: Partial<Record<DictationErrorKind, number>>;
};
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/test-attempt` | `POST` | Người học đã đăng nhập (`LessonFlow` `mode="learner"`) | `{ type: "dictation", slug: string, version: number, answers: Record<string, string> }` (khóa đúng 4 khóa, 1–10 câu, ID `^d[1-9][0-9]*$`, mỗi câu ≤ 400 ký tự, không ký tự điều khiển) | `200` JSON `DictationGradeResponse` (`Cache-Control: no-store`) | `403` sai Origin; `401` chưa đăng nhập; `413` > 8192 B; `400` body sai/thiếu khóa câu/`version > published`; `404` slug không hợp lệ/chưa xuất bản/không có dictation; `500` lỗi DB (body rỗng) |

## 6. UI spec

### `DictationTest` — trong tab **Chép chính tả** (`/lesson/[slug]/learn`, `/admin/lessons/[slug]/preview`) và bảng **Làm thử** (`/admin/lessons/[slug]/tests`)

Wireframe (375 px):
```
┌──────────────────────────────────┐
│ Chép chính tả                    │
│ Nghe từng câu (tối đa 3 lần...)  │
│ [Chế độ làm thử — không lưu...] │ (chỉ mode="preview")
├──────────────────────────────────┤
│ ┌──────────────────────────────┐ │ (sau khi Kiểm tra)
│ │ Kết quả chép chính tả        │ │
│ │ 82% · 3 câu · 2 lỗi          │ │
│ │ [Thiếu âm cuối: 1][Từ cn: 1] │ │
│ │ [ ↺ Làm lại ]                │ │
│ └──────────────────────────────┘ │
│ ┌──────────────────────────────┐ │
│ │ Câu 1/3 · Minh · s1          │ │
│ │ [🔊 Nghe · 0/3]  [Tốc độ 1×] │ │
│ │ ┌──────────────────────────┐ │ │
│ │ │ Gõ lại câu bạn nghe...   │ │ │
│ │ └──────────────────────────┘ │ │
│ │ ── Sau khi kiểm tra ──       │ │
│ │ Điểm câu: 80%                │ │
│ │ [So sánh từng từ:            │ │
│ │  xanh | gạch chân | đỏ | ̶t̶h̶ừ̶a̶] │
│ │ • [Thiếu âm cuối] check→checks│ │
│ │   Giải thích... [🔊 Nghe từ] │ │
│ └──────────────────────────────┘ │
│ Đã gõ 2/3 câu   [ Kiểm tra ]     │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Khung `section` `flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8` (khớp `GapTest`); mỗi câu `article` `flex flex-col gap-3 rounded-2xl border border-ink/15 bg-white p-4 sm:p-5`; `pb-[45vh] sm:pb-0` khi chưa có kết quả để bàn phím điện thoại không che ô nhập |
| Khoảng cách | Khối `gap-6` (24 px), danh sách câu `gap-4` (16 px), trong thẻ câu `gap-3` (12 px), danh sách lỗi `gap-2` (8 px) |
| Màu | Nền khung `bg-mist`, thẻ `bg-white border-ink/15`, đang phát `ring-2 ring-azure/40`. Diff token: đúng `bg-good/10 text-good border-good/30`; thiếu (`missing-function-word` / `missing-word`) `border-b-2 border-warn bg-warn/10 text-ink underline decoration-warn decoration-2 underline-offset-4`; sai (`wrong-word` / `missing-final-sound`) `bg-bad/10 text-bad border-bad/40`; thừa (`extra-word`) `bg-mist text-ink-soft line-through decoration-bad decoration-2` |
| Kiểu chữ | Tiêu đề `font-display text-2xl font-bold text-ink`; mô tả `text-sm text-ink-soft`; điểm tổng `font-display text-2xl font-extrabold text-ink`; textarea `text-base sm:text-lg leading-relaxed`; diff `lang="en" text-lg leading-[2.2]` |
| Bo góc, bóng | Khung `rounded-3xl`, thẻ `rounded-2xl`, textarea `rounded-xl`, nút điều khiển `rounded-full` |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), `useClipPlayer` (`src/features/vocab/use-clip-player.ts`), icon `lucide-react` (`Volume2`, `Square`, `Gauge`, `CheckCircle2`, `AlertTriangle`, `XCircle`, `RotateCcw`, `Eye`) |
| Trạng thái | Nút Nghe: mặc định `bg-mist text-ink hover:bg-azure/15`, đang phát `bg-azure text-white`, hết 3 lượt `bg-mist text-ink opacity-50 cursor-not-allowed`, nhấn `active:scale-[0.98]`; nút tốc độ `1×` / `0.75×`: `aria-pressed={speed === 0.75}`, bật `0.75×` tô `bg-azure/15 text-azure border-azure/40`, mặc định `bg-white text-ink border-ink/20`; nút **Kiểm tra**: `Button tone="blue"`, đang chấm hiển thị `Đang chấm…` + `disabled`; rỗng (`items.length === 0`): `<StateNotice>` thông báo chưa có câu; thiếu audio / lỗi audio: `<StateNotice tone="error">`; lỗi nộp bài: `<StateNotice tone="error">` kèm nút **Thử lại** |
| Responsive | 375 px: thanh tiêu đề + nút Nghe/tốc độ wrap gọn, nút **Kiểm tra** & **Làm lại** `w-full`; 768 px & 1280 px: thanh tiêu đề và chân trang `sm:flex-row sm:justify-between`, nút `sm:w-auto`, thống kê lỗi `grid-cols-2 sm:grid-cols-3` |
| Chuyển động | Thẻ kết quả dùng `motion.div` `initial={{ opacity: 0, y: reduced ? 0 : 8 }}` `animate={{ opacity: 1, y: 0 }}` `transition={reduced ? { duration: 0.2 } : { type: "spring", bounce: 0, duration: 0.35 }}`; nút dùng `active:scale-[0.98] motion-reduce:active:scale-100` |
| A11y | Mọi nút chạm `min-h-11` (≥ 44 px); textarea có `aria-label`, `lang="en"`, `autoComplete="off"`, `autoCorrect="off"`, `autoCapitalize="none"`, `spellCheck={false}`; sau khi chấm chuyển `focus()` vào tiêu đề kết quả (`tabIndex={-1}`, `role="status"`); diff và badge lỗi luôn kèm chữ/icon + chú giải màu rõ ràng (không chỉ màu); mọi token lỗi trên diff là `<button type="button">` có `aria-label` rõ ("Nghe lại từ lỗi ...") |
| Chữ trên giao diện | Xem chính xác trong Bước 3 (`testsCopy.dictation*` và `adminCopy.testsTab.*`) |

## 7. Các bước thực hiện

### Bước 1 — Logic thuần và unit test Chép chính tả

- [x] Xong
- **File:** `src/features/tests/dictation.ts` (tạo), `src/features/tests/dictation.test.ts` (tạo)
- **Dùng:** `isValidLessonSlug` từ `./mcq` · **Tạo ra:** `DICTATION_ERROR_KINDS`, `publicDictationFrom(payload)`, `dictationSegmentsFrom(payload)`, `normalizeDictationToken(raw)`, `gradeDictation(items, segments, answers)`, `parseDictationAttemptBody(text)` cùng toàn bộ type ở mục 4.
- **Làm gì:**
  1. `publicDictationFrom(payload)`: đọc `payload.tests.dictation`, giữ mục hợp lệ (`id` khớp `/^d[1-9][0-9]*$/`, `segmentId` chuỗi không rỗng).
  2. `normalizeDictationToken(raw)`: lowercase, đổi `’`/`‘` → `'`, bỏ dấu câu đầu/cuối `^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$`.
  3. **Bảng viết tắt 2 chiều (`CONTRACTIONS`)**: ánh xạ dạng viết tắt phổ biến sang mảng 2 từ (`i'm` → `["i","am"]`, `you're`→`["you","are"]`, `we're`→`["we","are"]`, `they're`→`["they","are"]`, `he's`→`["he","is"]`, `she's`→`["she","is"]`, `it's`→`["it","is"]`, `that's`→`["that","is"]`, `there's`→`["there","is"]`, `here's`→`["here","is"]`, `what's`→`["what","is"]`, `who's`→`["who","is"]`, `where's`→`["where","is"]`, `let's`→`["let","us"]`, `i've`/`you've`/`we've`/`they've`→`[...,"have"]`, `i'll`/`you'll`/`he'll`/`she'll`/`it'll`/`we'll`/`they'll`→`[...,"will"]`, `i'd`/`you'd`/`he'd`/`she'd`/`we'd`/`they'd`→`[...,"would"]`, `don't`→`["do","not"]`, `doesn't`→`["does","not"]`, `didn't`→`["did","not"]`, `won't`→`["will","not"]`, `wouldn't`→`["would","not"]`, `can't`/`cannot`→`["can","not"]`, `couldn't`→`["could","not"]`, `shouldn't`→`["should","not"]`, `isn't`→`["is","not"]`, `aren't`→`["are","not"]`, `wasn't`→`["was","not"]`, `weren't`→`["were","not"]`, `haven't`→`["have","not"]`, `hasn't`→`["has","not"]`, `hadn't`→`["had","not"]`, `mustn't`→`["must","not"]`). **Không** mở rộng `'s` sở hữu cách (vd `client's`, `Priya's`).
  4. **Mở rộng và căn chuỗi theo từ (Levenshtein):**
     - Từ `segment.words`, mỗi từ gốc `i` có `{ t, s, e, weak }` được tách thành 1 (hoặc 2 nếu là viết tắt) đơn vị chuẩn hóa mang `refIndex: i`, `display: word.t`, `s`, `e`, `weak`. (Nếu `segment.words` rỗng, fallback tách `segment.text` theo khoảng trắng và dùng `[seg.startMs, seg.endMs]`).
     - Chuỗi người học gõ được tách khoảng trắng, chuẩn hóa và mở rộng viết tắt tương tự thành mảng đơn vị `hypUnits` (giữ `raw` để hiển thị).
     - Chạy DP khoảng cách chỉnh sửa giữa `refUnits` (dài `m`) và `hypUnits` (dài `n`): khớp `cost = 0`; thay thế thiếu âm cuối (`isMissingFinalSound`) ưu tiên chi phí `0.9` so với thay thế thường `1.0`, chèn/xóa `1.0` — đảm bảo câu thiếu `-s`/`-ed` luôn căn thành cặp thay thế thay vì lệch thành xóa+chèn.
     - Truy vết ngược tạo chuỗi bước căn; nếu một từ viết tắt gốc có 2 đơn vị cùng `refIndex` và cả 2 đều khớp thì gộp lại thành 1 token `correct` với `text = word.t` (và đếm `correctCount` theo đơn vị chuẩn hóa so với `max(m, n)` để `I'm` = `I am` cho 100%).
  5. **Phân loại lỗi:**
     - `isMissingFinalSound(refNorm, hypNorm)`: trả `true` khi `refNorm` có đuôi `-s`/`-es`/`-ies` hoặc `-d`/`-ed`/`-ied` (kể cả gấp đôi phụ âm cuối như `stopped` vs `stop`) mà `hypNorm` là gốc tương ứng (hoặc ngược lại thiếu/dư `-s`/`-ed` khi dài ≥ 3 ký tự).
     - `isFunctionWord(norm, weak?)`: `true` nếu `weak === true` hoặc `norm` thuộc tập từ chức năng tiếng Anh (mạo từ, giới từ, liên từ, trợ động từ, đại từ phổ biến: `a, an, the, to, of, in, on, at, for, from, with, by, about, into, through, over, under, between, after, before, and, or, but, so, if, that, because, while, as, than, is, am, are, was, were, be, been, being, have, has, had, do, does, did, will, would, shall, should, can, could, may, might, must, i, you, he, she, it, we, they, me, him, her, us, them, my, your, his, its, our, their, this, these, those`).
     - Xóa (`missing`) → `missing-function-word` nếu `isFunctionWord`, ngược lại `missing-word`.
     - Thay thế (`wrong`) → `missing-final-sound` nếu `isMissingFinalSound`, ngược lại `wrong-word`.
     - Chèn (`extra`) → `extra-word`.
  6. **Khoảng audio cho lỗi (`AUDIO_PAD_MS = 80`, `EXTRA_MIN_MS = 350`):**
     - Lỗi có `refIndex`: `startMs = Math.max(seg.startMs, word.s - 80)`, `endMs = Math.min(seg.endMs, word.e + 80)` (nếu `endMs <= startMs` → dùng `[seg.startMs, seg.endMs]`).
     - Lỗi `extra-word`: lấy biên giữa từ gốc trước (`prevWord.e`) và từ gốc sau (`nextWord.s`), mở rộng ±80 ms và đảm bảo độ rộng tối thiểu `350 ms` quanh tâm, chặn trong `[seg.startMs, seg.endMs]`.
  7. **Giải thích tiếng Việt ngắn cho từng lỗi** (tạo trực tiếp trong `gradeDictation`):
     - `missing-final-sound`: ``Bạn thiếu âm cuối ở từ “${expected}” (bạn gõ “${actual}”). Âm cuối -s/-ed trong tiếng Anh thường rất nhẹ.``
     - `missing-function-word`: ``Từ chức năng “${expected}” thường được đọc yếu và lướt nhanh nên dễ bị bỏ sót.``
     - `missing-word`: ``Bạn bỏ sót từ “${expected}” trong câu gốc.``
     - `wrong-word`: ``Bạn gõ “${actual}” thay vì “${expected}”. Nghe lại để phân biệt phát âm hai từ.``
     - `extra-word`: ``Từ “${actual}” không có trong câu gốc. Nghe lại đoạn kề để đối chiếu.``
  8. **Tính điểm:**
     - Câu: `denom = Math.max(refUnits.length, hypUnits.length)`; `score = denom > 0 ? Math.round((correctUnits / denom) * 10000) / 100 : 0`.
     - Bài: trung bình `score` các câu, làm tròn 2 chữ số thập phân.
  9. `parseDictationAttemptBody(text)`: strict 4 khóa `type: "dictation"`, `slug` (`isValidLessonSlug`), `version` (safe int ≥ 1), `answers` (plain object, 1–10 khóa khớp `/^d[1-9][0-9]*$/`, giá trị string ≤ 400 ký tự, không ký tự điều khiển `/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → tất cả test `dictation.test.ts` xanh.
- **AC:** AC 1, 2, 3, 4.

### Bước 2 — Mở rộng `useClipPlayer` và `POST /api/test-attempt`

- [x] Xong
- **File:** `src/features/vocab/use-clip-player.ts` (sửa), `src/app/api/test-attempt/route.ts` (sửa), `src/app/api/test-attempt/route.test.ts` (sửa)
- **Dùng:** `publicDictationFrom`, `gradeDictation`, `parseDictationAttemptBody`, `StoredDictationAnswers` từ `src/features/tests/dictation.ts`; `segmentsFromPayload` từ `src/features/player/controls.ts`
- **Làm gì:**
  1. `useClipPlayer`: mở rộng chữ ký `play(key: string, range: { startMs: number; endMs: number }, options?: { playbackRate?: number }): void`. Trước `element.play()`, đặt `element.playbackRate = options?.playbackRate ?? 1` và đặt `preservesPitch = true` (dùng cast kiểu an toàn cho `preservesPitch` / `webkitPreservesPitch` như `LessonPlayer`, không dùng `any`).
  2. `src/app/api/test-attempt/route.ts`: đổi dòng parse body thành `parseMcqAttemptBody(text) ?? parseGapAttemptBody(text) ?? parseDictationAttemptBody(text)`. Thêm nhánh `if (body.type === "dictation")`:
     - Lấy `items = publicDictationFrom(content.payload)` và `segments = segmentsFromPayload(content.payload)?.segments ?? []`. Lọc chỉ giữ `items` có `segmentId` tồn tại; rỗng → `404`.
     - Kiểm tra `body.answers` có đúng tập khóa `items.map(i => i.id)` → sai trả `400`.
     - Chấm `const result = gradeDictation(items, segments, body.answers)`.
     - Lưu `StoredDictationAnswers` vào `public.test_attempt` với `type = 'dictation'`, `score = result.score`.
     - Trả `Response.json(result, { status: 200, headers })`.
  3. `route.test.ts`: thêm nhóm `describe("type: dictation", ...)` kiểm: chấm đúng trên server theo `pinnedVersion` & lưu `test_attempt`, từ chối body có khóa thừa (`score` giả) → 400, chuỗi > 400 ký tự / ký tự điều khiển → 400, bài không có dictation hoặc draft → 404.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types` → xanh.
- **AC:** AC 3 + Trọng tâm review 1, 2.

### Bước 3 — Chuỗi giao diện và component `DictationTest`

- [x] Xong
- **File:** `src/content/tests.ts` (sửa), `src/content/admin.ts` (sửa), `src/features/tests/components/dictation-test.tsx` (tạo)
- **Dùng:** `DictationPublicItem`, `DictationSegment`, `DictationGradeResponse`, `DICTATION_ERROR_KINDS`, `DictationErrorKind` từ `../dictation`; `useClipPlayer`; `Button`; `StateNotice`
- **Skill:** `react-best-practices`: `rerender-functional-setstate`, `rendering-conditional-render`
- **Làm gì:**
  1. Thêm vào `testsCopy` (`src/content/tests.ts`):
     - `dictationTitle: "Chép chính tả"`
     - `dictationGuide: "Nghe từng câu (tối đa 3 lần, có thể chuyển chậm 0.75×), gõ lại toàn bộ câu rồi bấm Kiểm tra."`
     - `dictationEmpty: "Bài này chưa có câu chép chính tả."`
     - `dictationCheck: "Kiểm tra"`
     - `dictationTypedCount: (done: number, total: number) => \`Đã gõ ${done}/${total} câu\``
     - `dictationSpeed: (s: 1 | 0.75) => \`Tốc độ ${s}×\``
     - `dictationSpeedAria: (index: number, s: 1 | 0.75) => \`Đổi tốc độ nghe câu ${index}, hiện ${s}×\``
     - `dictationInputPlaceholder: "Gõ lại toàn bộ câu tiếng Anh bạn nghe được…"`
     - `dictationInputAria: (index: number, segmentId: string) => \`Nội dung chép chính tả câu ${index} (${segmentId})\``
     - `dictationResultHeading: "Kết quả chép chính tả"`
     - `dictationResultSummary: (score: number, total: number, errors: number) => \`${Math.round(score)}% · ${total} câu · ${errors} lỗi\``
     - `dictationSentenceScore: (score: number) => \`Điểm câu: ${Math.round(score)}%\``
     - `dictationPerfect: "Chính xác hoàn toàn — không có lỗi nào."`
     - `dictationDiffLabel: "So sánh từng từ"`
     - `dictationLegend: { correct: "Đúng", missing: "Thiếu (gạch chân)", wrong: "Sai", extra: "Thừa (gạch ngang)" }`
     - `dictationPlayError: "Nghe từ này"`
     - `dictationStopError: "Dừng"`
     - `dictationPlayErrorAria: (label: string, word: string) => \`Nghe lại đoạn audio của lỗi ${label}: ${word}\``
     - `dictationErrorKinds: { "missing-final-sound": "Thiếu âm cuối", "missing-function-word": "Thiếu từ chức năng", "missing-word": "Thiếu từ", "wrong-word": "Sai từ", "extra-word": "Thừa từ" }`
  2. Thêm vào `adminCopy.testsTab` (`src/content/admin.ts`):
     - `tryDictation: "Làm thử chép chính tả"`, `closeTryDictation: "Đóng làm thử"`, `addSentence: "Thêm câu"`.
  3. Tạo `DictationTest` (`props`: `{ items: DictationPublicItem[]; segments: DictationSegment[]; audioUrl: string | null; mode: "learner" | "preview"; onSubmit: (answers: Record<string, string>) => Promise<DictationGradeResponse> }`):
     - Render theo đúng mục 6 UI spec (Wireframe, màu, kiểu chữ, responsive, chuyển động, a11y).
     - Mỗi câu giữ `speed` (`1 | 0.75`, mặc định `1`); bấm nút tốc độ chuyển đổi `1 ↔ 0.75` (nếu câu đó đang phát thì phát lại hoặc đổi trực tiếp tốc độ phần tử `<audio>`).
     - Đếm lượt nghe tối đa `3` trước khi bấm **Kiểm tra** (tính chung cả `1×` và `0.75×`); sau khi có `result`, được nghe lại câu và nghe từng từ lỗi không giới hạn.
     - Bấm vào token lỗi trên bản so sánh HOẶC bấm nút **Nghe từ này** ở dòng giải thích bên dưới đều gọi `play(error.id, { startMs: error.startMs, endMs: error.endMs }, { playbackRate: speed })` (dùng `error.id` làm key để nút trên diff và nút trong danh sách giải thích đồng bộ trạng thái đang phát).
     - Khi `mode === "preview"` hiện nhãn `testsCopy.previewBanner`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint` → xanh.
- **AC:** AC 1, 2, 3, 4 + UI spec.

### Bước 4 — Nối vào `TestStep`, `LessonFlow`, trang học và xem trước admin

- [x] Xong
- **File:** `src/features/tests/components/test-step.tsx` (sửa), `src/features/listening/components/lesson-flow.tsx` (sửa), `src/features/player/data.ts` (sửa), `src/app/(app)/lesson/[slug]/learn/page.tsx` (sửa), `src/features/admin/data.ts` (sửa), `src/app/admin/lessons/[slug]/preview/page.tsx` (sửa)
- **Dùng:** `DictationTest`, `publicDictationFrom`, `gradeDictation`, `DictationPublicItem`, `DictationSegment`, `DictationGradeResponse`
- **Làm gì:**
  1. `test-step.tsx`: đổi `ActivePart = "mcq" | "gaps" | "dictation"`, đặt `{ id: "dictation", label: testsCopy.parts.dictation, enabled: true }`, thêm props `dictation`, `dictationSegments`, `onSubmitDictation`, render `<DictationTest ... />` khi `activePart === "dictation"`.
  2. `lesson-flow.tsx`: thêm prop `dictation: DictationPublicItem[]`; tạo `dictationSegments` từ `lesson.segments` (giữ nguyên `words: s.words.map(({ t, s: start, e, weak }) => ({ t, s: start, e, weak }))`); tạo `submitDictation(answers)`:
     - Nếu `mode === "preview"` → trả `Promise.resolve(gradeDictation(dictation, dictationSegments, answers))` (không gọi API, không `track`).
     - Nếu `mode === "learner"` → `POST /api/test-attempt` với `{ type: "dictation", slug: lesson.slug, version, answers }`, bắn `track("test_submitted", { lesson_slug: lesson.slug, lesson_version: version, type: "dictation", score: graded.score })`.
  3. `src/features/player/data.ts` & `src/app/(app)/lesson/[slug]/learn/page.tsx`: thêm `dictation: publicDictationFrom(content?.payload)` vào `LearnResult` và truyền xuống `LessonFlow`.
  4. `src/features/admin/data.ts` & `src/app/admin/lessons/[slug]/preview/page.tsx`: thêm `previewDictation` (từ `localTests.dictation` hoặc `stored.content?.payload` qua `publicDictationFrom`) và truyền `dictation={result.previewDictation}` vào `LessonFlow`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint test` → xanh.
- **AC:** User journey Người học & Admin xem trước.

### Bước 5 — Cập nhật Admin tab Bài test (`TestsEditor` + `tests/page.tsx`)

- [x] Xong
- **File:** `src/app/admin/lessons/[slug]/tests/page.tsx` (sửa), `src/features/admin/components/tests-editor.tsx` (sửa)
- **Dùng:** `DictationTest`, `gradeDictation`, `DictationSegment`, `DictationWordTiming`
- **Làm gì:**
  1. `tests/page.tsx`: trong `segments` map, bổ sung `wordTimings: l.words.map((w) => ({ t: w.t, s: w.s, e: w.e }))` (giữ nguyên `words: l.words.map((w) => w.t)` để không ảnh hưởng `GapsSection`).
  2. `tests-editor.tsx`: cập nhật `TestsSegment` thêm `wordTimings?: DictationWordTiming[]`.
  3. Trong `DictationSection`: nhận thêm `audioUrl: string | null`; thêm state `trying` và nút `<Button tone="mist" onClick={() => setTrying((v) => !v)}>{trying ? copy.closeTryDictation : copy.tryDictation}</Button>` trên `Heading` (giống `McqSection` & `GapsSection`). Khi `trying` bật, render `<DictationTest mode="preview" audioUrl={audioUrl} items={value} segments={dictationSegments} onSubmit={async (answers) => gradeDictation(value, dictationSegments, answers)} />`.
  4. Thêm nút **Thêm câu** khi `editable && value.length < 5 && segments.length > 0`: sinh ID mới `d${maxNum + 1}` và chọn segment đầu tiên chưa có trong `value` (hoặc `segments[0].id`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs` → xanh toàn bộ (lint, types, test, schema, pipeline).
- **AC:** User journey Admin + Kỳ vọng tự kiểm tra được.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1: Căn chuỗi, hoa thường, dấu câu, viết tắt 2 chiều | unit | `src/features/tests/dictation.test.ts` | Khớp bỏ hoa thường & dấu câu; `I'm` ↔ `I am`, `don't` ↔ `do not`, `can't` ↔ `cannot` cả 2 chiều; không mở rộng `'s` sở hữu cách (`client's`) |
| AC 2: Phân loại 5 loại lỗi | unit | `src/features/tests/dictation.test.ts` | Bỏ `-s` (`checks`→`check`), bỏ `-ed` (`finished`→`finish`, `stopped`→`stop`) → `missing-final-sound`; bỏ `to`/`the` → `missing-function-word`; bỏ danh từ → `missing-word`; sai từ → `wrong-word`; gõ thừa → `extra-word` |
| AC 3: Điểm câu phạt từ thừa & lưu `test_attempt` | unit | `dictation.test.ts`, `route.test.ts` | Điểm câu = `correct / max(ref, input) * 100`; bài = trung bình câu; `POST /api/test-attempt` lưu `type='dictation'`, `score`, `items[].errors[].kind`, `byKind` theo `pinnedVersion` |
| AC 4: Khoảng audio đúng từ lỗi & lỗi thừa | unit | `src/features/tests/dictation.test.ts` | Lỗi thiếu/sai trả `[max(seg.startMs, s-80), min(seg.endMs, e+80)]`; lỗi thừa trả khoảng giữa 2 từ kề ≥ 350 ms nằm trong biên câu |
| Trọng tâm review 1: Client gửi `score` giả / khóa thừa / bài draft | unit | `src/app/api/test-attempt/route.test.ts` | Khóa thừa `score` → 400; bài `draft` / không tồn tại → 404; luôn chấm theo `pinnedVersion` |
| Trọng tâm review 2: Input quá dài / ký tự điều khiển / rỗng | unit | `dictation.test.ts`, `route.test.ts` | > 400 ký tự hoặc `\u0000` → 400; chuỗi rỗng → 200 với 0 điểm, tất cả từ là thiếu |
| Trọng tâm review 3: Viết tắt khớp 1 nửa (`I'm` gõ `I`) | unit | `src/features/tests/dictation.test.ts` | Không crash, báo thiếu `am` với đúng timestamp của `I'm` |
| Trọng tâm review 4 & 5 + Kỳ vọng: UI 375/768/1280 px, Admin Làm thử bỏ `-s` và `to`, không gọi API | UI Playwright | `ui-verifier` (Pha 3b) | Kiểm tra ở `/admin/lessons/<slug>/tests` (Làm thử, cố bỏ `-s` & `to`, kiểm màu/nhãn/phát audio lỗi, không có POST `/api/test-attempt`) và `/lesson/<slug>/learn` tab Chép chính tả |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (nếu chạy build/Playwright): `npm run build` và subagent `ui-verifier` kiểm tra 375 / 768 / 1280 px.

## 10. Không được làm

- Không sửa `db/migrations/*`, `packages/lesson-schema/*`, `src/features/tests/mcq.ts`, `src/features/tests/gaps.ts`.
- Không thêm thư viện npm mới.
- Không commit/push trong Pha 3; không tự đổi trạng thái `status` của story.
- Không để `mode="preview"` gọi `POST /api/test-attempt` hay `track("test_submitted")`.

## 11. Câu hỏi còn mở

(Không còn)
