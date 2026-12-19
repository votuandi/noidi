---
id: E05-US05
status: implemented
implementer: antigravity-subagent
updated: 2026-12-19
pr: https://github.com/votuandi/noidi/pull/38
---

# Cooking · E05-US05 · Nghe lại và so sánh bản ghi

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration DB thêm `profile.recording_retention_days` (mặc định 30, nhận `0 | 7 | 30 | 90`) và `speech_attempt.audio_expires_at` + constraint + index + pgTAP test.
- Helper server `src/lib/scoring/recordings.ts`: lưu bản ghi WAV đầu tiên (`first`) và bản tốt nhất (`best`) theo `(user_id, lesson_id, itemKey)`, tự cắt tỉa file `best` cũ, không lưu khi `retentionDays = 0` hoặc `preview`, tạo signed URL qua `createRecordingSignedUrl`.
- Tích hợp lưu bản ghi vào `POST /api/speech-assess` (trả thêm `savedRecordings`) và tải `savedSpeechRecordings` trong `src/features/player/data.ts`.
- Module thuần `src/features/shadowing/waveform.ts` (trích biên độ WAV PCM 16-bit và `Float32Array` có cache `AudioBuffer`) và `src/features/shadowing/compare.ts` (điều phối thứ tự phát, lặp, ghép khoảng từ gốc / người học).
- Component `ComparePanel` (`src/features/shadowing/components/compare-panel.tsx`) gắn vào `RepeatSession`, truyền `initialSavedRecordings` từ `learn/page.tsx` → `LessonFlow` → `ShadowingStep` → `RepeatSession`; admin preview dùng đầy đủ nút So sánh không lưu DB/storage.
- Unit test đầy đủ cho từng module, route và component.

**Không làm:**
- Không làm trang Cài đặt chọn thời hạn lưu, cron xóa bản ghi quá hạn, tải dữ liệu hay xóa tài khoản (thuộc E07-US04).
- Không thêm thư viện npm ngoài.
- Không sửa giao diện admin CMS.

## 2. Chuẩn bị (điều phối viên làm trước)

Không cần cài gói npm hay thêm biến môi trường mới. Các bước cần Docker/Postgres (`npm run db:reset`, `npm run db:types`, `npm run db:check`) do điều phối viên chạy ở Pha 3c sau khi implement xong.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261219213000_speech_recordings_retention.sql` | tạo | Thêm `profile.recording_retention_days` và `speech_attempt.audio_expires_at` + index | 1 |
| `db/tests/17_speech_recordings_retention.test.sql` | tạo | pgTAP test cho cột, constraint và RLS của migration mới | 1 |
| `src/lib/scoring/types.ts` | sửa | Thêm kiểu `SavedRecordingView`, `SavedRecordingPair`, `savedRecordings?` trên `AssessmentResult` | 2 |
| `src/lib/scoring/recordings.ts` | tạo | Logic lưu/cắt tỉa bản `first` & `best`, gom nhóm theo `itemKey`, ký URL | 2 |
| `src/lib/scoring/recordings.test.ts` | tạo | Unit test cho `recordings.ts` (first, best, retention=0, lỗi deleteObject, hết hạn) | 2 |
| `src/app/api/speech-assess/route.ts` | sửa | Tích hợp `saveAttemptRecordingAndPrune` khi `persist=1`, trả `savedRecordings` | 2 |
| `src/app/api/speech-assess/route.test.ts` | sửa | Thêm test lưu `first`/`best`, không lưu khi `retention=0` hoặc `persist=0` | 2 |
| `src/lib/scoring/client.ts` | sửa | Giữ nguyên `result.savedRecordings` khi parse response | 2 |
| `src/features/player/data.ts` | sửa | Tải `savedSpeechRecordings` còn hạn kèm signed URL cho `/lesson/[slug]/learn` | 2 |
| `src/features/shadowing/waveform.ts` | tạo | Trích đỉnh dạng sóng từ WAV PCM 16-bit và `Float32Array` + cache `AudioBuffer` | 3 |
| `src/features/shadowing/waveform.test.ts` | tạo | Unit test `waveform.ts` | 3 |
| `src/features/shadowing/compare.ts` | tạo | Logic thuần: thứ tự phát, ghép khoảng từ gốc/người học, xử lý omission/insertion | 3 |
| `src/features/shadowing/compare.test.ts` | tạo | Unit test `compare.ts` | 3 |
| `src/content/shadowing.ts` | sửa | Thêm chuỗi tiếng Việt `repeat.compare` | 4 |
| `src/features/shadowing/components/compare-panel.tsx` | tạo | UI bảng So sánh: 2 dạng sóng trên – dưới, đổi thứ tự, lặp, bấm từ, chọn bản đầu/tốt nhất | 4 |
| `src/features/shadowing/components/compare-panel.test.tsx` | tạo | Component test cho `ComparePanel` (phát tuần tự, đổi thứ tự, lặp, bấm từ, dừng khi ẩn tab) | 4 |
| `src/features/shadowing/components/repeat-session.tsx` | sửa | Lưu `lastWavBytes`, `savedRecordings`, gắn nút **So sánh** và `ComparePanel` ở `phase === "result"` | 5 |
| `src/features/shadowing/components/repeat-session.test.tsx` | sửa | Test mở/đóng So sánh, dừng `autoCountdown`, preview không lưu | 5 |
| `src/features/shadowing/components/shadowing-step.tsx` | sửa | Nhận & truyền `initialSavedRecordings` xuống `RepeatSession` | 5 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Nhận & truyền `initialSavedRecordings` xuống `ShadowingStep` | 5 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Truyền `initialSavedRecordings={result.savedSpeechRecordings}` vào `LessonFlow` | 5 |

## 4. Dữ liệu

```sql
-- db/migrations/20261219213000_speech_recordings_retention.sql
alter table public.profile
  add column recording_retention_days integer not null default 30
  check (recording_retention_days in (0, 7, 30, 90));

