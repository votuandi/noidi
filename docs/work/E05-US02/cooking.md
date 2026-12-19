---
id: E05-US02
status: implemented
implementer: story-implementer
updated: 2026-12-19
pr: https://github.com/votuandi/noidi/pull/36
---

# Cooking · E05-US02 · Nghe – nhắc lại từng câu

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong `docs/work/E05-US02/implement-report.md`. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Schema + pipeline + Admin tab **Bài test**: cho phép đổi thứ tự câu shadowing trọng tâm (nút Lên/Xuống), giữ nguyên thứ tự khi lưu `tests.json`, đóng gói `tests.shadow` tùy chọn vào `lesson.json`, fallback về thứ tự `segment.shadow === true` cho bài cũ.
- Logic thuần shadowing: xếp hàng câu luyện (nghe sót → trọng tâm đúng thứ tự → câu còn lại), tách cụm ý cho câu > 12 từ (luyện từng cụm rồi ghép cả câu), bộ VAD trình duyệt (dừng sau 0.8 s im lặng hoặc `clamp(2 × thời lượng câu, 4000, 25000)` ms) và `trimSilence` cắt khoảng lặng hai đầu giữ đệm 150 ms.
- Server & client chấm điểm: mở rộng `POST /api/speech-assess` nhận thêm `persist` (`"1"` | `"0"`), `lessonSlug`, `segmentId`, `mode` (`"repeat"`), xác thực bài `published` và `segmentId` rồi lưu thẳng `AssessmentResult` do server tính vào `public.speech_attempt`; preview admin gửi `persist="0"` (chấm thật, tính quota, không lưu `speech_attempt`).
- Giao diện `RepeatSession` trong `ShadowingStep`: rảnh tay mặc định bật + công tắc thủ công, tín hiệu âm thanh "đến lượt bạn", nghe lại 1× và nghe chậm 0.75×, tô màu từng từ kèm biểu tượng/nhãn, tự sang câu tiếp sau 2 s khi `overall >= 75`, gợi ý **Thử lại** khi `< 75`, tối đa 5 lần/mục/phiên, giữ WAV để **Chấm lại** khi lỗi mạng/timeout, tạm dừng chấm khi hết hạn mức nhưng vẫn nghe/ghi được, màn hình tổng kết phiên, gửi sự kiện `sentence_recorded` và `step_completed`.

**Không làm:**
- Shadow có chữ / không chữ / cả đoạn (`E05-US03`, `E05-US04`).
- Lưu file WAV lên kho `recordings` và nghe so sánh (`E05-US05`).
- Phân tích lỗi âm vị chi tiết / mẹo sửa tiếng Việt / `phoneme_stat` (`E06-US02`, `E06-US03`).
- Không tạo migration DB mới, không thêm gói npm/pip mới.

## 2. Chuẩn bị

Không có gói npm/pip hay biến môi trường mới. Tái sử dụng bảng `public.speech_attempt` đã có, `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, và `NOIDI_SPEECH_FAKE=1` khi chạy test/preview local.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json` | sửa | Thêm `tests.shadow` tùy chọn (mảng `SegmentId`, `uniqueItems: true`) | 1 |
| `packages/lesson-schema/src/lesson.generated.ts` | sinh lại | Chạy `npm run schema:generate` / script sinh kiểu | 1 |
| `pipeline/src/noidi_pipeline/lesson/tests_workflow.py` | sửa | Bỏ ép sort `edits['shadow']` theo thứ tự câu gốc | 1 |
| `pipeline/src/noidi_pipeline/lesson/package.py` | sửa | Đóng gói `shadow: list(tests['shadow'])` vào `packed_tests` | 1 |
| `pipeline/tests/test_lesson_tests_workflow.py`, `pipeline/tests/test_lesson_package.py` | sửa | Test giữ thứ tự `shadow` và đóng gói `tests.shadow` | 1 |
| `src/features/admin/components/tests-editor.tsx`, `src/content/admin.ts` | sửa | Thêm nút Lên/Xuống đổi thứ tự câu shadowing trong `ShadowSection` | 1 |
| `src/features/shadowing/queue.ts`, `queue.test.ts` | tạo | `extractShadowSegmentIds`, `buildRepeatQueue` | 2 |
| `src/features/shadowing/chunks.ts`, `chunks.test.ts` | tạo | `splitIntoChunks` chia cụm ý cho câu > 12 từ + bước ghép cả câu | 2 |
| `src/features/shadowing/vad.ts`, `vad.test.ts` | tạo | Máy trạng thái VAD (0.8 s im lặng, 2× thời lượng) và `trimSilence` | 2 |
| `src/app/api/speech-assess/route.ts`, `route.test.ts` | sửa | Hỗ trợ `persist=1`, xác thực bài `published` + `segmentId`, lưu `speech_attempt` | 3 |
| `src/lib/scoring/types.ts`, `src/lib/scoring/client.ts`, `client.test.ts` | sửa | `AssessOptions.persist`, trả về `attemptId` tùy chọn qua `AssessmentResult` hoặc `AssessWithAttempt` | 3 |
| `src/features/player/data.ts`, `src/features/admin/data.ts`, `src/app/(app)/lesson/[slug]/learn/page.tsx`, `src/app/admin/lessons/[slug]/preview/page.tsx`, `src/features/listening/components/lesson-flow.tsx` | sửa | Truyền `shadowSegmentIds`, `mode`, `lesson`, `version` xuống `ShadowingStep` | 4 |
| `src/features/shadowing/vad-recorder.ts`, `src/features/shadowing/cue.ts` | tạo | Ghi âm PCM + VAD thời gian thực + `trimSilence` + tín hiệu âm thanh "đến lượt bạn" | 5 |
| `src/features/vocab/use-clip-player.ts` | sửa | Thêm tùy chọn `onEnded?: () => void` trong `play()` để nối tiếp sau khi phát xong câu | 5 |
| `src/content/shadowing.ts` | sửa | Toàn bộ chuỗi tiếng Việt cho chế độ **Nghe – nhắc lại** | 6 |
| `src/features/shadowing/components/repeat-session.tsx`, `repeat-word-list.tsx` | tạo | Giao diện phiên luyện Nghe – nhắc lại, tô màu từ có nhãn/icon, tổng kết phiên | 6 |
| `src/features/shadowing/components/shadowing-step.tsx` | sửa | Mở chế độ **Nghe – nhắc lại** và gắn `RepeatSession` | 6 |

