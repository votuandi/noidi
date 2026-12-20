---
id: E05-US03
status: implemented
implementer: story-implementer
updated: 2026-12-20
pr: https://github.com/votuandi/noidi/pull/42
---

# Cooking · E05-US03 · Shadow có chữ, đồng thời

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Không commit.

## 1. Phạm vi

**Làm:**
- Chia bài thành đoạn 15–30 s theo ranh giới câu (`autoBuildShadowPassages`), xác thực & dịch ranh giới (`resolveShadowPassages`, `movePassageBoundary`), tách kết quả chấm cả đoạn về từng câu (`splitPassageAssessmentBySentence`), gợi ý tăng tốc độ `0.75× → 0.9× → 1×` khi đạt ≥ 75.
- Thêm `shadowPassages` tùy chọn vào `packages/lesson-schema/lesson.schema.json` + `pipeline/src/noidi_pipeline/lesson/package.py`.
- Mở rộng `POST /api/speech-assess` & `ClientScoringAdapter` hỗ trợ `mode = "shadow_text"` (max 45 s, max 1.200 ký tự, timeout 15 s, lưu `speech_attempt`).
- Trang admin `/admin/lessons/[slug]/shadow-passages` (nguồn `local` và `?source=db`) + server action `saveShadowPassages` + nút **Xem đoạn shadow** tại `/admin/lessons/system/[slug]` và `/admin/lessons/[slug]`.
- Chế độ **Shadow có chữ** (`ShadowTextSession`) trong `ShadowingStep`: khóa khi `"speaker"`, xác nhận tai nghe, chọn tốc độ `0.75× / 0.9× / 1×`, đếm ngược 3 s, phát audio + ghi âm liên tục + tô từ theo rAF, chấm cả đoạn + hiện điểm từng câu, tăng tốc độ khi đạt ngưỡng, tổng kết phiên.

**Không làm:** Shadow không chữ / Shadow cả bài (`E05-US04`), lưu file audio recordings cho `shadow_text`, migration DB mới.

## 2. Chuẩn bị

Không thêm gói npm/pip hay biến môi trường mới. Dùng sẵn `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `NOIDI_SPEECH_FAKE`, `NOIDI_ADMIN_PIPELINE`.

### Sự thật đã kiểm

- `public.speech_attempt` (`db/migrations/20261107150000_baseline.sql:249-265`): `mode text not null`, `segment_id text not null check (segment_id ~ '^s[1-9][0-9]*$')`, `audio_path` nullable. Không có constraint giới hạn giá trị `mode`.
- `src/lib/analytics/catalog.ts:8`: `SHADOW_MODES = ["repeat", "shadow_text", "shadow_blind", "shadow_passage"] as const`.
- `public.save_lesson_content(p_lesson_id uuid, p_version integer, p_payload jsonb)` (`db/migrations/20261112120000_lesson_published_version.sql:101-125`): RPC sẵn có cho admin cập nhật `lesson_content.payload` và tăng `version`.
- `src/lib/scoring/wav.ts:9-10`: `MAX_ASSESS_WAV_BYTES = 2 MB` (~65 s WAV 16 kHz mono 16-bit), `parseWavInfo(bytes, { maxBytes?, maxSeconds? })` đã nhận `maxSeconds` tùy chọn.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json` | sửa | Thêm `shadowPassages` tùy chọn (`SegmentId[][]`) | 1 |
| `packages/lesson-schema/src/lesson.generated.ts` | sửa (sinh) | Chạy `schema:generate` | 1 |
| `pipeline/src/noidi_pipeline/lesson/package.py` | sửa | Gộp `shadow-passages.json` vào `lesson.json` khi có | 1 |
| `pipeline/tests/test_package.py` | sửa | Test đóng gói có/không có `shadow-passages.json` | 1 |
| `src/features/shadowing/passages.ts` | tạo | Logic chia đoạn 15–30 s, dịch ranh giới, tách điểm từng câu, tăng tốc độ | 2 |
| `src/features/shadowing/passages.test.ts` | tạo | Unit test toàn bộ logic `passages.ts` | 2 |
| `src/lib/scoring/types.ts` | sửa | Mở rộng `AssessPersistContext` (`mode: "repeat" \| "shadow_text"`, `passageIndex?`, `passageSegmentIds?`, `speed?`) | 3 |
| `src/lib/scoring/client.ts` | sửa | Gửi thêm trường `shadow_text`, timeout mặc định 15 s khi `mode === "shadow_text"` | 3 |
| `src/app/api/speech-assess/route.ts` | sửa | Hỗ trợ `mode = "shadow_text"` (45 s, 1200 ký tự, kiểm `passageSegmentIds`, lưu `speech_attempt`) | 3 |
| `src/app/api/speech-assess/route.test.ts` | sửa | Test `shadow_text` hợp lệ, bài draft, segment sai, > 45 s | 3 |
| `src/content/admin.ts` | sửa | Copy tiếng Việt cho nút & trang **Xem đoạn shadow** | 4 |
| `src/content/shadowing.ts` | sửa | Copy tiếng Việt cho chế độ **Shadow có chữ** | 4 |
| `src/features/player/controls.ts` | sửa | Thêm `extractShadowPassages(payload)` | 4 |
| `src/features/player/data.ts` | sửa | Trả `shadowPassages` trong `getLearnLesson()` | 4 |
| `src/features/admin/data.ts` | sửa | Đọc `shadowPassages` trong `getPreviewLesson()` + thêm `getShadowPassagesPage(slug, requested)` | 4 |
| `src/app/admin/lessons/[slug]/shadow-passages/actions.ts` | tạo | Server action `saveShadowPassages` (DB qua `save_lesson_content`, local qua `shadow-passages.json`) | 5 |
| `src/app/admin/lessons/[slug]/shadow-passages/actions.test.ts` | tạo | Unit test phân quyền, validate ranh giới, stale_version, local off | 5 |
| `src/features/admin/components/shadow-passages-editor.tsx` | tạo | UI admin xem đoạn, dịch ranh giới sang câu bên cạnh, đặt lại, lưu | 5 |
| `src/features/admin/components/shadow-passages-editor.test.tsx` | tạo | Unit test UI chỉnh ranh giới và cảnh báo ngoài 15–30 s | 5 |
| `src/app/admin/lessons/[slug]/shadow-passages/page.tsx` | tạo | Route trang **Xem đoạn shadow** | 5 |
| `src/app/admin/lessons/system/[slug]/page.tsx` | sửa | Thêm nút **Xem đoạn shadow** | 5 |
| `src/app/admin/lessons/[slug]/page.tsx` | sửa | Thêm nút **Xem đoạn shadow** khi bài đã có audio | 5 |
| `src/features/shadowing/components/shadow-text-session.tsx` | tạo | Giao diện luyện **Shadow có chữ** đồng thời | 6 |
| `src/features/shadowing/components/shadow-text-session.test.tsx` | tạo | Unit test khóa loa, đếm ngược, chấm đoạn → từng câu, tăng tốc độ, hủy | 6 |
| `src/features/shadowing/components/shadowing-step.tsx` | sửa | Mở nút **Bắt đầu luyện** cho `shadowText` (khóa khi `"speaker"`), gắn `ShadowTextSession` | 6 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Truyền `shadowPassages` xuống `ShadowingStep` | 6 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Truyền `shadowPassages` xuống `LessonFlow` | 6 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | sửa | Truyền `shadowPassages` xuống `LessonFlow` | 6 |