comment on column public.profile.recording_retention_days is
  'Số ngày giữ bản ghi giọng nói (0 = không lưu, mặc định 30 ngày).';

alter table public.speech_attempt
  add column audio_expires_at timestamptz;

alter table public.speech_attempt
  add constraint speech_attempt_audio_expires_check
  check (audio_path is not null or audio_expires_at is null);

create index speech_attempt_audio_expires_idx
  on public.speech_attempt (audio_expires_at)
  where audio_path is not null and audio_expires_at is not null;

comment on column public.speech_attempt.audio_expires_at is
  'Thời điểm hết hạn lưu file audio trong kho recordings; null khi không lưu file.';
```

Kiểu TypeScript bổ sung trong `src/lib/scoring/types.ts`:

```ts
export interface SavedRecordingView {
  attemptId: string;
  overall: number;
  audioUrl: string;
  createdAt: string;
  words: WordScore[];
}

export interface SavedRecordingPair {
  first: SavedRecordingView | null;
  best: SavedRecordingView | null;
}
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/speech-assess` | POST | Client (`RepeatSession` / dev) | Giữ nguyên `multipart/form-data` (`audio`, `referenceText`, `locale`, `persist`, `lessonSlug`, `segmentId`, `mode`, `chunkIndex`, `chunkTotal`) | `200 { result, quota, attemptId?, savedRecordings? }` — `savedRecordings` chỉ có khi `persist=1` | Giữ nguyên `400/401/403/404/413/429/500/502/503/504` |

## 6. UI spec

### Bảng So sánh (`ComparePanel`) — gắn trong `RepeatSession` (`phase === "result"`) ở `/lesson/[slug]/learn` và `/admin/lessons/[slug]/preview`

Wireframe (375 px):

```
┌─────────────────────────────────────────┐
│ [So sánh câu gốc & giọng bạn]     [Đóng]│
│ ─────────────────────────────────────── │
│ Nguồn: [Vừa ghi] [Bản đầu 62] [Tốt 84]  │  (chỉ hiện khi có bản đã lưu)
│                                         │
│ ┌─ Câu gốc · 2.4s ────────────────────┐ │
│ │ |||╻┃┃╻|||┃┃╻|| (thanh sóng azure)  │ │
│ └─────────────────────────────────────┘ │
│ ┌─ Giọng của bạn · 2.6s ──────────────┐ │
│ │ ||╻┃╻|||┃┃┃╻||| (thanh sóng tang.)  │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ [▶ Phát / ■ Dừng] [⇄ Gốc → Bạn] [↻ Lặp] │
│ Trạng thái: Đang phát câu gốc…          │
│                                         │
│ Bấm từ để nghe so sánh:                 │
│ [Cả câu] [✓ Could] [⚠ you] [✕ send] ... │
│ (Ghi chú ngắn nếu từ thiếu/thừa)        │
└─────────────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Nằm trong khối kết quả `RepeatSession` (`rounded-2xl border border-azure/25 bg-white p-4 sm:p-5 flex flex-col gap-4`) |
| Khoảng cách | Các hàng trong panel cách nhau `gap-4` (16 px); cụm nút cách nhau `gap-2` (8 px); padding thẻ sóng `p-3` (12 px) |
| Màu | Nền panel `bg-white`, viền `border-azure/25`; khung sóng `bg-mist/50`; thanh sóng Câu gốc: đã phát `fill-azure`, chưa phát `fill-azure/30`; thanh sóng Giọng bạn: đã phát `fill-tangerine`, chưa phát `fill-tangerine/35`; khung đang phát có viền nổi `ring-2 ring-azure/40` (gốc) / `ring-2 ring-tangerine/40` (bạn); nút đang bật (Lặp, nguồn đang chọn, Cả câu) dùng `bg-azure/10 border-azure text-azure` |
| Kiểu chữ | Tiêu đề panel `text-base font-bold text-ink`; nhãn sóng `text-xs font-semibold text-ink`; thời lượng `text-xs tabular-nums text-ink-soft`; trạng thái `text-xs font-semibold text-azure`; chip từ `text-sm font-semibold` với `lang="en"` |
| Bo góc, bóng | Panel `rounded-2xl shadow-sm`; khung sóng `rounded-xl`; mọi nút & chip `rounded-full` |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`) cho nút **So sánh** trong `RepeatSession`; icon `lucide-react` (`ArrowLeftRight`, `Play`, `Repeat`, `Square`, `Volume2`, `X`, `Check`, `AlertTriangle`, `Minus`, `Plus`) |
| Trạng thái | `idle` (sẵn sàng phát), `playing_ref` (sáng khung sóng Câu gốc + chạy thanh tiến trình rAF), `pause_between` (nghỉ 250 ms giữa 2 bản), `playing_user` (sáng khung sóng Giọng bạn + chạy tiến trình), `error` (hiện chữ `text-bad` và cho bấm Phát lại); nút Phát/Dừng có `active:scale-[0.98]`; `disabled` khi thiếu cả 2 nguồn audio |
| Responsive | 375 px: các nút điều khiển `flex-wrap`, 2 hàng sóng xếp dọc `w-full`; 768 px & 1280 px: thanh điều khiển trên 1 hàng, 2 hàng sóng vẫn xếp trên – dưới để đối chiếu trực tiếp biên độ |
| Chuyển động | `motion/react` `AnimatePresence` mở/đóng panel: `type: "spring", bounce: 0, duration: 0.28` (`damping 1.0`); khi `useReducedMotion()` thì chỉ cross-fade `duration: 0.12`, không dịch chuyển `y` |
| A11y | Vùng chạm mọi nút/chip `min-h-11` (≥ 44 px); nút Đóng có `aria-label="Đóng so sánh"`; nút Lặp dùng `aria-pressed={loop}`; chip nguồn và chip từ dùng `aria-pressed`; vùng trạng thái `role="status" aria-live="polite"`; SVG sóng đặt `aria-hidden="true"`; mọi chip từ luôn có icon + `sr-only` nhãn trạng thái, không chỉ dùng màu |
| Chữ trên giao diện | Nút mở: `So sánh` · Tiêu đề: `So sánh câu gốc và giọng của bạn` · Đóng: `Đóng so sánh` · Sóng trên: `Câu gốc` · Sóng dưới: `Giọng của bạn` · Thứ tự: `Gốc → Bạn` / `Bạn → Gốc` · Lặp: `Lặp` · Phát: `Phát so sánh` · Dừng: `Dừng` · Nguồn: `Vừa ghi`, `Bản đầu tiên`, `Bản tốt nhất` · Phạm vi: `Cả câu`, `Bấm vào một từ để nghe riêng từ đó ở cả hai bản:` · Trạng thái: `Sẵn sàng phát so sánh.`, `Đang phát câu gốc…`, `Chuẩn bị phát tiếp…`, `Đang phát giọng của bạn…`, `Không phát được âm thanh. Thử bấm Phát lại.` · Ghi chú thiếu/thừa: `Bạn bỏ sót từ này nên chỉ phát đoạn câu gốc.`, `Từ này không có trong câu gốc nên chỉ phát giọng của bạn.`, `Chưa có mốc thời gian cho từ này ở bản ghi.` |

## 7. Các bước thực hiện

### Bước 1 — Migration DB & pgTAP test

- [x] Xong
- **File:** `db/migrations/20261219213000_speech_recordings_retention.sql` (tạo), `db/tests/17_speech_recordings_retention.test.sql` (tạo)
- **Làm gì:**
  - Tạo migration đúng SQL ở mục 4.
  - Tạo `db/tests/17_speech_recordings_retention.test.sql` kiểm tra bằng pgTAP:
    1. Cột `profile.recording_retention_days` tồn tại, mặc định `30`.
    2. `profile.recording_retention_days` chấp nhận `0, 7, 30, 90` và từ chối giá trị ngoài (ví dụ `15`, `-1`).
    3. Cột `speech_attempt.audio_expires_at` tồn tại; từ chối dòng có `audio_path is null` nhưng `audio_expires_at is not null`.
    4. RLS `speech_attempt`: user A tạo dòng có `audio_path` + `audio_expires_at` đọc được của mình; user B (`set local role noidi_app; set local app.user_id = ...`) không đọc, sửa, xóa được dòng của user A.
- **Kiểm tra xong bước:** `test -f db/migrations/20261219213000_speech_recordings_retention.sql && test -f db/tests/17_speech_recordings_retention.test.sql` → cả hai file tồn tại (điều phối viên chạy `npm run db:reset && npm run db:types && npm run db:check` ở Pha 3c).
- **AC:** AC 3, Trọng tâm review #1.

### Bước 2 — Server lưu & tải bản ghi `first` / `best`

- [x] Xong
- **File:** `src/lib/scoring/types.ts` (sửa), `src/lib/scoring/recordings.ts` (tạo), `src/lib/scoring/recordings.test.ts` (tạo), `src/app/api/speech-assess/route.ts` (sửa), `src/app/api/speech-assess/route.test.ts` (sửa), `src/lib/scoring/client.ts` (sửa), `src/features/player/data.ts` (sửa)
- **Tạo ra:**
  - `src/lib/scoring/recordings.ts`:
    - `export const DEFAULT_RECORDING_RETENTION_DAYS = 30;`
    - `export function speechItemKey(segmentId: string, raw: unknown): string` (dùng chung logic `s1-chunk-0` / `s1-full` với `data.ts`).
    - `export function selectFirstAndBestRecordings<T extends StoredAttemptRow>(rows: readonly T[], nowMs?: number): { first: T | null; best: T | null }` (chỉ xét dòng có `audio_path` không rỗng và `audio_expires_at === null || Date.parse(audio_expires_at) > nowMs`; `first` = `created_at ASC, id ASC`; `best` = `overall DESC, created_at DESC, id DESC`).
    - `export function decideRecordingStorage(existing: { first: StoredAttemptRow | null; best: StoredAttemptRow | null }, newOverall: number, retentionDays: number): { shouldStore: boolean; pruneAttemptId: string | null; pruneAudioPath: string | null }` (khi `retentionDays <= 0` → `shouldStore: false`; chưa có `first` → `shouldStore: true`; `newOverall >= best.overall` → `shouldStore: true`, nếu `best.id !== first.id` thì prune `best`; ngược lại → `shouldStore: false`).
    - `export function toSavedRecordingPair(userId: string, pair: { first: StoredAttemptRow | null; best: StoredAttemptRow | null }): SavedRecordingPair` (tạo signed URL bằng `createRecordingSignedUrl(userId, row.audio_path)`).
    - `export function groupSavedRecordingsByItemKey(userId: string, rows: readonly StoredAttemptRow[], nowMs?: number): Record<string, SavedRecordingPair>`.
- **Làm gì:**
  - Cập nhật `AssessmentResult` trong `src/lib/scoring/types.ts` thêm `savedRecordings?: SavedRecordingPair`.
  - Trong `POST /api/speech-assess` (khi `persistReq && persistedLessonId`):
    - Đọc `recording_retention_days` từ `public.profile` (cùng câu query `timezone` hiện có, fallback `DEFAULT_RECORDING_RETENTION_DAYS` nếu null/không có cột khi test mock).
    - Trong `withUser(user, ...)`, đọc các dòng `speech_attempt` hiện có của `(user.id, persistedLessonId, persistReq.segmentId)` với `mode = 'repeat'` và `audio_path is not null`, lọc theo `itemKey` bằng `speechItemKey`, gọi `selectFirstAndBestRecordings` + `decideRecordingStorage`.
    - Nếu `shouldStore === true`: tạo `audioPath = recordingPath(user.id, `${randomUUID()}.wav`)`, `audioExpiresAt = new Date(Date.now() + retentionDays * 86_400_000).toISOString()`, gọi `putObject("recordings", audioPath, audioBytes)`. Nếu `putObject` lỗi thì ghi nhận `audioPath = null, audioExpiresAt = null` (không làm mất kết quả chấm điểm).
    - Insert `speech_attempt` với `audio_path` và `audio_expires_at`.
    - Nếu `pruneAttemptId` có giá trị và đã lưu được file mới: `update public.speech_attempt set audio_path = null, audio_expires_at = null where id = $1 and user_id = $2`, sau đó gọi `deleteObject("recordings", pruneAudioPath).catch(() => undefined)` (best-effort, không fail response).
    - Tính `savedRecordings = toSavedRecordingPair(user.id, ...)` và trả kèm trong JSON response `{ result: { ...result, attemptId, savedRecordings }, quota: updatedQuota, attemptId, savedRecordings }`.
  - Cập nhật `src/lib/scoring/client.ts` để đảm bảo `data.result` giữ nguyên `savedRecordings` nếu có (hoặc gắn từ `data.savedRecordings`).
  - Trong `src/features/player/data.ts`: mở rộng query `speech_attempt` lấy thêm `id, audio_path, audio_expires_at, words, created_at`, dùng `groupSavedRecordingsByItemKey(userId, speechAttemptRows)` trả thêm `savedSpeechRecordings: Record<string, SavedRecordingPair>`.
  - Viết unit test trong `src/lib/scoring/recordings.test.ts` và cập nhật `src/app/api/speech-assess/route.test.ts`.
- **Skill:** `react-best-practices` (`server-serialization`: chỉ serialize đúng dữ liệu cần cho client, không trả `audio_path` thô mà trả `audioUrl` đã ký).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → toàn bộ test `recordings.test.ts` và `speech-assess/route.test.ts` xanh.
- **AC:** AC 3, Trọng tâm review #1, #2, #4.

### Bước 3 — Module thuần `waveform.ts` và `compare.ts`

- [x] Xong
- **File:** `src/features/shadowing/waveform.ts` (tạo), `src/features/shadowing/waveform.test.ts` (tạo), `src/features/shadowing/compare.ts` (tạo), `src/features/shadowing/compare.test.ts` (tạo)
- **Tạo ra:**
  - `src/features/shadowing/waveform.ts`:
    - `export const DEFAULT_WAVEFORM_BARS = 56;`
    - `export function extractChannelPeaks(samples: Float32Array, barCount?: number, startRatio?: number, endRatio?: number): number[]` (trả mảng `barCount` số trong `[0.08, 1]`, chuẩn hóa theo đỉnh lớn nhất).
    - `export function extractWavPeaks(wavBytes: Uint8Array, barCount?: number): number[]` (tìm chunk `data` trong WAV PCM 16-bit, đọc `Int16` little-endian thành `Float32Array` rồi gọi `extractChannelPeaks`; nếu WAV ngắn/không hợp lệ trả `fallbackWaveformPeaks(barCount)`).
    - `export function fallbackWaveformPeaks(barCount?: number): number[]`.
    - `export async function loadAudioWaveformPeaks(url: string, range?: { startMs: number; endMs: number }, barCount?: number): Promise<{ peaks: number[]; durationMs: number | null }>` (cache `Promise<AudioBuffer>` theo URL tối đa 8 mục trong bộ nhớ client, decode bằng `AudioContext`, lỗi thì trả fallback không throw).
  - `src/features/shadowing/compare.ts`:
    - `export type CompareOrder = "ref-first" | "user-first";`
    - `export type CompareSourceKey = "latest" | "first" | "best";`
    - `export interface AudioRange { startMs: number; endMs: number }`
    - `export interface CompareStep { track: "ref" | "user"; range: AudioRange }`
    - `export interface WordCompareResolution { steps: CompareStep[]; notice: "omission" | "insertion" | "missing_user_timing" | null; refRange: AudioRange | null; userRange: AudioRange | null }`
    - `export function resolveSentenceCompareSteps(order: CompareOrder, refRange: AudioRange | null, userDurationMs: number | null): CompareStep[]`
    - `export function resolveWordCompareSteps(order: CompareOrder, word: WordScore, refWord: ReferenceWordLike | null): WordCompareResolution` (đệm ±40 ms cho từ gốc kẹp `>= 0`; nếu `word.errorType === "omission"` → chỉ phát `ref`, `notice: "omission"`; nếu `word.errorType === "insertion"` → chỉ phát `user`, `notice: "insertion"`; nếu thiếu `startMs`/`endMs` → phát `ref` + `notice: "missing_user_timing"`).
    - `export function formatDurationSec(ms: number | null): string` (ví dụ `2.4s`, null → `--`).
- **Làm gì:** Cài đặt đầy đủ và viết unit test kỹ cho mọi biên (WAV hợp lệ/rỗng/nhỏ, `ref-first`/`user-first`, omission, insertion, thiếu timestamp).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `waveform.test.ts` và `compare.test.ts` xanh.
- **AC:** AC 1, AC 2, Trọng tâm review #5.

### Bước 4 — Copy tiếng Việt & Component `ComparePanel`

- [x] Xong
- **File:** `src/content/shadowing.ts` (sửa), `src/features/shadowing/components/compare-panel.tsx` (tạo), `src/features/shadowing/components/compare-panel.test.tsx` (tạo)
- **Dùng:** `waveform.ts`, `compare.ts`, `matchReferenceWords` + `classifyWordByThreshold` (`src/features/scoring/feedback.ts`).
- **Tạo ra:**
  - `export interface ComparePanelProps`:
    - `referenceAudioUrl: string | null`
    - `referenceRange: { startMs: number; endMs: number }`
    - `referenceWords: readonly ReferenceWordLike[]`
    - `latestAudioUrl: string | null`
    - `latestWavBytes?: Uint8Array | null`
    - `latestResult: AssessmentResult`
    - `savedRecordings?: SavedRecordingPair | null`
    - `threshold: LevelThreshold`
    - `autoPlayOnMount?: boolean`
    - `onClose: () => void`
- **Làm gì:**
  - Thêm mục `compare` vào `shadowingCopy.repeat` đúng từng chuỗi tiếng Việt ở mục 6.
  - Xây dựng `ComparePanel` (`"use client"`):
    - Quản lý 2 `HTMLAudioElement` (`refAudioRef`, `userAudioRef`), phát tuần tự từng `CompareStep` với khoảng nghỉ `250 ms` giữa 2 bước; luôn `pause()` audio kia trước khi phát audio mới để tuyệt đối không phát chồng.
    - Theo dõi tiến trình phát bằng `requestAnimationFrame` để tô sáng cột sóng đã đi qua (`progress` trong `0..1`) và làm nổi vùng từ đang chọn trên sóng (nếu đang chọn từ).
    - Nút **Phát so sánh / Dừng**, nút **Đổi thứ tự** (`Gốc → Bạn` ↔ `Bạn → Gốc`), nút **Lặp** (`aria-pressed`), nút **Đóng**; đổi thứ tự hoặc bấm từ mới khi đang phát sẽ hủy ngay bước cũ và phát lại theo lựa chọn mới.
    - Nếu `savedRecordings` có `first` hoặc `best` (và `attemptId` khác `latestResult.attemptId`), hiển thị thanh chọn nguồn `Vừa ghi` · `Bản đầu tiên (<điểm>)` · `Bản tốt nhất (<điểm>)`; khi đổi nguồn thì dùng `audioUrl` và `words` tương ứng của bản đó.
    - Dừng sạch audio + timer nghỉ + rAF khi `document.visibilityState === "hidden"` hoặc unmount.
    - Nếu `autoPlayOnMount` là `true`, tự động phát 1 lượt `Gốc → Bạn` ngay khi mở.
  - Viết component test `compare-panel.test.tsx` (mock `HTMLAudioElement.prototype.play/pause`): kiểm phát tuần tự `Gốc → Bạn`, đổi thứ tự `Bạn → Gốc`, bật lặp, bấm từ phát đúng timestamp gốc + người học, từ `omission` hiện ghi chú đúng, chuyển nguồn `Bản đầu tiên`/`Bản tốt nhất`, và dừng sạch khi `visibilitychange` hidden / unmount.
- **Skill:** `react-best-practices` (`rerender-memo` cho thanh sóng, `client-event-listeners` dọn sạch listener `visibilitychange` & `rAF`), `apple-design` (spring `bounce: 0, duration: 0.28`, `active:scale-[0.98]`, `useReducedMotion`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `compare-panel.test.tsx` xanh.
- **AC:** AC 1, AC 2, Trọng tâm review #3, #5.

### Bước 5 — Tích hợp vào `RepeatSession`, `ShadowingStep`, `LessonFlow` và trang học

- [x] Xong
- **File:** `src/features/shadowing/components/repeat-session.tsx` (sửa), `src/features/shadowing/components/repeat-session.test.tsx` (sửa), `src/features/shadowing/components/shadowing-step.tsx` (sửa), `src/features/listening/components/lesson-flow.tsx` (sửa), `src/app/(app)/lesson/[slug]/learn/page.tsx` (sửa)
- **Làm gì:**
  - Trong `createRepeatController` (`repeat-session.tsx`):
    - Thêm vào `RepeatSessionState`: `lastWavBytes: Uint8Array | null`, `savedRecordings: Record<string, SavedRecordingPair>`, `compareOpen: boolean`.
    - Khởi tạo `savedRecordings` từ `deps.initialSavedRecordings ?? {}`.
    - Khi `storeLastWav` chạy: lưu `lastWavBytes` vào state.
    - Khi `scoreWav` thành công: nếu `result.savedRecordings` có giá trị, cập nhật `savedRecordings[item.key] = result.savedRecordings`.
    - Thêm `openCompare()` (hủy `autoCountdown`, dừng clip/recorder hiện tại, bật `compareOpen: true`) và `closeCompare()` (`compareOpen: false`).
    - Đóng `compareOpen` khi chuyển câu (`goNext`), thử lại (`handleRetry`), bắt đầu lại (`handleRestartWith`) hoặc `handleReplay`.
  - Trong `RepeatSession` (`phase === "result"`):
    - Thêm nút **So sánh** ngay trong vùng kết quả (khi `lastResult.overall < PASS_SCORE` dùng `tone="blue"`, khi đạt dùng `tone="mist"`), có icon `ArrowLeftRight`, chỉ hiện khi có `audioUrl || lastWavUrl`.
    - Khi `compareOpen === true`, render `<ComparePanel ... autoPlayOnMount onClose={controller.closeCompare} />` ngay dưới `PronunciationFeedback`.
  - Truyền `initialSavedRecordings` từ `learn/page.tsx` (`result.savedSpeechRecordings`) → `LessonFlow` → `ShadowingStep` → `RepeatSession`. Trang admin preview (`/admin/lessons/[slug]/preview`) không truyền `initialSavedRecordings` và chạy `mode="preview"` (không gọi `persist=1`), nên admin vẫn dùng được nút **So sánh** với bản ghi tạm trong phiên mà không lưu DB/storage.
  - Cập nhật `repeat-session.test.tsx`: test mở/đóng So sánh, dừng `autoCountdown` khi mở So sánh, cập nhật `savedRecordings` sau khi chấm, và chế độ `preview` không gửi `persist`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → xanh toàn bộ.
- **AC:** AC 1, AC 2, AC 3, Admin preview.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1: phát tuần tự, đổi thứ tự, lặp, 2 dạng sóng | unit | `waveform.test.ts`, `compare.test.ts`, `compare-panel.test.tsx` | Trích đỉnh WAV/AudioBuffer; phát `Gốc → Bạn` rồi `Bạn → Gốc`; lặp nhiều vòng; hiển thị 2 hàng sóng |
| AC 2: bấm từ phát đúng đoạn ở cả 2 bản | unit | `compare.test.ts`, `compare-panel.test.tsx` | Ghép từ với `matchReferenceWords`; phát đúng `[s-40, e+40]` gốc và `[startMs, endMs]` người học |
| AC 3: giữ bản đầu & bản tốt nhất (30 ngày) | unit + pgTAP | `recordings.test.ts`, `speech-assess/route.test.ts`, `17_speech_recordings_retention.test.sql` | Lần 1 lưu `first`; lần 2 điểm cao hơn lưu `best` mới và giữ `first`; lần 3 điểm cao hơn nữa xóa file `best` cũ; lần 4 điểm thấp không upload; bản quá hạn bị lọc |
| Trọng tâm #1: không đọc được bản ghi người khác | unit + pgTAP | `recordings.test.ts`, `17_speech_recordings_retention.test.sql` | Signed URL chỉ tạo cho `user.id` từ phiên; RLS chặn user B đọc/sửa/xóa `speech_attempt` của user A |
| Trọng tâm #2: retention = 0 hoặc admin preview không lưu | unit | `recordings.test.ts`, `speech-assess/route.test.ts`, `repeat-session.test.tsx` | `recording_retention_days = 0` hoặc `persist=0` → không gọi `putObject`, `audio_path = null` |
| Trọng tâm #3: đổi từ / đóng / ẩn tab không phát chồng | unit | `compare-panel.test.tsx` | Hủy timer 250 ms & dừng cả 2 audio khi đổi thứ tự, đổi từ, đóng hoặc `visibilitychange` hidden |
| Trọng tâm #4: `deleteObject` lỗi không làm fail chấm điểm | unit | `speech-assess/route.test.ts` | Mock `deleteObject` reject → route vẫn trả 200 kèm kết quả và bản `best` mới |
| Trọng tâm #5: từ omission / insertion / thiếu timing | unit | `compare.test.ts`, `compare-panel.test.tsx` | Không crash/NaN, phát bản hợp lệ còn lại và hiện ghi chú rõ |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên, cần Postgres local):
```bash
npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db
```

## 10. Không được làm

- Không commit hoặc push trong Pha 3 implement.
- Không thêm thư viện npm ngoài.
- Không sửa migration cũ đã merge.
- Không để `audio_path` thô lộ ra client thay vì signed URL.
- Không tự tạo file trong `.storage/recordings/` khi `mode === "preview"` hoặc `recording_retention_days === 0`.

## 11. Câu hỏi còn mở

(Không có)