## 4. Dữ liệu

Không có migration DB mới. Dùng bảng `public.speech_attempt` hiện có (`db/migrations/20261107150000_baseline.sql`):
- `user_id = user.id`, `lesson_id = lesson.id`, `segment_id = segmentId`, `mode = 'repeat'`, `audio_path = null`
- `overall`, `accuracy`, `fluency`, `completeness`, `prosody` lấy trực tiếp từ `AssessmentResult` do server tính
- `words`: `JSON.stringify(result.words)`
- `raw`: `JSON.stringify({ provider: result.provider, locale: result.locale, referenceText: result.referenceText, latencyMs: result.latencyMs, audioSeconds: result.audioSeconds, chunkIndex, chunkTotal })`

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request (`multipart/form-data`, header `Authorization: Bearer <speechToken>`) | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/speech-assess` | POST | Trình duyệt (người học / admin preview / `/dev/scoring`) | Hiện có: `audio` (WAV), `referenceText`, `locale`. Mới (tùy chọn): `persist` (`"1"` \| `"0"`, mặc định `"0"`), `lessonSlug` (bắt buộc khi `persist="1"`), `segmentId` (`^s[1-9][0-9]*$`, bắt buộc khi `persist="1"`), `mode` (`"repeat"`, bắt buộc khi `persist="1"`), `chunkIndex` (int ≥ 0, tùy chọn), `chunkTotal` (int ≥ 1, tùy chọn) | `200`: `{ result: AssessmentResult, quota: SpeechQuota, attemptId?: string }` | `400` (`invalid`: `mode`/`segmentId` sai hoặc `segmentId` không thuộc bài), `404` (`not_found`: bài không tồn tại hoặc chưa `published`), giữ nguyên `401`/`403`/`413`/`429`/`502`/`503`/`504` |

## 6. UI spec

### A. Tab Admin Bài test — `ShadowSection` (`src/features/admin/components/tests-editor.tsx`)

- Route: `/admin/lessons/[slug]/tests` (đã có).
- Bố cục: chia 2 khối rõ ràng trong cùng thẻ `rounded-2xl border border-ink/10 bg-white p-5`:
  1. **Thứ tự câu shadowing đã chọn** (`<ol className="flex flex-col gap-2">`): mỗi dòng hiển thị số thứ tự (`1.`, `2.`, …), mã câu (`s1`), nội dung tiếng Anh (`lang="en"`), và 2 nút icon+text hoặc `aria-label` rõ ràng **Lên** (`ArrowUp`) / **Xuống** (`ArrowDown`) kích thước tối thiểu `min-h-11 min-w-11 rounded-full border border-ink/15 bg-mist/60 hover:bg-mist disabled:opacity-40`.
  2. **Chọn câu trong bài** (danh sách checkbox như hiện tại): khi tick chọn câu mới thì nối vào cuối mảng `value` (không ép sắp lại thứ tự đang có); khi bỏ chọn thì lọc bỏ khỏi `value`.
- Chuỗi tiếng Việt (thêm vào `src/content/admin.ts` mục `tests`):
  - `shadowOrderTitle: "Thứ tự luyện câu shadowing"`
  - `shadowMoveUp: (id: string) => \`Đưa câu ${id} lên trước\``
  - `shadowMoveDown: (id: string) => \`Đưa câu ${id} xuống sau\``

### B. Bước Shadowing & Phiên `RepeatSession` — route `/lesson/[slug]/learn` và `/admin/lessons/[slug]/preview`