## 4. Dữ liệu

Không có migration DB mới.

`packages/lesson-schema/lesson.schema.json` — thêm vào `properties` của root `Lesson`:
```json
"shadowPassages": {
  "type": "array",
  "minItems": 1,
  "items": {
    "type": "array",
    "minItems": 1,
    "items": { "$ref": "#/definitions/SegmentId" }
  },
  "description": "Ranh giới đoạn shadow 15–30 giây do admin chỉnh theo câu; bỏ trống thì tự chia."
}
```

Kiểu TypeScript chính trong `src/features/shadowing/passages.ts`:
```ts
export type ShadowSpeed = 0.75 | 0.9 | 1;
export const SHADOW_SPEEDS: readonly ShadowSpeed[] = [0.75, 0.9, 1];
export const SHADOW_PASSAGE_MIN_MS = 15_000;
export const SHADOW_PASSAGE_MAX_MS = 30_000;
export const SHADOW_PASS_SCORE = 75;

export interface ShadowPassage {
  index: number;
  segmentIds: string[];
  segments: PlayerSegment[];
  startMs: number;
  endMs: number;
  durationMs: number;
  text: string;
}

export interface SentenceAssessment {
  segmentId: string;
  speakerLabel: string;
  text: string;
  vi: string | null;
  startMs: number;
  endMs: number;
  score: number;
  words: WordScore[];
  omissionCount: number;
  mispronunciationCount: number;
  insertionCount: number;
}
```

## 5. API / hợp đồng

