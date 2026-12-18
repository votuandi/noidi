---
id: E04-US02
status: implemented
implementer: antigravity
updated: 2026-12-18
pr: https://github.com/votuandi/noidi/pull/29
---

# Cooking · E04-US02 · Điền từ vào chỗ trống

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**

- Logic thuần `src/features/tests/gaps.ts` + unit test `src/features/tests/gaps.test.ts`: trích xuất chỗ trống công khai/đầy đủ, chuẩn hóa & so khớp đáp án thay thế, phát hiện "gần đúng" (Damerau–Levenshtein = 1 cho từ > 5 chữ cái, chặn ngoại lệ thiếu/sai hậu tố `-s`/`-ed` ở `final-s`/`final-ed`), ánh xạ 6 `kind` → 4 nhóm lỗi, tính điểm & tổng hợp `byGroup`, chia mảnh câu transcript an toàn, parser chặt cho body API.
- Mở rộng `POST /api/test-attempt` (`src/app/api/test-attempt/route.ts` + `route.test.ts`) hỗ trợ `type: "gap"`, chấm 100% ở server theo `content_version` đã ghim, lưu `public.test_attempt` (`type = 'gap'`).
- Component dùng chung `src/features/tests/components/gap-test.tsx` (toàn bộ transcript, ô nhập trong dòng, nghe từng câu tối đa 3 lần trước khi nộp, mở khóa nghe lại sau khi nộp, giữ câu đang điền không bị bàn phím che trên 375 px, hiển thị kết quả + đáp án + nhóm lỗi).
- Mở tab **Điền từ** trong `TestStep`, nối dữ liệu vào `getLearnLesson`, `learn/page.tsx`, `getPreviewLesson`, `preview/page.tsx`, `LessonFlow` (bắn `track("test_submitted", { ..., type: "gap", score })` chỉ ở `mode="learner"`).
- Nâng cấp `GapsSection` trong `src/features/admin/components/tests-editor.tsx`: cho sửa `segmentId`, `wordStart`, `wordCount` (1–4) và thêm nút **Làm thử điền từ** dùng `GapTest mode="preview"` trên state `edits.gaps` hiện tại (không lưu kết quả).

**Không làm:**

- Chép chính tả (`E04-US03`), Tóm tắt (`E04-US04`), Kết quả bài nghe tổng hợp (`E04-US05`), Trang tiến độ (`E07-US01`).
- Migration DB, sửa `packages/lesson-schema/lesson.schema.json`, sửa `pipeline/`.
- Thêm nút tạo chỗ trống mới hoàn toàn từ đầu trong `TestsEditor`.

## 2. Chuẩn bị (điều phối viên làm trước)

Không thêm gói npm, không thêm biến môi trường mới, không cần migration DB.

### Sự thật đã kiểm

- `db/migrations/20261107150000_baseline.sql:222`: `public.test_attempt.type` đã có `check (type in ('mcq', 'gap', 'dictation'))`, `answers` là `jsonb`, `score` là `numeric(5, 2)`.
- `src/lib/analytics/catalog.ts:7`: `TEST_TYPES` đã gồm `"gap"`.
- `pipeline/src/noidi_pipeline/lesson/tests_workflow.py:93-96`: `tests-save` đã chấp nhận và validate `segmentId`, `wordStart` (`0..10000`), `wordCount` (`1..4`), `kind`, `answers` (tối đa 10 chuỗi, mỗi chuỗi ≤ 60 ký tự).
- `src/features/vocab/use-clip-player.ts:4-7`: `useClipPlayer(audioRef)` trả `{ playing, error, play(key, { startMs, endMs }), stop }`; gọi `play(key, range)` khi đang phát cùng `key` sẽ dừng; tự dừng khi tới `endMs`, khi tab ẩn hoặc khi unmount.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/features/tests/gaps.ts` | tạo | Kiểu, trích xuất, chuẩn hóa, chấm điểm, nhóm lỗi, chia mảnh câu, parser API | 1 |
| `src/features/tests/gaps.test.ts` | tạo | Unit test toàn bộ logic `gaps.ts` | 1 |
| `src/app/api/test-attempt/route.ts` | sửa | Mở rộng xử lý `type: "gap"`, tăng `readLimited` lên `8192` | 2 |
| `src/app/api/test-attempt/route.test.ts` | sửa | Thêm ca test đầy đủ cho `type: "gap"` và giữ xanh toàn bộ test `mcq` | 2 |
| `src/content/tests.ts` | sửa | Thêm toàn bộ chuỗi tiếng Việt cho phần Điền từ | 3 |
| `src/content/admin.ts` | sửa | Thêm chuỗi tiếng Việt cho sửa vị trí chỗ trống & nút Làm thử điền từ | 3 |
| `src/features/tests/components/gap-test.tsx` | tạo | Component điền từ dùng chung cho Learner, Preview và Admin Làm thử | 4 |
| `src/features/tests/components/test-step.tsx` | sửa | Bật tab `Điền từ`, chuyển tab giữa `Trắc nghiệm` và `Điền từ` | 5 |
| `src/features/player/data.ts` | sửa | Trả thêm `gaps: GapPublicItem[]` trong `getLearnLesson` | 5 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Truyền `gaps` vào `LessonFlow` | 5 |
| `src/features/admin/data.ts` | sửa | Trả thêm `previewGaps: GapFullItem[]` trong `getPreviewLesson` | 5 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | sửa | Truyền `gaps` và `previewGaps` vào `LessonFlow` | 5 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Nối `gaps`, `previewGaps`, `submitGaps` vào `TestStep` | 5 |
| `src/features/admin/components/tests-editor.tsx` | sửa | Cho sửa `segmentId`/`wordStart`/`wordCount` và thêm Làm thử điền từ ở `GapsSection` | 6 |

## 4. Dữ liệu

Không thay đổi schema DB. Ghi vào `public.test_attempt` với `type = 'gap'` và `answers` có dạng:

```ts
export type GapKind = "final-s" | "final-ed" | "weak-form" | "linking" | "number" | "proper-noun";
export type GapErrorGroup = "final-sound" | "weak-form" | "linking" | "number-name";
export type GapStatus = "correct" | "near" | "wrong";