Wireframe (375 px):
```
┌──────────────────────────────────┐
│ ← Quay lại chế độ  [Rảnh tay ●] │
│ Câu 2 / 8 · Cụm 1 / 2 · Lần 1/5 │
├──────────────────────────────────┤
│ [Nghe sót]  Speaker A            │
│ "Could you send me the report"   │
│  (Xem bản dịch ▾)                │
│                                  │
│ [🔊 Nghe lại] [🐢 Nghe 0.75×]    │
│                                  │
│ ┌──────────────────────────────┐ │
│ │ ● Đến lượt bạn — đang nghe…  │ │
│ │   ▁▃▆█▅▂  (tự dừng khi im)   │ │
│ └──────────────────────────────┘ │
│                                  │
│ [Dừng ghi]  [Câu tiếp →]         │
├──────────────────────────────────┤
│ Điểm: 84/100 · Đạt ✓             │
│ Tự sang câu tiếp sau 2s [Dừng]   │
│ [✓ Could] [✓ you] [! send] ...   │
│ [Thử lại (1/5)]   [Câu tiếp →]   │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Container | Nằm trong `<section className="flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8">` của `ShadowingStep` (`max-w-3xl` từ trang học/preview) |
| Khoảng cách | Khối cách `gap-5` (20 px) đến `gap-6` (24 px); thẻ câu `rounded-2xl border border-ink/10 bg-white p-5 sm:p-6` |
| Màu | Nền thẻ `bg-white`, nền khung trạng thái `bg-mist/60`; đạt `text-good bg-good/10`, cần chỉnh `text-warn bg-warn/10`, sai/lỗi `text-bad bg-bad/10`; huy hiệu Nghe sót `bg-tangerine/15 text-ink`, Trọng tâm `bg-azure/10 text-azure`, Cụm ý `bg-sun/40 text-ink` |
| Kiểu chữ | Câu tiếng Anh (`lang="en"`): `text-xl sm:text-2xl font-semibold leading-relaxed text-ink`; điểm tổng: `font-display text-3xl font-extrabold text-ink`; nhãn trạng thái: `text-sm font-semibold` |
| Bo góc, bóng | Thẻ `rounded-2xl`, nút `rounded-full`, vùng trạng thái `rounded-2xl` |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), `MicCheckPanel` |
| Trạng thái | `idle` (nút Bắt đầu câu), `playing` (đang phát mẫu 1×/0.75×), `cue` (tín hiệu đến lượt bạn 120 ms), `recording` (đang ghi + sóng âm `animate-wave` + nút Dừng), `scoring` (đang chấm với spinner/pulse), `result` (điểm + màu từng từ có icon + đếm ngược 2 s nếu ≥ 75 hoặc gợi ý Thử lại nếu < 75), `no_speech` (chưa nghe thấy giọng + Thử lại), `error` (giữ WAV + nút Chấm lại), `quota_exceeded` (thông báo hết hạn mức hôm nay, vẫn nghe & ghi được), `summary` (tổng số câu đã luyện, điểm trung bình, số câu đạt, danh sách câu dưới 75 + nút Luyện lại câu chưa đạt & Quay lại chọn chế độ) |
| Responsive | 375 px: thanh điều khiển xếp cột/wrap gọn, nút chính full-width khi cần; 768 px & 1280 px: nút hành động nằm ngang `flex-wrap items-center gap-3` |
| Chuyển động | `motion/react` spring `damping: 1.0` (`bounce: 0`, `duration: 0.25`) cho chuyển thẻ câu; `animate-wave` khi đang ghi; tôn trọng `useReducedMotion()` (tắt trượt và sóng lặp) |
| A11y | `role="status"` / `aria-live="polite"` cho chuyển trạng thái & đếm ngược; `aria-pressed` cho công tắc Rảnh tay; vùng chạm ≥ 44 px (`min-h-11` / `min-h-13`); từ có màu luôn kèm icon (`Check`, `AlertTriangle`, `X`) hoặc `sr-only` nhãn lỗi ("Tốt", "Cần chỉnh", "Đọc sai", "Thiếu", "Thừa"); câu tiếng Anh đặt `lang="en"` |
| Chữ trên giao diện | Xem bảng chuỗi ở Bước 6 (`src/content/shadowing.ts`) |

## 7. Các bước thực hiện

### Bước 1 — Schema, pipeline & Admin đổi thứ tự câu shadowing

- [x] Xong
- **File:**
  - `packages/lesson-schema/lesson.schema.json` (sửa) + `packages/lesson-schema/src/lesson.generated.ts` (sinh lại)
  - `pipeline/src/noidi_pipeline/lesson/tests_workflow.py` (sửa)
  - `pipeline/src/noidi_pipeline/lesson/package.py` (sửa)
  - `pipeline/tests/test_lesson_tests_workflow.py`, `pipeline/tests/test_lesson_package.py` (sửa)
  - `src/features/admin/components/tests-editor.tsx`, `src/content/admin.ts` (sửa)
- **Làm gì:**
  1. Trong `packages/lesson-schema/lesson.schema.json` mục `definitions.Tests.properties`, thêm trường tùy chọn `shadow`: `{ "type": "array", "minItems": 1, "maxItems": 20, "uniqueItems": true, "items": { "$ref": "#/definitions/SegmentId" }, "description": "Thứ tự câu shadowing trọng tâm" }` (không thêm vào `required` để tương thích bài cũ). Chạy script sinh `src/lesson.generated.ts` (`node packages/lesson-schema/scripts/generate.mjs` hoặc `npm run schema:generate`).
  2. Trong `pipeline/src/noidi_pipeline/lesson/tests_workflow.py` hàm `apply_tests_edits` (dòng 137–138), **xóa** 2 dòng ép sort `edits['shadow'].sort(...)` để giữ đúng thứ tự admin chọn; vẫn giữ validate không trùng và thuộc `transcript['lines']`.
  3. Trong `pipeline/src/noidi_pipeline/lesson/package.py` hàm `build_lesson` (dòng 39), thêm `packed_tests['shadow'] = list(tests['shadow'])`.
  4. Cập nhật `pipeline/tests/test_lesson_tests_workflow.py` (test đổi thứ tự `['s3', 's1', 's2', ...]` được giữ nguyên) và `pipeline/tests/test_lesson_package.py` (assert `lesson['tests']['shadow'] == tests['shadow']`).
  5. Trong `src/features/admin/components/tests-editor.tsx` hàm `ShadowSection`:
     - Sửa `toggle(id, on)`: khi `on` là `true` thì `[...value, id]` (nếu chưa có), khi `false` thì `value.filter((x) => x !== id)`.
     - Thêm `move(index, delta)` hoán đổi phần tử `index` và `index + delta`.
     - Hiển thị danh sách `<ol>` các câu đang chọn theo đúng thứ tự `value` kèm nút Lên/Xuống (`min-h-11 min-w-11`, `aria-label` từ `adminCopy.tests.shadowMoveUp`/`shadowMoveDown`), phía dưới là danh sách checkbox chọn/bỏ chọn.
- **Skill:** `react-best-practices` (`rerender-functional-setstate`)
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs schema pipeline` → pass toàn bộ schema & pytest.
- **AC:** Kỳ vọng Admin đổi thứ tự câu shadowing ở tab Bài test.