| Route / Action | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/speech-assess` | POST (FormData) | Người học / Admin đã đăng nhập + Bearer speech token | Thêm `mode: "repeat" \| "shadow_text"`; với `shadow_text` kèm `passageSegmentIds` (JSON `string[]`), `passageIndex?`, `speed?` (`"0.75"\|"0.9"\|"1"`) | `{ result, quota, attemptId? }` | 400 (segment sai / > 45 s / text > 1200), 401, 403, 404 (bài chưa publish), 413 (> 2 MB), 429, 502/503/504 |
| `saveShadowPassages` | Server Action | Admin (`requireAdmin`) | `{ slug, source: "local" \| "db", base: string, passages: string[][] }` | `{ ok: true, source: "local" } \| { ok: true, source: "db", version: number } \| { ok: false, error: string }` | `localOff` (khi `NOIDI_ADMIN_PIPELINE !== "1"`), `stale` (`stale_version`), `invalid` (ranh giới không phủ đúng câu) |

## 6. UI spec

### A. Chế độ Shadow có chữ (`ShadowTextSession`) — bên trong `ShadowingStep` (`/lesson/[slug]/learn` và `/admin/lessons/[slug]/preview`)

Wireframe (375 px):
```
┌──────────────────────────────────┐
│ [← Quay lại chế độ]   Đoạn 1 / 3 │
│ [Đoạn 1] [Đoạn 2] [Đoạn 3]       │
│ ┌──────────────────────────────┐ │
│ │ ☑ Tôi đang đeo tai nghe      │ │
│ │ Tốc độ: [0.75×*] [0.9×] [1×] │ │
│ │ Thời lượng đoạn: 21s · 3 câu │ │
│ │ [   Bắt đầu đoạn (3s)      ] │ │
│ └──────────────────────────────┘ │
│ ┌──────────────────────────────┐ │
│ │ Khung chữ chạy (lang="en")   │ │
│ │ Người nói A                  │ │
│ │ [từ đang nói bg-sun/60] ...  │ │
│ └──────────────────────────────┘ │
│ (Khi có kết quả)                 │
│ ┌──────────────────────────────┐ │
│ │ Tổng: 82/100 · Đạt           │ │
│ │ Trôi chảy 84 (+6) Ngữ điệu 80│ │
│ │ [Tăng lên 0.9×] [Lặp] [Tiếp] │ │
│ │ Kết quả theo từng câu:       │ │
│ │ • Câu 1 — 85/100 [từ màu]    │ │
│ │ • Câu 2 — 79/100 [từ màu]    │ │
│ └──────────────────────────────┘ │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Container | Bên trong `ShadowingStep` (`rounded-3xl bg-mist p-5 sm:p-8`), thẻ con `rounded-2xl border border-ink/10 bg-white p-4 sm:p-6`, `gap-5` (20 px) |
| Màu | Nền thẻ `bg-white`, nền phụ `bg-mist/50`, chữ chính `text-ink`, chữ phụ `text-ink-soft`, nhấn `bg-azure` / `text-azure`, từ đang nói `bg-sun/60 rounded-md px-0.5 text-ink`, điểm tốt `text-good bg-good/10`, cần chỉnh `text-warn bg-warn/10`, lỗi `text-bad bg-bad/10` |
| Kiểu chữ | Tiêu đề `font-display text-xl font-bold text-ink`; số đếm ngược `font-display text-6xl font-extrabold text-azure tabular-nums`; chữ đoạn tiếng Anh `text-lg sm:text-xl leading-relaxed` (`lang="en"`); chú thích `text-sm text-ink-soft` |
| Bo góc, nút | Nút chính `Button` (`tone="blue"`, `min-h-13 rounded-full`), nút phụ `Button` (`tone="outlineInk"` / `tone="mist"`), pill tốc độ & chọn đoạn `min-h-11 rounded-full px-4 text-sm font-semibold` |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), `playTurnCue` (`src/features/shadowing/cue.ts`), `createWavRecorder` (`src/features/scoring/recorder.ts`), `createClientScoringAdapter` (`src/lib/scoring/client.ts`) |
| Trạng thái | `ready` (chọn đoạn/tốc độ, xác nhận tai nghe), `countdown` (3→2→1, nút Hủy), `shadowing` (thanh tiến độ thời gian đoạn + biểu tượng sóng âm `animate-wave` + chữ sáng theo từ + nút Dừng & chấm / Hủy), `scoring` (spinner + "Đang chấm cả đoạn…"), `result` (điểm tổng + 4 chỉ số + delta Trôi chảy/Ngữ điệu + gợi ý tăng tốc độ + danh sách điểm từng câu + nút Lặp lại / Đoạn tiếp), `error` (giữ WAV + nút Chấm lại), `quota_exceeded` (thông báo hết hạn mức, vẫn cho phát đoạn không chấm), `summary` (tổng kết phiên: số đoạn đã luyện, điểm TB, tốc độ cao nhất đạt được, nút Luyện lại / Quay lại chế độ) |
| Responsive | 375 px: nút xếp cột full-width, thẻ chỉ số 2 cột (`grid-cols-2`); 768 px & 1280 px: nút ngang `flex-wrap`, thẻ chỉ số 4 cột (`sm:grid-cols-4`) |
| Chuyển động | `motion/react` spring `bounce: 0, duration: 0.3` cho chuyển trạng thái và số đếm ngược; tôn trọng `useReducedMotion()` (tắt scale/slide và tắt cuộn mượt `behavior: "auto"`) |
| A11y | Mọi nút chạm ≥ 44×44 px (`min-h-11`), `aria-live="polite"` cho đếm ngược & trạng thái, `lang="en"` cho chữ tiếng Anh, điểm & từng từ luôn kèm biểu tượng (`Check`/`AlertTriangle`/`X`/`Minus`/`Plus`) + nhãn `sr-only`, `aria-pressed` cho nút tốc độ |
| Chữ tiếng Việt | Khai báo đầy đủ trong `src/content/shadowing.ts` dưới nhánh `shadowText`: tiêu đề, nút `"Bắt đầu luyện"`, `"Tôi đang đeo tai nghe"`, `"Gợi ý lần đầu"`, `"Bắt đầu đoạn"`, `"Hủy"`, `"Dừng & chấm"`, `"Đang chấm cả đoạn…"`, `"Tăng lên 0.9×"`, `"Tăng lên 1×"`, `"Lặp lại đoạn"`, `"Đoạn tiếp theo"`, `"Xem tổng kết"`, `"Kết quả theo từng câu"`, `"Trôi chảy"`, `"Ngữ điệu"`, `"Độ chính xác"`, `"Đầy đủ"` |