export type GapGroupStat = {
  correct: number;
  near: number;
  wrong: number;
  total: number;
  accuracy: number; // Math.round(((correct + near) / total) * 10000) / 100
};

export type StoredGapAnswers = {
  version: number;
  items: {
    id: string;
    segmentId: string;
    kind: GapKind;
    group: GapErrorGroup;
    input: string;
    status: GapStatus;
  }[];
  byGroup: Partial<Record<GapErrorGroup, GapGroupStat>>;
};
```

Ánh xạ `GapKind` → `GapErrorGroup`:
- `"final-s"` | `"final-ed"` → `"final-sound"`
- `"weak-form"` → `"weak-form"`
- `"linking"` → `"linking"`
- `"number"` | `"proper-noun"` → `"number-name"`

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/test-attempt` | `POST` | Người học đã đăng nhập (`mode="learner"`) | `{ type: "gap", slug: string, version: number, answers: Record<string, string> }` (tối đa `8192` byte; `answers` có 1..20 key dạng `^g[1-9][0-9]*$`, mỗi giá trị chuỗi ≤ 120 ký tự, cho phép `""`) | `200` JSON (`Cache-Control: no-store`): `GapGradeResponse` = `{ score, correctCount, nearCount, wrongCount, totalCount, byGroup, results }` | `403` sai Origin · `401` chưa đăng nhập · `413` > 8192 byte · `404` slug sai định dạng / bài chưa published / bài không có `gaps` · `400` JSON sai / trường thừa / `version > published` / thiếu hoặc thừa `gap.id` · `500` lỗi DB (body rỗng) |

`GapResultItem`:
```ts
export type GapResultItem = {
  id: string;
  segmentId: string;
  kind: GapKind;
  group: GapErrorGroup;
  input: string;
  status: GapStatus;
  canonicalAnswer: string;
  acceptedAnswers: string[];
};
```

## 6. UI spec

### Phần Điền từ (`GapTest`) — trong `/lesson/[slug]/learn` (bước Bài test → tab Điền từ), `/admin/lessons/[slug]/preview` và `/admin/lessons/[slug]/tests` (Làm thử)

Wireframe (375 px):