### Bước 2 — Logic thuần shadowing: xếp hàng, tách cụm ý, VAD & cắt khoảng lặng

- [x] Xong
- **File:**
  - `src/features/shadowing/queue.ts` + `src/features/shadowing/queue.test.ts` (tạo)
  - `src/features/shadowing/chunks.ts` + `src/features/shadowing/chunks.test.ts` (tạo)
  - `src/features/shadowing/vad.ts` + `src/features/shadowing/vad.test.ts` (tạo)
- **Tạo ra:**
  - `queue.ts`:
    - `export type QueueSource = "missed" | "focus" | "lesson";`
    - `export interface QueuedSentence { segment: PlayerSegment; source: QueueSource; }`
    - `export function extractShadowSegmentIds(payload: unknown): string[]` — ưu tiên `payload.tests.shadow` nếu là mảng string hợp lệ; nếu không có thì fallback `payload.segments.filter(s => s.shadow === true).map(s => s.id)`.
    - `export function buildRepeatQueue(segments: PlayerSegment[], missedSegmentIds: readonly string[], shadowSegmentIds: readonly string[]): QueuedSentence[]` — xếp `missedSegmentIds` (source `"missed"`) → `shadowSegmentIds` (source `"focus"`) → các câu còn lại theo thứ tự `segments` (source `"lesson"`), khử trùng lặp và bỏ ID không tồn tại.
  - `chunks.ts`:
    - `export const CHUNK_WORD_THRESHOLD = 12;`
    - `export interface PracticeItem { key: string; segmentId: string; speakerLabel: string; source: QueueSource; kind: "chunk" | "full"; chunkIndex: number; chunkTotal: number; text: string; vi: string | null; startMs: number; endMs: number; wordCount: number; }`
    - `export function splitIntoChunks(item: QueuedSentence): PracticeItem[]` — nếu `segment.words.length <= 12`: trả 1 mục `kind: "full"`, `chunkIndex: 0`, `chunkTotal: 1`. Nếu `> 12`: chia `words` thành `k = Math.ceil(words.length / 8)` cụm (mỗi cụm tối thiểu 4 từ, ưu tiên cắt tại: 1) từ kết thúc bằng `, ; : — – ? ! .`, 2) từ kế tiếp là liên từ/mệnh đề `and|but|or|so|because|when|while|if|that|which|before|after|until|since|although|though|however`, 3) khoảng nghỉ lớn nhất `words[i+1].s - words[i].e`, 4) điểm chia đều); tạo `k` mục `kind: "chunk"` (startMs/endMs từ từ đầu/cuối cụm) + 1 mục cuối `kind: "full"` (toàn câu).
    - `export function buildPracticePlan(queue: readonly QueuedSentence[]): PracticeItem[]`
  - `vad.ts`:
    - `export const VAD_SILENCE_STOP_MS = 800;`
    - `export const VAD_MIN_MAX_DURATION_MS = 4_000;`
    - `export const VAD_MAX_DURATION_CAP_MS = 25_000;`
    - `export const VAD_MIN_SPEECH_MS = 120;`
    - `export const VAD_TRIM_PAD_MS = 150;`
    - `export function computeMaxRecordMs(sentenceDurationMs: number): number` — `Math.max(4000, Math.min(25000, Math.round(sentenceDurationMs * 2)))`.
    - `export function createVadTracker(opts: { sampleRate: number; sentenceDurationMs: number; initialNoiseRms?: number })` → `{ push(samples: Float32Array): { level: number; state: "waiting" | "speaking" | "trailing" | "stopped"; stopReason: null | "silence" | "max_duration" | "no_speech"; elapsedMs: number } }` — tự hiệu chỉnh ngưỡng nền từ `initialNoiseRms` hoặc 150 ms đầu, `threshold = Math.max(0.015, noiseRms * 2.5)`, dừng `"silence"` sau 800 ms im lặng kể từ khi đã nói ≥ 120 ms, dừng `"max_duration"` nếu quá `computeMaxRecordMs`, dừng `"no_speech"` nếu hết `computeMaxRecordMs` mà chưa phát hiện giọng nói.
    - `export function trimSilence(samples: Float32Array, sampleRate: number, opts?: { threshold?: number; padMs?: number }): { trimmed: Float32Array; hadSpeech: boolean; trimmedStartMs: number; trimmedEndMs: number }` — tính RMS theo cửa sổ 20 ms, tìm khung đầu/cuối vượt ngưỡng, giữ đệm `padMs` (150 ms) hai đầu; nếu không có khung nào vượt ngưỡng trả `hadSpeech: false` và `trimmed` rỗng.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/shadowing/queue.test.ts src/features/shadowing/chunks.test.ts src/features/shadowing/vad.test.ts` → toàn bộ test pass.
- **AC:** AC2 (VAD + cắt khoảng lặng), AC3 (chia cụm > 12 từ), Kỳ vọng (xếp hàng nghe sót + trọng tâm đúng thứ tự).

### Bước 3 — Server lưu `speech_attempt` trong `POST /api/speech-assess` & cập nhật `ClientScoringAdapter`

- [x] Xong
- **File:**
  - `src/app/api/speech-assess/route.ts`, `src/app/api/speech-assess/route.test.ts` (sửa)
  - `src/lib/scoring/types.ts`, `src/lib/scoring/client.ts`, `src/lib/scoring/client.test.ts` (sửa)
- **Làm gì:**
  1. Trong `src/lib/scoring/types.ts`: thêm `export interface AssessPersistContext { lessonSlug: string; segmentId: string; mode: "repeat"; chunkIndex?: number; chunkTotal?: number; }`, thêm `persist?: AssessPersistContext` vào `AssessOptions`, và `attemptId?: string` vào `AssessmentResult` (tùy chọn để không vỡ code cũ).
  2. Trong `src/app/api/speech-assess/route.ts`:
     - Đọc thêm `persist`, `lessonSlug`, `segmentId`, `mode`, `chunkIndex`, `chunkTotal` từ `formData`.
     - Nếu `persist === "1"`:
       - Kiểm tra `lessonSlug` (`/^[a-z0-9]+(-[a-z0-9]+)*$/`, ≤ 80 ký tự), `segmentId` (`/^s[1-9][0-9]*$/`), `mode === "repeat"` → sai trả `400 { code: "invalid", message }`.
       - Trước khi gọi `adapter.assess(...)`: trong `withUser(user, ...)` kiểm tra bài tồn tại với `status = 'published'`, lấy `pinnedVersion` (giống `test-attempt/route.ts`), lấy `lesson_content.payload` và xác minh `segmentId` có trong `segmentsFromPayload(payload)`. Không thấy bài → trả `404`; `segmentId` không thuộc bài → trả `400` (không gọi máy chấm, không trừ quota).
       - Sau khi `adapter.assess(...)` thành công và ghi `speech_usage_log`: chèn 1 dòng vào `public.speech_attempt` qua `withUser(user, ...)` với các điểm từ `result` (tuyệt đối không đọc bất kỳ trường điểm nào từ `formData`), lấy `returning id`, trả `{ result: { ...result, attemptId }, quota: updatedQuota }`.
     - Nếu `persist !== "1"` (mặc định, dùng cho preview admin và `/dev/scoring`): không chèn `speech_attempt`, giữ nguyên hành vi cũ.
     - Bảo đảm `adapter.assess(...)` chỉ nhận `(audioBytes, referenceText, locale, { timeoutMs })` — không truyền `lessonSlug`/`segmentId`/`user.id` lên Azure.
  3. Trong `src/lib/scoring/client.ts`: khi `options?.persist` có mặt, gắn `persist="1"`, `lessonSlug`, `segmentId`, `mode`, và `chunkIndex`/`chunkTotal` (nếu có) vào `FormData` trong `sendAssess`.
  4. Bổ sung unit test trong `src/app/api/speech-assess/route.test.ts` và `src/lib/scoring/client.test.ts` cho: `persist=1` lưu `speech_attempt` đúng điểm server trả về, từ chối bài `draft` (404), từ chối `segmentId` không tồn tại (400), bỏ qua điểm giả từ client, `persist=0` không gọi insert `speech_attempt`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/api/speech-assess/route.test.ts src/lib/scoring/client.test.ts` → pass.