### B. Admin **Xem đoạn shadow** — route `/admin/lessons/[slug]/shadow-passages`

| Mục | Giá trị |
| --- | --- |
| Layout | `AdminPage` breadcrumb `Admin / Bài học / <Tiêu đề> / Đoạn shadow`, banner nguồn giống `preview` (`local` / `db` + nút chuyển nguồn nếu có cả hai) |
| Bố cục | Danh sách thẻ đoạn (`flex flex-col gap-4 max-w-3xl`), mỗi thẻ `rounded-2xl border border-ink/10 bg-white p-5`; giữa 2 đoạn liền kề là thanh ranh giới `rounded-2xl border border-dashed border-azure/30 bg-mist/60 px-4 py-3` có 2 nút dịch ranh giới (`min-h-11`): **Đẩy câu cuối sang đoạn sau** (khi đoạn trên ≥ 2 câu) và **Kéo câu đầu lên đoạn trước** (khi đoạn dưới ≥ 2 câu) + hỗ trợ kéo thả (`draggable`) câu biên sang đoạn kề |
| Trạng thái | Cảnh báo mềm (`bg-warn/10 text-warn` + icon `AlertTriangle`) khi đoạn < 15 s hoặc > 30 s; nút **Đặt lại tự chia**; nút **Lưu ranh giới** (`Button` tone `blue`, disabled khi chưa đổi hoặc đang lưu hoặc `canSave === false`); `StateNotice` khi thành công/lỗi/tắt `NOIDI_ADMIN_PIPELINE` |
| Nút vào | Nút **Xem đoạn shadow** (`ButtonLink` tone `mist`) trên `/admin/lessons/system/[slug]` (href `/admin/lessons/${slug}/shadow-passages?source=db`) và trên `/admin/lessons/[slug]` (href `/admin/lessons/${slug}/shadow-passages`, hiện khi bài đã có audio) |

## 7. Các bước thực hiện

### Bước 1 — Mở rộng JSON Schema & Python `package.py` cho `shadowPassages`