```
┌─────────────────────────────────┐
│ [Trắc nghiệm] [● Điền từ] ...   │  ← TestStep nav (cuộn ngang)
├─────────────────────────────────┤
│ Điền từ                         │
│ Nghe từng câu (tối đa 3 lần)…   │
│ [Chế độ làm thử — không lưu]    │  ← chỉ khi mode="preview"
│                                 │
│ ┌─────────────────────────────┐ │
│ │ [Kết quả · 85%] [Làm lại]   │ │  ← chỉ hiện sau khi nộp
│ │ Âm cuối 1/2 · Từ đọc yếu 2/2│ │
│ └─────────────────────────────┘ │
│                                 │
│ ┌─────────────────────────────┐ │
│ │ Minh      [🔊 Nghe · 1/3]   │ │  ← nút nghe câu >= 44px
│ │ Yesterday I [_________] the │ │  ← ô input inline trong câu
│ │ login flow.                 │ │
│ │ [✓ Đúng] / [⚠ Gần đúng ...] │ │  ← chỉ hiện sau khi nộp
│ └─────────────────────────────┘ │
│                                 │
│ Đã điền 4/6 chỗ trống           │
│ [         Kiểm tra          ]   │  ← Button tone="blue", full width ở 375px
│                                 │
│ (đệm đáy pb-[45vh] sm:pb-0      │  ← chống bàn phím che câu đang điền
│  khi chưa nộp)                  │
└─────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Container & khoảng cách | Thẻ ngoài `flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8`; danh sách câu `flex flex-col gap-4`; thẻ từng câu `rounded-2xl bg-white p-4 sm:p-5 flex flex-col gap-3 scroll-my-24`; khi chưa nộp bọc thêm `pb-[45vh] sm:pb-0` để điện thoại luôn cuộn câu cuối lên trên bàn phím |
| Màu | Nền khu vực `bg-mist`, thẻ câu `bg-white`, viền `border-ink/15`; câu đang phát `ring-2 ring-azure/40`; ô input mặc định `border-ink/25 bg-white text-ink`; trạng thái kết quả: đúng `border-good/40 bg-good/10 text-good`, gần đúng `border-warn/50 bg-warn/10 text-warn`, sai `border-bad/40 bg-bad/10 text-bad`; thẻ preview `bg-sun/40 text-ink`; badge nhóm lỗi `bg-mist text-ink` |
| Kiểu chữ | Tiêu đề `font-display text-2xl font-bold text-ink`; hướng dẫn `text-sm text-ink-soft`; tên người nói `text-xs font-semibold text-ink-soft`; nội dung câu tiếng Anh `text-lg leading-[2.2] text-ink` (`lang="en"`, line-height thoáng cho ô input trong dòng); ô input `text-base sm:text-lg font-semibold text-ink` |
| Bo góc, hình khối | Thẻ ngoài `rounded-3xl`, thẻ câu `rounded-2xl`, ô input `rounded-xl border-2 px-3 py-1.5 min-h-11`, badge `rounded-full px-2.5 py-0.5 text-xs font-semibold`, nút nghe `rounded-full min-h-11 px-4` |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), `useClipPlayer` (`src/features/vocab/use-clip-player.ts`), icon từ `lucide-react` (`Volume2`, `Square`, `CheckCircle2`, `AlertTriangle`, `XCircle`, `RotateCcw`, `Eye`) |
| Trạng thái | **Mặc định:** nút nghe `bg-mist text-ink hover:bg-azure/15`, hiện `Nghe · x/3`. **Đang phát:** `bg-azure text-white`, icon `Square`, chữ `Đang phát`. **Hết 3 lượt (chưa nộp):** `disabled`, `opacity-50 cursor-not-allowed`, chữ `Hết 3/3 lượt`. **Sau nộp:** bỏ giới hạn lượt, chữ `Nghe lại` / `Dừng`; ô input `readOnly`. **Đang chấm:** nút Kiểm tra `disabled`, chữ `Đang chấm…`. **Lỗi nộp:** `StateNotice tone="error"` kèm nút `Thử lại`. **Lỗi audio:** `StateNotice tone="error"` ngay trong câu vừa bấm phát. **Rỗng (`gaps.length === 0`):** thông báo `Bài này chưa có bài điền từ.` |
| Responsive | **375 px:** nút Kiểm tra `w-full`; thẻ câu xếp dọc, tiêu đề người nói + nút nghe `flex-wrap justify-between gap-2`; đệm đáy `pb-[45vh]`; **768 px / 1280 px:** nút Kiểm tra `sm:w-auto`, thẻ tóm tắt điểm 2 cột ngang (`sm:flex-row sm:items-center sm:justify-between`), bảng 4 nhóm lỗi lưới `grid-cols-2 sm:grid-cols-4` |
| Chuyển động | `motion.div` cho thẻ tóm tắt kết quả: `type: "spring", bounce: 0, duration: 0.35` (`damping 1.0` theo `apple-design`); khi `useReducedMotion()` bật → `{ duration: 0.2 }` chỉ đổi `opacity`, `y: 0`. Nút nghe phản hồi ngay khi nhấn (`active:scale-[0.98] motion-reduce:active:scale-100`) |
| A11y | Mỗi ô input có `lang="en"`, `aria-label` dạng `Chỗ trống ${n} trong câu ${segmentId}`, `autoComplete="off"`, `autoCapitalize="none"`, `autoCorrect="off"`, `spellCheck={false}`. Mọi nút đạt `min-h-11` (≥ 44 px). Mọi trạng thái đúng / gần đúng / sai đều có **icon + nhãn chữ**, không truyền đạt chỉ bằng màu. Sau khi chấm, focus về tiêu đề kết quả (`tabIndex={-1}`). |
| Chữ trên giao diện (`src/content/tests.ts`) | `gapsTitle`: `"Điền từ"` · `gapsGuide`: `"Bấm vào câu để nghe lại (tối đa 3 lần mỗi câu trước khi kiểm tra), rồi gõ từ còn thiếu."` · `gapsEmpty`: `"Bài này chưa có bài điền từ."` · `gapsCheck`: `"Kiểm tra"` · `gapsFilledCount`: `(done, total) => \`Đã điền ${done}/${total} chỗ trống\`` · `gapsPlay`: `(used, max) => \`Nghe · ${used}/${max}\`` · `gapsPlayUnlimited`: `"Nghe lại"` · `gapsPlaying`: `"Dừng"` · `gapsLimitReached`: `(max) => \`Hết ${max}/${max} lượt\`` · `gapsInputAria`: `(index, segmentId) => \`Chỗ trống ${index} trong câu ${segmentId}\`` · `gapsResultHeading`: `"Kết quả điền từ"` · `gapsResultSummary`: `(heard, total, score) => \`${heard}/${total} chỗ trống đạt · ${Math.round(score)}%\`` · `gapsNearBadge`: `"Gần đúng · Lỗi chính tả"` · `gapsNearHint`: `"Không tính sai nghe — chú ý chính tả:"` · `gapsAnswerLabel`: `"Đáp án:"` · `gapsAcceptedAlso`: `"Cũng chấp nhận:"` · `gapsGroupLabel`: `"Nhóm lỗi:"` · `gapsNoAudio`: `"Chưa có audio để phát câu này."` · `gapGroups`: `{ "final-sound": "Âm cuối", "weak-form": "Từ đọc yếu", linking: "Nối âm", "number-name": "Số / Tên riêng" }` |