- **AC:** AC4 (lưu mọi `speech_attempt`), Admin preview không lưu `speech_attempt`, Trọng tâm review #1 & #5.

### Bước 4 — Truyền `shadowSegmentIds` và thông tin bài vào `LessonFlow` → `ShadowingStep`

- [x] Xong
- **File:**
  - `src/features/player/data.ts` (sửa)
  - `src/features/admin/data.ts` (sửa)
  - `src/app/(app)/lesson/[slug]/learn/page.tsx` (sửa)
  - `src/app/admin/lessons/[slug]/preview/page.tsx` (sửa)
  - `src/features/listening/components/lesson-flow.tsx` (sửa)
- **Dùng:** `extractShadowSegmentIds(payload: unknown): string[]` từ `src/features/shadowing/queue.ts`.
- **Làm gì:**
  1. `getLearnLesson` (`src/features/player/data.ts`): trả thêm `shadowSegmentIds: extractShadowSegmentIds(content?.payload)`.
  2. `getPreviewLesson` (`src/features/admin/data.ts`): trả thêm `shadowSegmentIds: string[]` — với `source === "local"`, đọc từ `localTests.shadow` (nếu có, lọc string hợp lệ); với `source === "db"`, dùng `extractShadowSegmentIds(stored.content?.payload)`.
  3. Truyền `shadowSegmentIds` từ `learn/page.tsx` và `preview/page.tsx` vào `LessonFlow`, rồi từ `LessonFlow` truyền `lesson`, `version`, `mode`, `prioritySegments={listeningResult.missedSentences}`, `shadowSegmentIds` vào `ShadowingStep`.