- [x] Xong
- **File:** `packages/lesson-schema/lesson.schema.json` (sửa), `packages/lesson-schema/src/lesson.generated.ts` (sinh lại), `pipeline/src/noidi_pipeline/lesson/package.py` (sửa), `pipeline/tests/test_package.py` (sửa)
- **Làm gì:**
  1. Thêm trường tùy chọn `shadowPassages` vào `properties` của root `Lesson` trong `packages/lesson-schema/lesson.schema.json` như mục 4.
  2. Chạy `node packages/lesson-schema/scripts/generate.mjs` (hoặc script tương ứng trong `packages/lesson-schema/package.json`) để cập nhật `src/lesson.generated.ts`.
  3. Trong `pipeline/src/noidi_pipeline/lesson/package.py`: sau khi dựng `segments`, nếu `folder / "shadow-passages.json"` tồn tại, đọc JSON (chấp nhận dạng `{"passages": [[...]]}` hoặc mảng trực tiếp `[[...]]`), kiểm tra phủ đúng thứ tự `[s['id'] for s in segments]`, nếu hợp lệ thì gán `lesson['shadowPassages'] = passages`.
  4. Thêm test vào `pipeline/tests/test_package.py` cho trường hợp có `shadow-passages.json` hợp lệ và không hợp lệ (bỏ qua nếu không khớp).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs schema` và `node scripts/agents/verify.mjs pipeline` → xanh.
- **AC:** AC1.

### Bước 2 — Module thuần `src/features/shadowing/passages.ts` + unit tests

- [x] Xong
- **File:** `src/features/shadowing/passages.ts` (tạo), `src/features/shadowing/passages.test.ts` (tạo)
- **Tạo ra:**
  - `autoBuildShadowPassages(segments: readonly PlayerSegment[]): ShadowPassage[]`
  - `validateShadowPassageIds(segments: readonly PlayerSegment[], customIds: unknown): string[][] | null`
  - `resolveShadowPassages(segments: readonly PlayerSegment[], customIds?: unknown): ShadowPassage[]`
  - `movePassageBoundary(passages: readonly ShadowPassage[], boundaryIndex: number, direction: "push_down" | "pull_up"): ShadowPassage[]`
  - `passageDurationStatus(durationMs: number): "ok" | "short" | "long"` (`< 15_000` → `"short"`, `> 30_000` → `"long"`, ngược lại `"ok"`)
  - `splitPassageAssessmentBySentence(segments: readonly PlayerSegment[], result: AssessmentResult): SentenceAssessment[]`
  - `nextRecommendedSpeed(current: ShadowSpeed, overallScore: number): ShadowSpeed | null`
  - `formatPassageTime(ms: number): string` (ví dụ `0:15`)
- **Làm gì:**
  - `autoBuildShadowPassages`: gom câu liên tiếp, mục tiêu `[15_000, 30_000]` ms (ưu tiên gần `22_500` ms). Nếu đoạn cuối `< 15_000` ms và có ≥ 2 đoạn: thử gộp vào đoạn trước nếu tổng `<= 30_000` ms; nếu không, thử mượn câu cuối đoạn trước sang đoạn cuối nếu cả hai đều `>= 15_000` và `<= 30_000` ms. Câu đơn `> 30_000` ms giữ nguyên là 1 đoạn.
  - `splitPassageAssessmentBySentence`: chuẩn hóa từ (lowercase, bỏ dấu câu ngoài chữ/số/nháy đơn) để đối chiếu `result.words` vào từng `segment` theo thứ tự; từ `insertion` gắn vào câu đang duyệt; tính điểm câu là trung bình các từ non-insertion (từ `omission` tính 0, `score ?? 0`), làm tròn `0..100`; không bao giờ bỏ sót câu kể cả khi `result.words` rỗng hoặc ít từ hơn.
  - `passages.test.ts`: test đủ bài ngắn (< 15 s), bài nhiều câu chia 15–30 s, cân bằng đoạn cuối, câu đơn > 30 s, `validateShadowPassageIds` (đúng / thiếu câu / trùng câu / sai thứ tự), `movePassageBoundary` (push_down, pull_up, không tạo đoạn rỗng), `splitPassageAssessmentBySentence` (khớp chuẩn, có omission/insertion/dấu câu, `words` rỗng), `nextRecommendedSpeed` (0.75→0.9→1 khi ≥75, null khi <75 hoặc đã 1×).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `passages.test.ts` xanh.
- **AC:** AC1, AC2, AC4 + Trọng tâm review #4.

### Bước 3 — Mở rộng `POST /api/speech-assess` & `ClientScoringAdapter` cho `shadow_text`

- [x] Xong
- **File:** `src/lib/scoring/types.ts` (sửa), `src/lib/scoring/client.ts` (sửa), `src/app/api/speech-assess/route.ts` (sửa), `src/app/api/speech-assess/route.test.ts` (sửa)
- **Dùng:** `parseWavInfo` (`src/lib/scoring/wav.ts`)
- **Làm gì:**
  1. `types.ts`: `AssessPersistContext.mode` mở rộng thành `"repeat" | "shadow_text"`; thêm `passageIndex?: number`, `passageSegmentIds?: string[]`, `speed?: number`.
  2. `client.ts`: khi `persist` có `passageIndex`/`passageSegmentIds`/`speed`, gửi qua `FormData` (`passageSegmentIds` dạng JSON string). Khi `options?.persist?.mode === "shadow_text"` và `options.timeoutMs` chưa đặt, dùng timeout `15_000` ms.
  3. `route.ts`:
     - Đọc `mode` sớm hơn (mặc định `"repeat"` nếu không có `persist`, hoặc nhận `"repeat" | "shadow_text"` cả khi `persist="0"` để preview admin vẫn được phép audio 45 s & text 1200 ký tự!).
     - Với `mode === "shadow_text"`: `maxReferenceTextLen = 1200`, `maxSeconds = 45`, `timeoutMs = 15_000`.
     - Khi `persist === "1"` và `mode === "shadow_text"`: bắt buộc `passageSegmentIds` là mảng JSON 1–30 `SegmentId` không trùng; kiểm tra `segmentId === passageSegmentIds[0]`, bài `published`, và **mọi** `id` trong `passageSegmentIds` đều tồn tại trong `parsed.segments` của phiên bản đang học. Lưu `speech_attempt` với `mode = 'shadow_text'`, `audio_path = null`, `raw` ghi thêm `passageIndex`, `passageSegmentIds`, `speed` (không lưu file lên kho recordings).
  4. `route.test.ts`: thêm test cho `mode = "shadow_text"` thành công (38 s WAV, persist=1 lưu `speech_attempt` với `mode='shadow_text'`, `audio_path=null`), từ chối bài `draft` (404), từ chối `passageSegmentIds` chứa câu không tồn tại hoặc trùng lặp (400), từ chối WAV > 45 s (400), và `persist=0` không ghi `speech_attempt`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `route.test.ts` xanh.
- **AC:** AC2 + Trọng tâm review #1.

### Bước 4 — Copy, `extractShadowPassages` và DAL (`player/data.ts`, `admin/data.ts`)

- [x] Xong
- **File:** `src/content/shadowing.ts` (sửa), `src/content/admin.ts` (sửa), `src/features/player/controls.ts` (sửa), `src/features/player/data.ts` (sửa), `src/features/admin/data.ts` (sửa)
- **Dùng:** `validateShadowPassageIds` (`src/features/shadowing/passages.ts`)
- **Làm gì:**
  1. `src/content/shadowing.ts`: thêm nhánh `shadowText` đầy đủ chuỗi tiếng Việt (xác nhận tai nghe, chọn đoạn, tốc độ, đếm ngược, trạng thái đang shadow, điểm từng câu, tăng tốc độ, lỗi, hết quota, tổng kết).
  2. `src/content/admin.ts`: thêm nhánh `shadowPassages` (nút `"Xem đoạn shadow"`, tiêu đề trang, nhãn thời gian, nút dịch ranh giới, cảnh báo ngắn/dài, đặt lại, lưu, lỗi).
  3. `src/features/player/controls.ts`: thêm `extractShadowPassages(payload: unknown): string[][] | null` trả mảng `string[][]` thô từ `payload.shadowPassages` (hoặc `null`).
  4. `src/features/player/data.ts`: thêm `shadowPassages: string[][] | null` vào `LearnResult` (`getLearnLesson`).
  5. `src/features/admin/data.ts`:
     - Trong `getPreviewLesson`: đọc `shadowPassages` từ `shadow-passages.json` (khi `source === "local"`) hoặc `extractShadowPassages(stored.content?.payload)` (khi `source === "db"`), trả về trong `PreviewResult`.
     - Thêm `getShadowPassagesPage(slug: string, requested: "db" | null)` (gọi `requireAdmin`, tái sử dụng logic chọn nguồn `local`/`db` giống `getPreviewLesson`, trả về `lesson` segments, `savedPassages`, `source`, `hasOther`, `dbStatus`, `base`, `version`, `edit: { canSave, reason }`).
- **Skill:** `react-best-practices`: `async-parallel`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi.
- **AC:** AC1.

### Bước 5 — Trang Admin **Xem đoạn shadow**, server action và liên kết từ trang bài

- [x] Xong
- **File:** `src/app/admin/lessons/[slug]/shadow-passages/actions.ts` (tạo), `src/app/admin/lessons/[slug]/shadow-passages/actions.test.ts` (tạo), `src/features/admin/components/shadow-passages-editor.tsx` (tạo), `src/features/admin/components/shadow-passages-editor.test.tsx` (tạo), `src/app/admin/lessons/[slug]/shadow-passages/page.tsx` (tạo), `src/app/admin/lessons/system/[slug]/page.tsx` (sửa), `src/app/admin/lessons/[slug]/page.tsx` (sửa)
- **Dùng:** `resolveShadowPassages`, `validateShadowPassageIds`, `movePassageBoundary`, `passageDurationStatus`, `formatPassageTime` (`src/features/shadowing/passages.ts`), `getShadowPassagesPage` (`src/features/admin/data.ts`), `save_lesson_content` RPC
- **Làm gì:**
  1. `actions.ts`: `saveShadowPassages(input: unknown)` gọi `requireAdmin`, kiểm tra `slug`, `source`, `base`, `passages`.
     - `source === "local"`: kiểm tra `pipelineEnabled()` (fail-closed nếu tắt), đọc `audio/transcript.json` kiểm tra `createdAt === base` và `validateShadowPassageIds`, ghi `content/lessons/<slug>/shadow-passages.json` (`{ version: 1, passages }`), gọi `refresh()`.
     - `source === "db"`: kiểm tra `version` dương, trong `withUser(user, ...)` đọc `lesson` + `lesson_content`, kiểm `validateShadowPassageIds`, tạo payload mới với `shadowPassages`, kiểm `validateLesson(nextPayload).ok`, gọi `select public.save_lesson_content($1, $2, $3::jsonb) as version`, xử lý `stale_version` giống `preview/actions.ts`, gọi `refresh()`.
  2. `shadow-passages-editor.tsx` (`"use client"`): hiển thị danh sách đoạn, thời gian `startMs – endMs` + thời lượng, cảnh báo mềm nếu ngoài 15–30 s, các câu trong đoạn; thanh ranh giới giữa hai đoạn có nút **Đẩy câu cuối sang đoạn sau** / **Kéo câu đầu lên đoạn trước** (≥ 44 px) và hỗ trợ kéo thả câu biên; nút **Đặt lại tự chia** và **Lưu ranh giới**.
  3. `page.tsx`: Server Component bọc `<Suspense>`, gọi `getShadowPassagesPage`, render `AdminPage` + banner chuyển nguồn + `ShadowPassagesEditor`.
  4. Thêm nút `ButtonLink` **Xem đoạn shadow** vào `/admin/lessons/system/[slug]/page.tsx` (cạnh nút Xem trước như người học) và `/admin/lessons/[slug]/page.tsx` (khi `result.data.audio !== "missing"`).
  5. Viết `actions.test.ts` (admin ok DB/local, non-admin bị chặn, `pipelineEnabled()=false` bị chặn, ranh giới sai bị từ chối, `stale_version`) và `shadow-passages-editor.test.tsx` (render đoạn, bấm dịch ranh giới cập nhật đúng câu & thời lượng, hiện cảnh báo khi đoạn ngoài 15–30 s, gọi lưu).
- **Skill:** `react-best-practices`: `async-parallel`, `rerender-functional-setstate`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` và `node scripts/agents/verify.mjs types` → xanh.
- **AC:** AC1 + Trọng tâm review #2, #5.