### Admin `GapsSection` — route `/admin/lessons/[slug]/tests`

- Thêm nút `Button tone="mist"` ở `Heading` của `GapsSection`: `"Làm thử điền từ"` / `"Đóng làm thử"`.
- Khi bật làm thử: render `<GapTest mode="preview" ... />` đọc trực tiếp từ `edits.gaps`, `segments`, `audioUrl` (không lưu kết quả).
- Trong mỗi thẻ chỗ trống của `GapsSection`: thêm hàng điều khiển (`grid gap-3 sm:grid-cols-[1fr_7rem_7rem]`):
  - `SegmentSelect` nhãn `"Câu chứa chỗ trống"` (khi đổi câu, kẹp `wordStart` về `Math.min(g.wordStart, Math.max(0, nextWords.length - 1))` và `wordCount` về `Math.min(g.wordCount, Math.max(1, nextWords.length - nextStart))`).
  - `<select>` nhãn `"Từ bắt đầu"` (liệt kê các từ `0..words.length - 1` dạng `#1: word`, chọn trực quan không cần đếm tay).
  - `<select>` nhãn `"Số từ"` (`1`, `2`, `3`, `4` — chỉ hiện các giá trị không vượt quá `words.length - g.wordStart`).
- Chữ mới trong `src/content/admin.ts` (`testsTab`): `tryGaps: "Làm thử điền từ"`, `closeTryGaps: "Đóng làm thử"`, `gapSegment: "Câu chứa chỗ trống"`, `gapWordStart: "Từ bắt đầu"`, `gapWordCount: "Số từ"`, `gapWordOption: (i: number, w: string) => \`#${i + 1}: ${w}\``.

## 7. Các bước thực hiện

### Bước 1 — Tạo logic thuần `src/features/tests/gaps.ts` và unit test `gaps.test.ts`