- **Skill:** `react-best-practices` (`server-serialization`)
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi kiểu.
- **AC:** Kỳ vọng thứ tự câu shadowing ở cả trang học và trang xem trước admin.

### Bước 5 — Bộ ghi âm VAD (`vad-recorder.ts`), tín hiệu âm thanh (`cue.ts`) & `useClipPlayer` `onEnded`

- [x] Xong
- **File:**
  - `src/features/vocab/use-clip-player.ts` (sửa)
  - `src/features/shadowing/cue.ts` (tạo)
  - `src/features/shadowing/vad-recorder.ts` (tạo)
- **Dùng:** `VOICE_CONSTRAINTS` (`mic-check.ts`), `encodeWav16kMono` (`wav.ts`), `createVadTracker`, `trimSilence` (`vad.ts`).
- **Tạo ra:**
  - `useClipPlayer.play(key, range, options?: { playbackRate?: number; onEnded?: () => void })`: gọi `onEnded` chỉ khi clip phát tới `range.endMs` hoặc `<audio>` kết thúc tự nhiên (không gọi khi người dùng bấm `stop()`, đổi tab hoặc unmount).
  - `cue.ts`: `export function playTurnCue(): Promise<void>` — phát âm thanh nhẹ ~120 ms (Web Audio oscillator 660 Hz → 880 Hz, gain 0.12 với fade-in/out 15 ms), bắt mọi lỗi silently để không bao giờ chặn luồng ghi nếu `AudioContext` bị hạn chế.
  - `vad-recorder.ts`:
    - `export interface VadRecordResult { wavBytes: Uint8Array; blob: Blob; durationMs: number; hadSpeech: boolean; stopReason: "manual" | "silence" | "max_duration" | "no_speech"; }`
    - `export function createVadRecorder(): { start(opts: { sentenceDurationMs: number; autoStop: boolean; initialNoiseRms?: number; onLevel?: (level: number) => void; onAutoStop?: (result: VadRecordResult) => void }): Promise<void>; stop(): Promise<VadRecordResult>; cancel(): void; isRecording(): boolean; }`
    - Ghi PCM qua `AudioWorklet` (fallback `ScriptProcessorNode`, giống `src/features/scoring/recorder.ts`), gọi `tracker.push(chunk)` mỗi frame, cập nhật `onLevel`; khi `autoStop` bật và `stopReason !== null`, tự dừng, chạy `trimSilence()`, mã hóa `encodeWav16kMono` (khi `hadSpeech`), giải phóng `MediaStream`/`AudioContext`, rồi gọi `onAutoStop`. Khi `cancel()` được gọi thì hủy sạch và không gọi `onAutoStop`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi kiểu.