### Bước 6 — Giao diện `ShadowTextSession` và tích hợp vào `ShadowingStep` / `LessonFlow`

- [x] Xong
- **File:** `src/features/shadowing/components/shadow-text-session.tsx` (tạo), `src/features/shadowing/components/shadow-text-session.test.tsx` (tạo), `src/features/shadowing/components/shadowing-step.tsx` (sửa), `src/features/listening/components/lesson-flow.tsx` (sửa), `src/app/(app)/lesson/[slug]/learn/page.tsx` (sửa), `src/app/admin/lessons/[slug]/preview/page.tsx` (sửa)
- **Dùng:** `resolveShadowPassages`, `splitPassageAssessmentBySentence`, `nextRecommendedSpeed`, `SHADOW_SPEEDS`, `SHADOW_PASS_SCORE`, `formatPassageTime` (`src/features/shadowing/passages.ts`), `createWavRecorder` (`src/features/scoring/recorder.ts`), `createClientScoringAdapter` (`src/lib/scoring/client.ts`), `playTurnCue` (`src/features/shadowing/cue.ts`), `resolveThresholdsForLevel`, `classifyWordByThreshold` (`src/lib/scoring/thresholds.ts`, `src/features/scoring/feedback.ts`)
- **Làm gì:**
  1. `shadow-text-session.tsx` (`"use client"`):
     - Props: `lesson`, `version`, `mode` (`"learner" | "preview"`), `audioUrl`, `shadowPassages`, `speakerLocked`, `micCheckedGood`, `learnerLevel`, `speechThresholds`, `onExit`, `onRecheckMic`.
     - Tính `passages = useMemo(() => resolveShadowPassages(lesson.segments, shadowPassages), [lesson.segments, shadowPassages])`.
     - Nếu `speakerLocked`: hiển thị `StateNotice` báo đang dùng loa, khóa nút Bắt đầu, có nút quay lại kiểm tra micro.
     - Xác nhận tai nghe: checkbox "Tôi đang đeo tai nghe" (mặc định `true` nếu `micCheckedGood`, `false` nếu chưa đo; phải tick mới bật nút **Bắt đầu đoạn**).
     - Chọn tốc độ `0.75× / 0.9× / 1×` (mặc định `0.75×` với nhãn `Gợi ý lần đầu`).
     - Bắt đầu đoạn: đếm ngược `3 → 2 → 1` (1 s/bước + `playTurnCue()`), rồi đồng thời khởi động `recorder.start()` và phát `<audio>` từ `passage.startMs` với `playbackRate = speed` (`preservesPitch = true`). Dùng `requestAnimationFrame` cập nhật `activeTimeMs` để tô sáng từ đang nói (`bg-sun/60 rounded-md`) và tự cuộn câu đang phát vào khung nhìn (`scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" })`). Khi `audio.currentTime * 1000 >= passage.endMs` hoặc `ended`: tạm dừng audio, chờ 450 ms đuôi, gọi `recorder.stop()`, chuyển sang `scoring` và gọi `adapter.assess(wavBytes, passage.text, "en-US", { timeoutMs: 15_000, persist: mode === "learner" ? { lessonSlug: lesson.slug, segmentId: passage.segmentIds[0], mode: "shadow_text", passageIndex: passage.index, passageSegmentIds: passage.segmentIds, speed } : undefined })`.
     - Hiển thị kết quả: điểm tổng + 4 chỉ số (`Độ chính xác`, `Trôi chảy`, `Ngữ điệu`, `Đầy đủ`) kèm delta Trôi chảy & Ngữ điệu so với lần trước của cùng đoạn; nút gợi ý tăng tốc độ (`nextRecommendedSpeed`) khi đạt ≥ 75; danh sách **Kết quả theo từng câu** (điểm câu + màu/icon/nhãn từng từ); nút **Lặp lại đoạn**, **Đoạn tiếp theo** / **Xem tổng kết**; gửi `track("sentence_recorded", { lesson_slug, lesson_version, segment_id: passage.segmentIds[0], mode: "shadow_text", score: result.overall })` ở chế độ `learner`.
     - Hủy / đổi đoạn / tháo tai nghe (`speakerLocked` chuyển `true`) / unmount: dọn sạch `setTimeout`, `cancelAnimationFrame`, dừng `<audio>`, gọi `recorder.cancel()`, bỏ qua kết quả `assess` đang bay.
  2. `shadowing-step.tsx`: nhận thêm `shadowPassages?: string[][] | null`; `activeMode` mở rộng thành `"none" | "repeat" | "shadowText"`; với thẻ `shadowText`: khi `availability.shadowText.locked` giữ huy hiệu `Lock` + `Khóa: cần tai nghe` (không bấm được), ngược lại hiện `Button` (`tone="blue"`) mở `ShadowTextSession`.
  3. `lesson-flow.tsx`, `learn/page.tsx`, `preview/page.tsx`: truyền `shadowPassages` từ DAL xuống `ShadowingStep`.
  4. `shadow-text-session.test.tsx`: test khóa khi `speakerLocked=true`, yêu cầu xác nhận tai nghe, luồng đếm ngược → ghi âm → chấm → hiện điểm từng câu, đạt ≥ 75 ở 0.75× hiện nút tăng 0.9× → đạt ≥ 75 ở 0.9× hiện nút tăng 1×, hủy giữa chừng gọi `recorder.cancel()` và không chấm, lỗi mạng giữ WAV và cho bấm **Chấm lại**.