- [x] Xong
- **File:** `src/features/tests/gaps.ts` (tạo), `src/features/tests/gaps.test.ts` (tạo)
- **Dùng:** `isValidLessonSlug` từ `./mcq` · **Tạo ra:** `GapKind`, `GapErrorGroup`, `GapStatus`, `GapPublicItem`, `GapFullItem`, `GapSegment`, `GapGroupStat`, `GapResultItem`, `GapGradeResponse`, `GapAttemptBody`, `StoredGapAnswers`, `SegmentRun`, `GAP_ERROR_GROUPS`, `gapErrorGroup(kind)`, `fullGapsFrom(payload)`, `publicGapsFrom(payload)`, `normalizeGapText(raw)`, `damerauLevenshtein(a, b)`, `isNearMatch(input, answer, kind)`, `gradeGaps(gaps, answers)`, `buildSegmentRuns(words, gaps)`, `parseGapAttemptBody(text)`
- **Làm gì:**
  - `fullGapsFrom(payload)`: đọc `payload.tests.gaps`, lọc chặt `id` khớp `/^g[1-9][0-9]*$/`, `segmentId` non-empty, `wordStart >= 0` int, `wordCount` int `1..4`, `kind` thuộc 6 giá trị hợp lệ, `answers` là mảng ≥ 1 chuỗi non-empty (trim).
  - `publicGapsFrom(payload)`: chỉ trả `{ id, segmentId, wordStart, wordCount }` (tuyệt đối không có `answers`, không có `kind`).
  - `normalizeGapText(raw)`: chuyển lowercase, đổi nháy cong `’`/`‘` → `'`, bỏ mọi dấu câu ở đầu/cuối mỗi từ và dấu câu đứng độc lập (giữ chữ cái, chữ số, dấu `'`/`-` nằm giữa chữ cái), gộp khoảng trắng thành 1 khoảng trắng, trim.
  - `isNearMatch(normInput, normAnswer, kind)`:
    - Nếu `normInput === ""` hoặc `normAnswer === ""` → `false`.
    - Tách từ theo khoảng trắng: phải có cùng số từ (`inWords.length === ansWords.length`) và có đúng 1 vị trí `idx` khác nhau.
    - Xét cặp `(wIn, wAns)` tại `idx`:
      - Đếm số chữ cái `[a-z]` của `wAns` (`letterCount`); nếu `letterCount <= 5` → `false`.
      - **Ngoại lệ âm cuối:** nếu `kind === "final-s"` và (`wAns === wIn + "s"` || `wAns === wIn + "es"` || `wIn === wAns + "s"` || `wIn === wAns + "es"`) → `false`. Nếu `kind === "final-ed"` và (`wAns === wIn + "d"` || `wAns === wIn + "ed"` || `wIn === wAns + "d"` || `wIn === wAns + "ed"`) → `false`.
      - Tính `damerauLevenshtein(wIn, wAns) === 1` → `true`, ngược lại `false`.
  - `gradeGaps(gaps, answers)`: với mỗi gap, lấy `rawInput = (answers[gap.id] ?? "").trim()`, so khớp `normalizeGapText(rawInput)` với mọi `a` trong `gap.answers` → `"correct"` nếu trùng; ngược lại nếu có `a` thỏa `isNearMatch` → `"near"`; ngược lại `"wrong"`. `score = total > 0 ? Math.round(((correctCount + nearCount) / total) * 10000) / 100 : 0`. Tính `byGroup` chỉ cho các nhóm có `total > 0`.
  - `buildSegmentRuns(words, segmentGaps)`: sắp xếp `segmentGaps` theo `wordStart`, kẹp biên trong `[0, words.length]`, bỏ qua gap chồng lấp với gap trước đó; với phần đầu/cuối cụm từ của gap, tách dấu câu dẫn đầu (như `"`, `(`) và dấu câu kết thúc (như `,`, `.`, `?`, `!`, `"`) ra thành text xung quanh để người học chỉ cần gõ phần từ. Trả mảng `SegmentRun` (`{ type: "text"; text: string } | { type: "gap"; gap: GapPublicItem; leadingPunct: string; trailingPunct: string }`).
  - `parseGapAttemptBody(text)`: kiểm JSON object có đúng 4 key `{ type, slug, version, answers }`, `type === "gap"`, `isValidLessonSlug(slug)`, `version` int ≥ 1, `answers` plain object có 1..20 key khớp `/^g[1-9][0-9]*$/`, mỗi giá trị là `string` dài ≤ 120 ký tự.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → xanh toàn bộ test trong `gaps.test.ts` và repo.
- **AC:** AC 1, AC 2, AC 3, AC 4

### Bước 2 — Mở rộng `POST /api/test-attempt` cho `type: "gap"`