- **AC:** AC1, AC2, Trọng tâm review #2 & #3.

### Bước 6 — Giao diện `RepeatSession`, tô màu từ & tích hợp vào `ShadowingStep`

- [x] Xong
- **File:**
  - `src/content/shadowing.ts` (sửa)
  - `src/features/shadowing/components/repeat-word-list.tsx` (tạo)
  - `src/features/shadowing/components/repeat-session.tsx` (tạo)
  - `src/features/shadowing/components/shadowing-step.tsx` (sửa)
- **Làm gì:**
  1. Thêm đầy đủ chuỗi tiếng Việt vào `src/content/shadowing.ts` dưới nhánh `repeat`: nút `start: "Bắt đầu luyện"`, `back: "Quay lại chế độ"`, `handsFree: "Rảnh tay"`, `manual: "Thủ công"`, `replay: "Nghe lại"`, `replaySlow: "Nghe 0.75×"`, `record: "Bấm để nói"`, `stopRecord: "Dừng ghi"`, `retry: "Thử lại"`, `rescore: "Chấm lại"`, `next: "Câu tiếp"`, `pauseAuto: "Dừng tự chuyển"`, `showVi: "Xem bản dịch"`, `hideVi: "Ẩn bản dịch"`, `sourceBadges: { missed: "Nghe sót", focus: "Trọng tâm", lesson: "Trong bài" }`, `chunkBadge: (i: number, n: number) => \`Cụm ${i}/${n}\``, `fullSentenceBadge: "Ghép cả câu"`, `progress: (i: number, n: number) => \`Câu ${i}/${n}\``, `attemptBadge: (n: number, max: number) => \`Lần ${n}/${max}\``, `attemptLimitReached: "Đã đủ 5 lần thử cho mục này."`, `states: { playing: "Đang phát câu mẫu…", cue: "Chuẩn bị…", recording: "Đến lượt bạn — đang nghe…", recordingManual: "Đang ghi âm — bấm Dừng khi nói xong", scoring: "Đang chấm phát âm…", noSpeech: "Chưa nghe thấy giọng nói. Nói gần micro hơn rồi thử lại nhé." }`, `passLabel: "Đạt"`, `retryHint: "Dưới 75 điểm — thử nói lại nhé"`, `autoNext: (sec: number) => \`Tự sang câu tiếp sau ${sec} giây\``, `quotaNotice: "Bạn đã dùng hết hạn mức chấm hôm nay. Bạn vẫn có thể nghe mẫu và tự luyện nói."`, `previewNotice: "Chế độ xem trước: chấm thật và tính vào hạn mức của admin, không lưu vào lịch sử học."`, `summary`: tiêu đề `"Hoàn thành phiên Nghe – nhắc lại"`, nhãn số câu đã luyện, điểm trung bình, số câu đạt, nút `"Luyện lại câu chưa đạt"`, `"Luyện lại từ đầu"`, `"Quay lại chế độ"`.
  2. `repeat-word-list.tsx`: hiển thị từng `WordScore` (`lang="en"`):
     - `errorType === "none"` và `(score ?? 0) >= 80`: `bg-good/10 text-good` + icon `Check` + `sr-only` "Tốt"
     - `errorType === "none"` và `60 <= (score ?? 0) < 80`: `bg-warn/10 text-warn` + icon `AlertTriangle` + `sr-only` "Cần chỉnh"
     - Còn lại (`< 60` hoặc `mispronunciation`/`omission`/`insertion`): `bg-bad/10 text-bad` + icon `X` (với `omission` thêm `line-through`) + nhãn ngắn loại lỗi ("Thiếu" / "Thừa" / "Sai") để không truyền đạt chỉ bằng màu.
  3. `repeat-session.tsx`:
     - Props: `{ lessonSlug: string; version: number | null; mode: "learner" | "preview"; audioUrl: string | null; items: PracticeItem[]; initialNoiseDb: number | null; onExit: () => void }`.
     - State `handsFree = true` (mặc định bật), công tắc chuyển rảnh tay/thủ công (khi tắt giữa lúc đếm ngược hoặc ghi thì hủy đếm ngược / tắt autoStop).
     - Luồng một mục: bấm bắt đầu (hoặc tự chạy ở câu tiếp theo trong rảnh tay) → phát clip 1× (`useClipPlayer` với `onEnded`) → phát `playTurnCue()` → mở `vadRecorder.start({ sentenceDurationMs: item.endMs - item.startMs, autoStop: handsFree, initialNoiseRms })` → khi dừng: nếu `!hadSpeech` sang trạng thái `no_speech` (không gọi API, không tăng lượt thử); nếu có giọng và chưa vượt quota: lưu `lastWavRef` để dùng cho **Chấm lại**, gọi `clientAdapter.assess(wavBytes, item.text, "en-US", mode === "learner" ? { persist: { lessonSlug, segmentId: item.segmentId, mode: "repeat", chunkIndex: item.chunkIndex, chunkTotal: item.chunkTotal } } : undefined)` → tăng `attempts` (tối đa 5) → hiện điểm & `RepeatWordList` → nếu `mode === "learner"` gọi `track("sentence_recorded", { lesson_slug: lessonSlug, lesson_version: version, mode: "repeat", score: result.overall })` (khi `version !== null`).
     - Khi `result.overall >= 75` và `handsFree === true`: bắt đầu đếm ngược 2 giây tự chuyển mục tiếp theo (có nút **Dừng tự chuyển** và tự hủy nếu người học bấm **Nghe lại**, **Nghe 0.75×**, **Thử lại** hoặc rời trang).
     - Khi `result.overall < 75`: không tự chuyển, hiển thị gợi ý **Thử lại** (trừ khi đã đủ 5/5) và nút **Câu tiếp**.
     - Khi hết danh sách: chuyển màn hình `summary`, gọi `track("step_completed", { lesson_slug: lessonSlug, lesson_version: version, step: "shadowing", active_ms })` nếu `mode === "learner"` và `version !== null`.
     - Dọn tài nguyên đầy đủ trong `useEffect` cleanup (hủy timer, dừng audio, `vadRecorder.cancel()`, hủy `AbortController`) khi unmount hoặc `visibilitychange` sang `hidden`.
  4. `shadowing-step.tsx`:
     - Nhận props mới: `lesson?: PlayerLesson`, `version?: number | null`, `mode?: "learner" | "preview"`, `shadowSegmentIds?: string[]`, giữ tương thích `prioritySegments` & `audioUrl`.
     - Trên thẻ chế độ `repeat`: thay nhãn "Sắp có" bằng nút `Button` tone `blue` `"Bắt đầu luyện"` (chỉ disable khi không có câu nào hoặc `audioUrl === null`); khi bấm thì mở `RepeatSession`. Các chế độ `shadowText`, `shadowBlind`, `shadowFull` giữ nguyên nhãn "Sắp có" / "Khóa: cần tai nghe".