- **Skill:** `react-best-practices`: `rerender-functional-setstate`, `rerender-memo` · `composition-patterns`: tránh boolean prop explosion.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs` → toàn bộ lint, types, test, schema, pipeline, build đều xanh.
- **AC:** AC2, AC3, AC4 + Trọng tâm review #3.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1 · Chia đoạn 15–30 s & admin chỉnh ranh giới | unit + pytest | `passages.test.ts`, `actions.test.ts`, `shadow-passages-editor.test.tsx`, `test_package.py` | Tự chia 15–30 s, cân bằng đoạn cuối, dịch ranh giới 2 chiều, lưu DB & local, đóng gói `lesson.json` |
| AC2 · Ghi âm liên tục cả đoạn, chấm và hiện từng câu | unit | `route.test.ts`, `passages.test.ts`, `shadow-text-session.test.tsx` | Ghi liên tục, gửi `mode=shadow_text`, tách điểm từng câu, lưu `speech_attempt` |
| AC3 · Khóa khi "Đang dùng loa" | unit + UI | `shadow-text-session.test.tsx`, Playwright | `speakerLocked=true` khóa thẻ ở `ShadowingStep` và khóa nút Bắt đầu |
| AC4 · Tăng tốc độ 0.75× → 0.9× → 1× | unit + UI | `passages.test.ts`, `shadow-text-session.test.tsx` | Mặc định 0.75×, đạt ≥ 75 gợi ý 0.9×, đạt ≥ 75 gợi ý 1× |
| Review #1 · Client gọi `/api/speech-assess` sai bài/segment/>45 s | unit | `src/app/api/speech-assess/route.test.ts` | Bài `draft` → 404, segment sai/trùng → 400, WAV > 45 s → 400 |
| Review #2 & #5 · Phân quyền admin & cờ `NOIDI_ADMIN_PIPELINE` | unit | `src/app/admin/lessons/[slug]/shadow-passages/actions.test.ts` | Non-admin bị chặn, `pipelineEnabled()=false` bị chặn, `stale_version` báo lỗi |
| Review #3 · Hủy / unmount giữa đếm ngược hoặc đang ghi | unit | `shadow-text-session.test.tsx` | Hủy timer/rAF/audio, gọi `recorder.cancel()`, không gọi `assess` |
| Review #4 · Máy chấm lệch số từ (omission/insertion) | unit | `passages.test.ts` | Không crash, đủ mọi câu, điểm 0..100 hợp lệ |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

## 10. Không được làm

- Không sửa migration DB đã merge, không thêm migration DB mới.
- Không thêm thư viện npm/pip ngoài những gì repo đã có.
- Không sửa hành vi chế độ `repeat` (E05-US02) hay `mic-check.ts` (E05-US01).
- Không dùng hex/px rời trong component; dùng token trong `src/app/globals.css`.

## 11. Câu hỏi còn mở

(Không có)