- [x] Xong
- **File:** `src/app/api/test-attempt/route.ts` (sửa), `src/app/api/test-attempt/route.test.ts` (sửa)
- **Dùng:** `fullGapsFrom`, `gradeGaps`, `parseGapAttemptBody`, `type StoredGapAnswers` từ `../../../features/tests/gaps`
- **Làm gì:**
  - Nâng giới hạn `readLimited(request, 8192)` (cập nhật test 413 thành `8193` byte).
  - Parse body: thử `parseMcqAttemptBody(text)` rồi `parseGapAttemptBody(text)`; nếu cả hai `null`, giữ nguyên logic kiểm tra `slug` sai định dạng → `404`, còn lại `400`.
  - Sau khi đọc `content.payload` theo `pinnedVersion` (dùng chung cho cả `mcq` và `gap`):
    - Nhánh `body.type === "mcq"`: giữ nguyên hoàn toàn hành vi hiện tại.
    - Nhánh `body.type === "gap"`: lấy `gaps = fullGapsFrom(content.payload)`; rỗng → `404`; kiểm `Object.keys(body.answers).length === gaps.length` và mọi `g.id` có mặt trong `body.answers` → sai trả `400`; chấm bằng `gradeGaps(gaps, body.answers)`; tạo `StoredGapAnswers` (`version: pinnedVersion`, `items`, `byGroup`); `insert into public.test_attempt (user_id, lesson_id, type, answers, score) values ($1, $2, 'gap', $3::jsonb, $4)`; trả `Response.json(result, { status: 200, headers })`.
- **Code hiện tại liên quan:** `src/app/api/test-attempt/route.ts:24-105`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → xanh toàn bộ `route.test.ts` (cả nhánh `mcq` cũ và nhánh `gap` mới).
- **AC:** AC 1, AC 2, AC 3, AC 4 + Trọng tâm review #1

### Bước 3 — Cập nhật chuỗi giao diện tiếng Việt

- [x] Xong
- **File:** `src/content/tests.ts` (sửa), `src/content/admin.ts` (sửa)
- **Làm gì:** Thêm đúng các khóa và chuỗi tiếng Việt liệt kê ở mục 6 (`testsCopy` trong `src/content/tests.ts` và `adminCopy.testsTab` trong `src/content/admin.ts`). Không đổi các khóa cũ.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi.
- **AC:** AC 2, AC 3

### Bước 4 — Tạo component dùng chung `src/features/tests/components/gap-test.tsx`

- [x] Xong
- **File:** `src/features/tests/components/gap-test.tsx` (tạo)
- **Dùng:** `GapPublicItem`, `GapGradeResponse`, `GapSegment`, `GapResultItem`, `GAP_ERROR_GROUPS`, `buildSegmentRuns` từ `../gaps`; `useClipPlayer` từ `@/features/vocab/use-clip-player`; `Button`, `StateNotice`, `testsCopy`.
- **Tạo ra:** `export function GapTest(props: GapTestProps)` với `GapTestProps = { segments: GapSegment[]; gaps: GapPublicItem[]; audioUrl: string | null; mode: "learner" | "preview"; onSubmit: (answers: Record<string, string>) => Promise<GapGradeResponse> }`.
- **Làm gì:**
  - Khai báo `MAX_PLAYS = 3`. State: `inputs: Record<string, string>`, `playCounts: Record<string, number>`, `submitting`, `submitError`, `result: GapGradeResponse | null`, `lastPlayedSegmentId: string | null`.
  - Dựng bản đồ `gapsBySegment` (`useMemo`) và `gapOrderMap` (`gap.id → 1..N` để đặt `aria-label` rõ ràng) và `resultById` (`useMemo`).
  - Phát câu: khi bấm nút nghe câu `seg`:
    - Nếu đang phát chính câu đó (`playing === seg.id`): gọi `stop()` (không tăng lượt).
    - Nếu chưa nộp (`!result`) và `(playCounts[seg.id] ?? 0) >= MAX_PLAYS`: không làm gì.
    - Nếu `!audioUrl`: không gọi `play`, hiện thông báo `testsCopy.gapsNoAudio` ngay trong câu.
    - Ngược lại: gọi `play(seg.id, { startMs: seg.startMs, endMs: seg.endMs })`, cập nhật `lastPlayedSegmentId`, và nếu `!result` thì tăng `playCounts[seg.id]` lên 1 (dùng functional setState).
  - Xử lý không bị bàn phím che trên 375 px:
    - Lưu `focusedInputRef = useRef<HTMLInputElement | null>(null)`.
    - Khi input `onFocus`: gán `focusedInputRef.current = e.currentTarget` và gọi `e.currentTarget.closest("[data-gap-segment]")?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" })`.
    - `useEffect` lắng nghe `window.visualViewport?.addEventListener("resize", handler)` (có cleanup khi unmount): khi viewport thu hẹp và `focusedInputRef.current` vẫn đang là `document.activeElement`, cuộn lại `[data-gap-segment]` với `block: "center"`.
    - Bọc vùng danh sách câu với `pb-[45vh] sm:pb-0` khi `!result`.
  - Submit: gọi `onSubmit` với đầy đủ mọi `gap.id` (mặc định `""` nếu chưa gõ), `stop()` audio, set `result`, focus `resultHeadingRef`. Nút **Làm lại**: `stop()`, xóa `inputs`, `playCounts`, `result`, `submitError`, `lastPlayedSegmentId`.