- **Skill:** `react-best-practices` (`rerender-derived-state-no-effect`, `rerender-functional-setstate`), `composition-patterns` (`architecture-avoid-boolean-props`)
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → 0 lỗi.
- **AC:** AC1, AC2, AC3, AC4, AC5, toàn bộ User journey Người học & Admin.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC2 (VAD 0.8 s, 2× thời lượng, cắt khoảng lặng) | unit | `src/features/shadowing/vad.test.ts` | Phát hiện giọng nói rồi dừng sau 0.8 s im lặng; dừng cứng tại 2× thời lượng; giữ im lặng hoàn toàn trả `no_speech`; `trimSilence` cắt đầu/đuôi và giữ đệm 150 ms |
| AC3 (Câu > 12 từ tách cụm ý) | unit | `src/features/shadowing/chunks.test.ts` | Câu ≤ 12 từ giữ 1 mục full; câu > 12 từ chia cụm tại dấu câu / liên từ / khoảng nghỉ kèm timestamp đúng + bước ghép cả câu |
| Kỳ vọng xếp hàng & thứ tự Admin | unit + pytest | `src/features/shadowing/queue.test.ts`, `pipeline/tests/test_lesson_tests_workflow.py`, `pipeline/tests/test_lesson_package.py` | Nghe sót đứng đầu → trọng tâm đúng thứ tự `tests.shadow` → câu còn lại, không trùng; fallback `segment.shadow`; pipeline giữ nguyên thứ tự đổi tay và đóng gói `tests.shadow` |
| AC4 + Review #1 & #5 (Lưu `speech_attempt`, chống sửa điểm, preview không lưu, không rò PII lên Azure) | unit | `src/app/api/speech-assess/route.test.ts`, `src/lib/scoring/client.test.ts` | `persist=1` lưu đúng điểm server; `persist=0` không insert; bài `draft` trả 404; `segmentId` không thuộc bài trả 400; `adapter.assess` không nhận `lessonSlug`/`userId` |
| AC1, AC4, AC5 + Review #2, #3, #4 (UI rảnh tay/thủ công, 0.75×, 5 lần, Chấm lại, hết quota) | unit + UI Playwright | `src/features/shadowing/components/repeat-session.test.tsx` (hoặc kiểm tra qua `ui-verifier` Playwright 375/768/1280 px) | Render chế độ Nghe – nhắc lại trên `/lesson/[slug]/learn` và `/admin/lessons/[slug]/preview`, kiểm tra responsive 375/768/1280 px, console sạch, không lỗi layout |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

## 10. Không được làm

- Không tạo migration DB mới, không sửa `db/migrations/*`.
- Không thêm gói npm hay pip mới.
- Không sửa hành vi hiện có của `/dev/scoring` và `createWavRecorder()`.
- Không gửi điểm từ client lên server để lưu `speech_attempt`.
- Không commit/push từ subagent `story-implementer`.

## 11. Câu hỏi còn mở

(không có)