- **Skill:** `react-best-practices`: `rerender-derived-state-no-effect`, `rerender-functional-setstate`, `client-event-listeners` · `composition-patterns`: `architecture-avoid-boolean-props` (dùng `mode: "learner" | "preview"`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` và `node scripts/agents/verify.mjs lint` → 0 lỗi.
- **AC:** AC 1, AC 2, AC 3, AC 5

### Bước 5 — Mở tab Điền từ trong `TestStep` và nối dữ liệu Learner + Preview

- [x] Xong
- **File:** `src/features/tests/components/test-step.tsx` (sửa), `src/features/player/data.ts` (sửa), `src/app/(app)/lesson/[slug]/learn/page.tsx` (sửa), `src/features/admin/data.ts` (sửa), `src/app/admin/lessons/[slug]/preview/page.tsx` (sửa), `src/features/listening/components/lesson-flow.tsx` (sửa)
- **Dùng:** `GapTest`, `publicGapsFrom`, `fullGapsFrom`, `gradeGaps`, `GapPublicItem`, `GapFullItem`, `GapGradeResponse`, `GapSegment`.
- **Làm gì:**
  - `test-step.tsx`: bật `gaps` (`enabled: true`), thêm state `activePart: "mcq" | "gaps"` (mặc định `"mcq"`). Khi `activePart === "mcq"` render `<McqTest ... />`; khi `activePart === "gaps"` render `<GapTest ... />` (khi unmount tab cũ, `useClipPlayer` tự dừng audio).
  - `src/features/player/data.ts`: `LearnResult` thêm `gaps: GapPublicItem[]`, trả `gaps: publicGapsFrom(content?.payload)` trong `getLearnLesson`.
  - `src/app/(app)/lesson/[slug]/learn/page.tsx`: truyền `gaps={result.gaps}` vào `LessonFlow`.
  - `src/features/admin/data.ts`: `PreviewResult` thêm `previewGaps: GapFullItem[]`; nhánh `local` trích từ `localTests` (`fullGapsFrom({ tests: { gaps: localTests.gaps } })`), nhánh `db` trích bằng `fullGapsFrom(stored.content?.payload)`.
  - `src/app/admin/lessons/[slug]/preview/page.tsx`: truyền `gaps={result.previewGaps.map(({ id, segmentId, wordStart, wordCount }) => ({ id, segmentId, wordStart, wordCount }))}` và `previewGaps={result.previewGaps}` vào `LessonFlow`.
  - `src/features/listening/components/lesson-flow.tsx`: nhận thêm `gaps: GapPublicItem[]`, `previewGaps?: GapFullItem[]`; thêm `submitGaps(answers)`: nếu `mode === "preview"` chấm cục bộ bằng `gradeGaps(previewGaps ?? [], answers)`; nếu `mode === "learner"` gọi `POST /api/test-attempt` (`type: "gap"`) và bắn `track("test_submitted", { lesson_slug: lesson.slug, lesson_version: version, type: "gap", score: graded.score })`. Map `gapSegments: GapSegment[]` từ `lesson.segments` (`useMemo`) truyền cho `TestStep`.
- **Skill:** `react-best-practices`: `rerender-memo`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` và `node scripts/agents/verify.mjs test` → 0 lỗi.
- **AC:** AC 4

### Bước 6 — Nâng cấp `GapsSection` trong Admin `TestsEditor`

- [x] Xong
- **File:** `src/features/admin/components/tests-editor.tsx` (sửa)
- **Dùng:** `GapTest` từ `@/features/tests/components/gap-test`, `gradeGaps` từ `@/features/tests/gaps`.
- **Làm gì:**
  - Truyền `audioUrl` vào `<GapsSection value={edits.gaps} onChange={set("gaps")} audioUrl={audioUrl} {...common} />`.
  - Trong `GapsSection`:
    - Thêm state `const [trying, setTrying] = useState(false)`.
    - Ở `Heading`, truyền `extra={<Button tone="mist" onClick={() => setTrying((v) => !v)}>{trying ? copy.closeTryGaps : copy.tryGaps}</Button>}`.
    - Khi `trying` bật: render `<GapTest mode="preview" audioUrl={audioUrl} segments={segments} gaps={value.map(({ id, segmentId, wordStart, wordCount }) => ({ id, segmentId, wordStart, wordCount }))} onSubmit={async (answers) => gradeGaps(value, answers)} />`.
    - Trong mỗi thẻ chỗ trống: thêm điều khiển chỉnh `segmentId` (`SegmentSelect`), `wordStart` (`<select>` liệt kê từng từ trong câu), `wordCount` (`<select>` 1..4 kẹp theo số từ còn lại). Khi đổi câu, kẹp `wordStart` và `wordCount` hợp lệ trong biên câu mới.
- **Code hiện tại liên quan:** `src/features/admin/components/tests-editor.tsx:82-96` và `:149-151`.
- **Skill:** `react-best-practices`: `rerender-functional-setstate`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs` → toàn bộ lint, types, test, schema, build xanh.
- **AC:** Kỳ vọng Admin + Trọng tâm review #4

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1 (hoa thường, dấu câu, đáp án thay thế) | unit | `src/features/tests/gaps.test.ts` | `normalizeGapText` & `gradeGaps`: khớp không phân biệt hoa thường, bỏ dấu `. , ! ?`, khớp đáp án thứ 2 trong `answers` |
| AC 2 (gần đúng sai 1 ký tự từ > 5 chữ cái) | unit | `src/features/tests/gaps.test.ts` | Từ 5 chữ cái sai 1 ký tự → `wrong`; từ 6+ chữ cái sai 1 ký tự (thêm/xóa/thay/đảo 2 ký tự) → `near`, tính 1 điểm trong `score` |
| Trọng tâm #3 (ngoại lệ `final-s`/`final-ed`) | unit | `src/features/tests/gaps.test.ts` | `final-s` (`projects` vs `project`) → `wrong`; `final-ed` (`decided` vs `decide`) → `wrong`; `final-s` sai chữ giữa (`projcts` vs `projects`) → `near` |
| AC 3 (ánh xạ 6 `kind` → 4 nhóm lỗi) | unit | `src/features/tests/gaps.test.ts` | `gapErrorGroup` đủ 6 loại + `byGroup` tổng hợp chính xác |
| Trọng tâm #2 (không lộ `answers`/`kind`) | unit | `src/features/tests/gaps.test.ts` | `publicGapsFrom` không chứa khóa `answers` hay `kind` |
| Trọng tâm #4 (chỗ trống vượt biên / chồng lấp) | unit | `src/features/tests/gaps.test.ts` | `buildSegmentRuns` tách dấu câu, kẹp biên và bỏ qua chỗ trống chồng lấp không crash |
| AC 4 + Trọng tâm #1 (API `type: "gap"` & bảo mật) | unit/route | `src/app/api/test-attempt/route.test.ts` | Chấm server theo `pinnedVersion`, ghi `type = 'gap'` + `byGroup`, từ chối trường `score` thừa (400), chuỗi > 120 ký tự (400), thiếu/thừa `gap.id` (400), bài draft (404), payload > 8192 byte (413) |
| AC 5 + User journey Người học & Admin Làm thử | UI Playwright | `ui-verifier` (Pha 3b) | 375 / 768 / 1280 px: làm thử trong Admin (thêm đáp án → đúng; sai 1 ký tự từ dài → gần đúng; không gọi `/api/test-attempt`), phía người học (nghe giới hạn 3 lần, nộp, xem đáp án + nhóm lỗi, 375 px focus ô nhập cuộn vào vùng nhìn thấy) |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

## 10. Không được làm

- Không sửa `db/migrations/`, `packages/lesson-schema/`, `pipeline/`.
- Không thêm thư viện ngoài `package.json` hiện có.
- Không truyền `answers` hay `kind` xuống props người học trước khi nộp.
- Không ghi `test_attempt` hay bắn `track("test_submitted")` khi `mode === "preview"`.
- Không dùng màu hex hoặc kích thước px rời trong JSX (dùng token trong `src/app/globals.css`).
- Không commit trong Pha 3.

## 11. Câu hỏi còn mở

(Không có.)
