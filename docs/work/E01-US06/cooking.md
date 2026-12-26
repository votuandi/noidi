---
id: E01-US06
status: implemented
implementer: antigravity
updated: 2026-12-26
pr: https://github.com/votuandi/noidi/pull/47
---

# Cooking · E01-US06 · Nhập bài từ audio thu thật

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Pipeline Python: khử ồn + chuẩn hóa `ffmpeg`, adapter ASR/căn thời gian (`WhisperXAligner` + `FakeAligner`), quản lý file đồng ý (`consent.py`), lệnh `lesson import <audio.wav> [--script script.json] ...`, mở rộng `audio_state`/`audio_gate_or_exit`/`transcript_edit`/`annotations`/`tests_workflow`/`package` hỗ trợ bài `source: "original-recorded"` (có hoặc không có `script.json`) và chặn đóng gói khi thiếu/sai file đồng ý.
- Server Next.js: Route Handler `POST /api/admin/lessons/import` và `POST /api/admin/lessons/[slug]/consent`, cập nhật `content-dir.ts`, `audio-state.ts`, `pipeline/runs.ts`, `pipeline/types.ts`, `data.ts`, `transcript-edit.ts`.
- UI Admin: `/admin/lessons/new` (2 tab **Từ brief (TTS)** và **Từ bản thu thật**), `/admin/lessons/[slug]/audio` (trạng thái chạy nền, báo cáo từ độ tin cậy thấp `< 0.7`, trình sửa Transcript tô vàng + thêm/bớt từ + đổi người nói + ±10 ms + duyệt), `/admin/lessons/[slug]/publish` (kiểm tra file đồng ý, chặn Đưa lên khi thiếu).
- UI Người học: `listLibrary` đọc `source`, `LessonCard` ở `/library` hiện nhãn **"Giọng thật"** kèm icon `Mic` khi `source === "original-recorded"`.

**Không làm:**
- Không đổi DB schema/migration (`public.lesson.source` và `license` đã có `'original-recorded'` và `'consent'`).
- Không thêm gói npm mới; không commit file đồng ý lên git; không làm video (E01-US07); không thêm bộ lọc "Giọng thật" ở `/library`.

## 2. Chuẩn bị

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| pip (optional) | `whisperx` | `>=3.3` | Thêm vào `[project.optional-dependencies] whisperx` trong `pipeline/pyproject.toml` (không thêm vào `dependencies` mặc định để CI nhẹ) |
| env | `NOIDI_ASR_FAKE` | `0` | Chỉ bật `1` ở test/e2e để cho phép `provider=fake`; mặc định tắt (fail-closed) |
| env | `NOIDI_WHISPERX_MODEL` | `small.en` | Model WhisperX mặc định khi căn/nhận diện ở máy local |
| env | `NOIDI_WHISPERX_DEVICE` | `auto` | `auto` / `cuda` / `cpu` |

### Sự thật đã kiểm

- `packages/lesson-schema/lesson.schema.json:118-137`: `Source` đã có `"original-recorded"`, `License` đã có `"consent"`.
- `db/migrations/20261107150000_baseline.sql:155-165`: `public.lesson.source` chấp nhận `'original-recorded'`, `license` chấp nhận `'consent'`.
- Máy local có `/usr/bin/ffmpeg`, `/usr/bin/ffprobe`, `uv`, GPU NVIDIA GTX 1660 Ti.
- Next.js 16.4: Route Handler dùng `await request.formData()` để nhận file lớn (tránh giới hạn 1 MB của Server Action).

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `.gitignore`, `.env.example`, `pipeline/pyproject.toml` | sửa | Ignore `content/lessons/*/consent/`, thêm biến ASR env và optional extra `whisperx` | 1 |
| `pipeline/src/noidi_pipeline/lesson/ffmpeg.py` | sửa | Thêm `denoise_and_normalize(src, dst, sample_rate)` và `probe_duration_ms(path)` | 1 |
| `pipeline/src/noidi_pipeline/lesson/consent.py` | tạo | Lưu/đọc/kiểm sha256 file đồng ý trong `consent/` | 1 |
| `pipeline/src/noidi_pipeline/lesson/asr.py` | tạo | Interface `AsrAligner`, `FakeAligner`, `WhisperXAligner` (lazy import), `resolve_asr_provider` | 1 |
| `pipeline/src/noidi_pipeline/lesson/import_workflow.py` | tạo | Luồng khử ồn → chuẩn hóa → encode m4a → ASR/align → ghi `audio/transcript.json` | 2 |
| `pipeline/src/noidi_pipeline/lesson/runs.py` | sửa | Hỗ trợ `kind="import"` trong lock/runs.jsonl và `succeed_import` | 2 |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | sửa | Thêm lệnh `lesson import`, `lesson consent-check`; cập nhật `audio-approve`, `annotate`, `tests`, `tests-check`, `tests-save`, `package` cho bài nói tự do | 2–3 |
| `pipeline/src/noidi_pipeline/lesson/audio.py` | sửa | `audio_state` & `audio_gate_or_exit` hỗ trợ `source == "original-recorded"` không cần `script.json` | 3 |
| `pipeline/src/noidi_pipeline/lesson/transcript_edit.py` | sửa | Hỗ trợ thêm/bớt từ (nội suy timestamp trong khoảng câu) & đổi người nói cho bài thu thật; cập nhật `lowConfidenceCount` | 3 |
| `pipeline/src/noidi_pipeline/lesson/annotations.py`, `annotate_workflow.py`, `tests_workflow.py`, `package.py` | sửa | Fallback metadata từ `brief.yaml`/`transcript.json` khi không có `script.json`; `package.py` kiểm consent bắt buộc và đặt `source='original-recorded'`, `license='consent'` | 3 |
| `pipeline/tests/test_import.py` | tạo | Test toàn bộ `lesson import`, `consent`, `transcript_edit`, `package` cho bài thu thật | 3 |
| `src/features/admin/pipeline/types.ts`, `runs.ts` | sửa | Thêm `ImportLock`/`ImportRunEntry`, `startImportRun` | 4 |
| `src/features/admin/audio-state.ts`, `content-dir.ts`, `consent.ts` | sửa / tạo | `AudioView` hỗ trợ `source`, `scriptSha256: string \| null`, `lowConfidenceThreshold`, `lowConfidenceCount`, word `c?`; `consent.ts` kiểm tra `consent.json` + sha256; `content-dir.ts` nhận bài không có `script.json` | 4 |
| `src/features/player/transcript-edit.ts`, `src/features/player/controls.ts` | sửa | Thêm `c?: number` vào `PlayerWord`, `speaker?: string` vào `TranscriptEdit`, hàm `redistributeWordTimestamps(text, startMs, endMs)` | 4 |
| `src/features/admin/data.ts`, `src/features/admin/preview.ts` | sửa | `getNewLessonContext` (kèm danh sách bài có kịch bản duyệt + `asrFakeEnabled`), `getAudioTab` (kèm `consent`, active `import` run), `getPublishTab` (kèm `consent`), `localSegments` giữ `c` | 4 |
| `src/app/api/admin/lessons/import/route.ts`, `route.test.ts` | tạo | Route Handler upload WAV + consent + kích hoạt `startImportRun` (kiểm admin, flag, Origin, magic bytes, dung lượng) | 5 |
| `src/app/api/admin/lessons/[slug]/consent/route.ts`, `route.test.ts` | tạo | Route Handler bổ sung/thay file đồng ý cho bài thu thật | 5 |
| `src/content/admin.ts`, `src/content/player.ts`, `src/content/library.ts` | sửa | Chuỗi tiếng Việt cho tạo bài thu thật, sửa transcript độ tin cậy thấp, consent và nhãn "Giọng thật" | 6 |
| `src/app/admin/lessons/new/page.tsx`, `src/features/admin/components/new-lesson-tabs.tsx`, `real-audio-import-form.tsx` | sửa / tạo | 2 tab **Từ brief (TTS)** và **Từ bản thu thật** | 6 |
| `src/app/admin/lessons/[slug]/audio/page.tsx`, `src/features/admin/components/recorded-transcript-editor.tsx`, `consent-upload-card.tsx` | sửa / tạo | Trình sửa Transcript cho bài thu thật (tô vàng `< 0.7`, bộ đếm, thêm/bớt từ, ±10 ms, đổi người nói, duyệt) + thẻ file đồng ý | 6 |
| `src/app/admin/lessons/[slug]/publish/page.tsx` | sửa | Thêm dòng kiểm tra file đồng ý cho bài thu thật; chặn nút Đưa lên nếu thiếu | 6 |
| `src/features/library/data.ts`, `filters.ts`, `components/lesson-card.tsx`, `lesson-card.test.tsx` | sửa / tạo | Đọc cột `source`, hiện huy hiệu **"Giọng thật"** kèm icon `Mic` trên `LessonCard` | 7 |

## 4. Dữ liệu

Không có migration DB. Các cấu trúc file cục bộ:

**`content/lessons/<slug>/consent/consent.json`** (thư mục `consent/` nằm trong `.gitignore`):
```ts
export type ConsentRecord = {
  fileName: string;       // luôn cố định: "consent.<ext>" (pdf|png|jpg|jpeg|webp)
  mimeType: string;       // "application/pdf" | "image/png" | "image/jpeg" | "image/webp"
  sizeBytes: number;
  sha256: string;         // 64 hex lowercase
  speakerName: string;    // 1..80 ký tự
  uploadedAt: string;     // ISO-8601 UTC
};
```

**Mở rộng `audio/transcript.json` cho bài thu thật** (tương thích ngược hoàn toàn với bài TTS):
```ts
// Các trường bổ sung (optional trên bài TTS, có mặt trên bài thu thật):
// source?: "original-tts" | "original-recorded"
// scriptSha256: string | null            // null khi nói tự do không có script.json
// lowConfidenceThreshold?: number        // mặc định 0.7
// lowConfidenceCount?: number            // số từ có c < lowConfidenceThreshold
// words[i].c?: number                    // độ tin cậy 0..1 (làm tròn 2 chữ số thập phân)
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/admin/lessons/import` | `POST` | Admin (local) | `multipart/form-data`: `mode` (`"script"` \| `"free"`), `slug`, `existingSlug?`, `title?`, `topic?`, `situation?`, `cefr?`, `accent?`, `speakerName`, `focus` (1–2 giá trị), `provider` (`"whisperx"` \| `"fake"`), `audio` (File `.wav`, ≤ 60 MB, header `RIFF....WAVE`), `consent` (File `.pdf/.png/.jpg/.jpeg/.webp`, ≤ 10 MB, khớp magic bytes) | `202 { ok: true, slug: string }` | `401` chưa đăng nhập · `403` không phải admin / tắt `NOIDI_ADMIN_PIPELINE` / sai Origin / `provider=fake` khi `NOIDI_ASR_FAKE !== "1"` · `400` thiếu/sai file, magic bytes sai, vượt dung lượng, slug sai · `409` đang có lock |
| `/api/admin/lessons/[slug]/consent` | `POST` | Admin (local) | `multipart/form-data`: `speakerName`, `consent` (File `.pdf/.png/.jpg/.jpeg/.webp`, ≤ 10 MB) | `200 { ok: true, consent: ConsentRecord }` | `401`, `403`, `400`, `404` không thấy bài |
| `saveTranscript` (Server Action) | Action | Admin | `{ slug, source: "local" \| "db", base, segments: { id, speaker?, text, words: { t, s, e }[] }[] }` | `{ ok: true, source: "local" }` | `{ ok: false, error }` |

## 6. UI spec

### Màn hình 1: `/admin/lessons/new` — Chế độ "Từ bản thu thật"

Layout cha: `AdminPage` (`src/app/admin/lessons/new/page.tsx`).

Wireframe (375 px):
```
┌──────────────────────────────────┐
│ [Từ brief (TTS)] [Từ bản thu thật]│
├──────────────────────────────────┤
│ Nguồn kịch bản                   │
│ (•) Nói tự do (tạo bài mới)      │
│ ( ) Dùng kịch bản đã duyệt       │
├──────────────────────────────────┤
│ [Thông tin bài: Slug, Tiêu đề,   │
│  Chủ đề, Tình huống, CEFR,       │
│  Giọng, Trọng tâm (1–2)]         │
├──────────────────────────────────┤
│ File audio (WAV, tối đa 60 MB)*  │
│ [Chọn file WAV...]               │
│ File đồng ý người nói (PDF/ảnh)* │
│ [Chọn file đồng ý...]            │
│ Tên người nói* [_______________] │
│ Bộ căn thời gian [WhisperX ▾]    │
├──────────────────────────────────┤
│ [ Căn thời gian ]   [ Hủy ]      │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | `max-w-2xl flex flex-col gap-6` (đồng nhất `BriefForm`) |
| Khoảng cách | Giữa khối `gap-6` (24 px), trong thẻ `p-5` (20 px) `gap-4` (16 px) |
| Màu | Tab đang chọn `bg-ink text-white`; tab chưa chọn `bg-mist text-ink hover:bg-azure/10`; khối upload `bg-mist rounded-2xl p-5`; lỗi `text-bad border-bad` |
| Kiểu chữ | Nhãn `text-sm font-semibold text-ink`; gợi ý `text-sm text-ink-soft`; input `text-base text-ink` |
| Bo góc, bóng | Tab `rounded-full min-h-11 px-5`; input `rounded-xl min-h-11`; nút chính `Button` tone `blue` (`min-h-13 rounded-full`) |
| Component dùng lại | `AdminPage`, `BriefForm`, `Button`, `StateNotice`, `inputClass` |
| Trạng thái | Mặc định: tab `Từ brief (TTS)` (hoặc `?mode=recorded` mở thẳng `Từ bản thu thật`); Loading: nút `"Đang tải lên và bắt đầu căn thời gian…"` disabled; Lỗi: `StateNotice tone="error"` hiện lý do rõ; Rỗng danh sách kịch bản duyệt: ẩn/disable lựa chọn dùng kịch bản kèm ghi chú `"Chưa có bài nào đã duyệt kịch bản."` |
| Responsive | 375: 1 cột, 2 tab xuống dòng tự nhiên (`flex-wrap`); 768/1280: lưới 2 cột `sm:grid-cols-2` cho CEFR/Giọng |
| Chuyển động | `transition-colors duration-150 active:scale-[0.97] motion-reduce:transform-none` trên tab & nút |
| A11y | Tab dùng `role="tablist"` / `role="tab"` / `aria-selected`; mọi input có `<label htmlFor>` và `aria-describedby` khi lỗi; vùng chạm ≥ 44 px |
| Chữ trên giao diện | Tab: `"Từ brief (TTS)"`, `"Từ bản thu thật"` · Radio: `"Nói tự do (tạo bài mới)"`, `"Dùng kịch bản đã duyệt"` · Nhãn: `"File audio thu thật (WAV, tối đa 60 MB)"`, `"File đồng ý của người nói (PDF hoặc ảnh, tối đa 10 MB)"`, `"Tên người nói"`, `"Bộ căn thời gian"` · Nút: `"Căn thời gian"`, `"Đang tải lên và bắt đầu căn thời gian…"`, `"Hủy"` |

### Màn hình 2: `/admin/lessons/[slug]/audio` — Trình sửa Transcript bài thu thật

Wireframe (375 px / 1280 px):
```
┌──────────────────────────────────────────────┐
│ [Trình phát LessonPlayer]                    │
├──────────────────────────────────────────────┤
│ ⚠ Cần kiểm tra: 4 từ độ tin cậy thấp (< 70%) │
│   [Nhảy tới từ kế tiếp]                      │
├──────────────────────────────────────────────┤
│ Transcript (từ độ tin cậy thấp tô vàng)      │
│ s1 · A: Hi [everyone!] ⚠ [welcome] back...   │
├──────────────────────────────────────────────┤
│ Đang sửa câu 1 · Người nói [A ▾]             │
│ Câu: [Hi everyone, welcome back...        ]  │
│ Từ đang chọn: [everyone!] (52%)              │
│ Đầu 320 ms [-10][+10] · Cuối 840 ms [-10][+10]│
│ [▶ Nghe từ] [▶ Nghe câu]                     │
│ [Lưu bản sửa] [Hủy thay đổi]                 │
├──────────────────────────────────────────────┤
│ File đồng ý: ✓ consent.pdf (Người nói: Lan)  │
│ [Thay file đồng ý]                           │
├──────────────────────────────────────────────┤
│ [AudioApprovePanel — Duyệt audio]            │
└──────────────────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Nằm trong `LessonHeader` + `LessonSection`, khối cách nhau `gap-6` |
| Màu | Từ độ tin cậy thấp (`c < 0.7`): `bg-warn/20 border border-warn text-ink rounded-md` kèm icon `TriangleAlert` (`size-3.5 text-warn inline`) và `aria-label` ghi rõ `%`; từ đang chọn: `ring-2 ring-azure`; thẻ cảnh báo: `bg-warn/10 border border-warn/40 text-ink rounded-2xl p-4` |
| Kiểu chữ | Phụ đề `text-lg sm:text-xl leading-relaxed` (`lang="en"`); thông số thời gian `tabular-nums text-sm` |
| Component dùng lại | `LessonHeader`, `LessonSection`, `LessonPlayer`, `AudioReport`, `AudioApprovePanel`, `RunPoller`, `RunHistory`, `StateNotice`, `Button` |
| Trạng thái | Đang chạy `kind="import"`: hiện thẻ trạng thái `"Đang khử ồn và căn thời gian bằng WhisperX…"` + `RunPoller`; Có từ độ tin cậy thấp: hiện thanh tóm tắt + nút `"Tới từ cần kiểm tra tiếp theo"`; Không còn từ thấp: hiện `"Không có từ độ tin cậy thấp"` (`CircleCheck text-good`); Sửa câu (thêm/bớt từ): tự tính lại mảng `words` nội suy timestamp trong `[startMs, endMs]`, kiểm `editIssues`, nút `"Lưu bản sửa"` gọi `saveTranscript` |
| Responsive | 375: nút ±10 ms và nghe xếp hàng `flex-wrap gap-2`; 768/1280: thẻ sửa chi tiết 2 cột cho đầu/cuối |
| A11y | Không chỉ dùng màu vàng: luôn có icon `TriangleAlert` + chú thích độ tin cậy `%` (vd `52% — cần kiểm tra`) trong `title`/`aria-label`; mọi nút từ `min-h-11 min-w-11` |
| Chữ trên giao diện | `"Đang khử ồn và căn thời gian…"`, `"Từ độ tin cậy thấp"`, `"Còn N từ độ tin cậy thấp (< 70%) cần kiểm tra"`, `"Tới từ cần kiểm tra tiếp theo"`, `"Độ tin cậy: N%"`, `"Người nói"`, `"Lưu bản sửa"`, `"File đồng ý của người nói"`, `"Thiếu file đồng ý của người nói — bắt buộc trước khi đóng gói và xuất bản."`, `"Tải lên file đồng ý"` |

### Màn hình 3: `/admin/lessons/[slug]/publish` — Kiểm tra file đồng ý

- Với bài `source === "original-recorded"`, thêm 1 dòng `Check` vào danh sách kiểm tra trước `packageValid`:
  - `ok={consentOk}` · `label="Có file đồng ý của người nói"` · khi `!consentOk`, hiện `action={<ButtonLink tone="mist" href={`/admin/lessons/${slug}/audio#consent`}>Bổ sung file đồng ý</ButtonLink>}` và vô hiệu hóa `PublishPanel` (`disabled={!captions || !packOk || !consentOk}`).

### Màn hình 4: `/library` — Nhãn "Giọng thật" trên `LessonCard`

- Trong `src/features/library/components/lesson-card.tsx`: khi `lesson.source === "original-recorded"`, hiển thị huy hiệu cạnh chủ đề ở hàng đầu thẻ:
  - `<span className="inline-flex items-center gap-1 rounded-full border border-azure/30 bg-azure/10 px-2.5 py-1 text-xs font-semibold text-azure"><Mic className="size-3.5 shrink-0" aria-hidden />{libraryCopy.realVoice}</span>`
  - Chữ chính xác: `"Giọng thật"`. Không hiện gì thêm với bài TTS (`original-tts`).

## 7. Các bước thực hiện

### Bước 1 — Cấu hình môi trường, ffmpeg khử ồn, consent và ASR adapter (Python)

- [x] Xong
- **File:** `.gitignore`, `.env.example`, `pipeline/pyproject.toml`, `pipeline/src/noidi_pipeline/lesson/ffmpeg.py`, `pipeline/src/noidi_pipeline/lesson/consent.py` (tạo), `pipeline/src/noidi_pipeline/lesson/asr.py` (tạo)
- **Tạo ra:**
  - `ffmpeg.denoise_and_normalize(src: Path, dst: Path, sample_rate: int = 24000) -> None`: chạy `highpass=f=80,afftdn` ra file tạm WAV rồi gọi `normalize(..., dst, sample_rate)`.
  - `ffmpeg.probe_duration_ms(path: Path) -> int`: chạy `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1` trả `round(float(out) * 1000)`.
  - `consent.ALLOWED_CONSENT_EXTS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}`, `consent.save_consent(folder: Path, src: Path, speaker_name: str, now) -> dict`, `consent.check_consent(folder: Path) -> tuple[bool, dict | None, str | None]` (đọc `consent/consent.json`, kiểm file `consent/<fileName>` tồn tại, tính lại `sha256` phải khớp).
  - `asr.AlignedWord(t: str, s: int, e: int, c: float)`, `asr.AlignedSegment(id: str, speaker: str, text: str, start_ms: int, end_ms: int, words: list[AlignedWord])`, `asr.AsrAligner` protocol (`align(wav_path: Path, *, script: dict | None, duration_ms: int) -> list[AlignedSegment]`), `asr.resolve_asr_provider(provider: str | None) -> str` (fail-closed: chỉ nhận `"fake"` khi `os.environ.get("NOIDI_ASR_FAKE") == "1"`), `asr.make_aligner(provider: str) -> AsrAligner`, `asr.FakeAligner` (khi có `script` thì phân bổ đều các câu/từ của script trên `duration_ms` và gán `c=0.55` cho 2 từ mẫu; không có `script` thì sinh 3 câu tiếng Anh mẫu kèm 2 từ `c=0.52`), `asr.WhisperXAligner` (lazy `import whisperx`, báo lỗi tiếng Việt hướng dẫn `uv --directory pipeline sync --extra whisperx` nếu thiếu).
- **Làm gì:** Thêm `content/lessons/*/consent/` vào `.gitignore`; thêm `NOIDI_ASR_FAKE=0`, `NOIDI_WHISPERX_MODEL=small.en`, `NOIDI_WHISPERX_DEVICE=auto` vào `.env.example`; thêm `[project.optional-dependencies]\nwhisperx = ["whisperx>=3.3"]` vào `pipeline/pyproject.toml`.
- **Kiểm tra xong bước:** `uv --directory pipeline run pytest` → pass toàn bộ test hiện có.
- **AC:** AC1, AC2, AC3

### Bước 2 — Workflow `lesson import`, `runs.py` và lệnh CLI `lesson import` (Python)

- [x] Xong
- **File:** `pipeline/src/noidi_pipeline/lesson/import_workflow.py` (tạo), `pipeline/src/noidi_pipeline/lesson/runs.py`, `pipeline/src/noidi_pipeline/lesson/cli.py`
- **Dùng:** `ffmpeg.denoise_and_normalize`, `ffmpeg.encode_m4a`, `ffmpeg.measure`, `ffmpeg.probe_duration_ms`, `consent.save_consent`, `asr.make_aligner`, `asr.resolve_asr_provider`
- **Tạo ra:**
  - `import_workflow.LOW_CONFIDENCE_THRESHOLD = 0.7`
  - `import_workflow.import_recorded_audio(folder: Path, audio_path: Path, aligner: AsrAligner, *, provider: str, cefr: str, script: dict | None, run_id: str, now) -> dict`: kiểm `audio_path` tồn tại, khử ồn + chuẩn hóa → `audio.wav` → `audio.m4a`, đo `lufs`/`truePeak`/`duration_ms`, chạy `aligner.align(...)`, tính `wpm`, `warnings`, `lowConfidenceThreshold=0.7`, `lowConfidenceCount`, ghi `audio/transcript.json` với `source="original-recorded"`, `scriptSha256=content_hash(script) if script else None`, thay thư mục `audio/` nguyên tử giống `generate_audio`.
  - `runs.py`: thêm `kind="import"` vào `pipeline_run`, `entry_from_lock`, `RunRecorder.succeed_import(transcript)`.
  - `cli.py`: lệnh `@app.command(name="import") def import_audio(audio: Path, script: Path | None = None, slug: str | None = None, consent: Path | None = None, speaker: str | None = None, provider: str | None = None, cefr: str = "B1", force: bool = False, run_id: str | None = None, root: RootOption = None)`:
    - Nếu không truyền `--slug`: suy từ tên file (chuẩn hóa slug) và tự tạo `brief.yaml` tối thiểu nếu thư mục bài chưa có.
    - Nếu truyền `--script`: đọc & validate `script.json` (nếu nằm ngoài thư mục bài thì chép vào `folder/script.json`).
    - Nếu truyền `--consent`: gọi `save_consent`.
    - Chạy trong `pipeline_run(folder, kind="import", ...)`, in tóm tắt gồm số câu, số từ, và danh sách/số từ độ tin cậy thấp (`c < 0.7`).
- **Kiểm tra xong bước:** `uv --directory pipeline run pytest` → pass.
- **AC:** AC1, AC2, AC5

### Bước 3 — Tương thích downstream (`audio`, `transcript_edit`, `annotate`, `tests`, `package`) + pytest (Python)

- [x] Xong
- **File:** `pipeline/src/noidi_pipeline/lesson/audio.py`, `pipeline/src/noidi_pipeline/lesson/transcript_edit.py`, `pipeline/src/noidi_pipeline/lesson/annotations.py`, `pipeline/src/noidi_pipeline/lesson/annotate_workflow.py`, `pipeline/src/noidi_pipeline/lesson/tests_workflow.py`, `pipeline/src/noidi_pipeline/lesson/package.py`, `pipeline/src/noidi_pipeline/lesson/cli.py`, `pipeline/tests/test_import.py` (tạo)
- **Làm gì:**
  - `audio.py`: thêm `is_recorded(transcript: dict) -> bool` (`transcript.get("source") == "original-recorded"`). Trong `audio_state(folder, script)`: nếu `is_recorded(transcript)` và `transcript.get("scriptSha256") is None`, không yêu cầu `script` và không báo `stale`; nếu có `scriptSha256` thì vẫn kiểm khớp với `script`. Trong `audio_gate_or_exit(folder)`: đọc `transcript` trước; nếu `is_recorded(transcript)` và `scriptSha256 is None` thì bỏ qua `gate_or_exit(folder)` của script và chỉ kiểm `audio_state(folder, None) == "approved"`.
  - `transcript_edit.py`: cho phép bài thu thật (`is_recorded(transcript)`) đổi số lượng từ trong câu (giữ nguyên ràng buộc `1 <= len(words) <= 100`, `align_words(text, words)`, `s < e`, không chồng chéo, nằm trong `[startMs, endMs]`), cho phép đổi `speaker` (khớp `^[A-Z]$`), giữ `c` cho từ không đổi text và bỏ `c` (đã kiểm tra tay) cho từ đã sửa, đồng thời tính lại `wordCount` và `lowConfidenceCount`. Bài TTS vẫn giữ nguyên ràng buộc cũ không thêm/bớt từ.
  - `annotations.py` / `annotate_workflow.py` / `tests_workflow.py` / `cli.py`: thêm helper `load_lesson_context(folder, transcript)` trả `cefr`, `speakers`, `vocab` (rỗng `[]` nếu nói tự do không có `script.json`, cho phép `annotate` không bắt buộc có `script.json` — khi `vocab` rỗng, giữ nguyên `vocab: []` hoặc lấy từ `annotations.json` cũ; khi `keyPoints` rỗng ở `tests_workflow`, truyền `[]` để LLM tự rút từ transcript). Cập nhật `cli.py` ở `audio-approve`, `annotate`, `annotate-approve`, `tests`, `tests-check`, `tests-save`, `_package_lesson` dùng helper này thay vì bắt buộc `_read_script(folder)`.
  - `package.py`: khi `is_recorded(transcript)`: kiểm `check_consent(folder)` — nếu không hợp lệ thì `raise PackageError(error_message)`; đặt `source = "original-recorded"`, `license = "consent"`; lấy `speakers` từ `script` nếu có, ngược lại từ `brief.speakers` (gán `id="A","B",...`).
  - `pipeline/tests/test_import.py`: test đủ: (1) `lesson import` có `--script` & không có `--script` (CLI `CliRunner` với `NOIDI_ASR_FAKE=1`), (2) `resolve_asr_provider("fake")` fail-closed khi thiếu `NOIDI_ASR_FAKE=1`, (3) `lowConfidenceCount` & báo cáo CLI, (4) `transcript_edit` thêm/bớt từ + đổi speaker + hạ về `draft`, (5) `build_lesson` lỗi khi thiếu consent hoặc sửa byte làm sai sha256, (6) chuỗi đầy đủ `import → approve → annotate → tests → package → validate_lesson` ra `source == "original-recorded"` và `license == "consent"`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline` → toàn bộ pytest xanh.
- **AC:** AC1, AC2, AC3, AC4, AC5

### Bước 4 — Lớp dữ liệu & tiện ích TypeScript cho Admin và Player

- [x] Xong
- **File:** `src/features/admin/pipeline/types.ts`, `src/features/admin/pipeline/runs.ts`, `src/features/admin/consent.ts` (tạo), `src/features/admin/audio-state.ts`, `src/features/admin/content-dir.ts`, `src/features/player/controls.ts`, `src/features/player/transcript-edit.ts`, `src/features/admin/preview.ts`, `src/features/admin/data.ts`
- **Tạo ra:**
  - `types.ts`: `ImportLock`, `ImportRunEntry` (`kind: "import"`), nối vào `RunLock` / `RunEntry`.
  - `runs.ts`: `startImportRun(root, slug, p: { provider: string; hasScript: boolean; force: boolean }, extraArgs: string[])` gọi `lesson import ... --root <root> --slug <slug> --provider <provider>`. Cập nhật `isEntry` và `readRunState` hỗ trợ `kind: "import"`.
  - `consent.ts`: `validateConsentFile(fileName, bytes)` (kiểm magic bytes PDF `%PDF-`, PNG `\x89PNG`, JPEG `\xff\xd8\xff`, WEBP `RIFF....WEBP`, ≤ 10 MB), `validateWavFile(bytes)` (kiểm `RIFF....WAVE`, ≤ 60 MB), `writeConsent(folder, { ext, mimeType, bytes, speakerName })`, `readConsentStatus(folder)` (kiểm `consent.json` + tồn tại file + khớp `sha256`).
  - `audio-state.ts`: `AudioView` thêm `source?: "original-tts" | "original-recorded"`, `scriptSha256: string | null`, `lowConfidenceThreshold?: number`, `lowConfidenceCount?: number`, word thêm `c?: number`; `audioState` chấp nhận `source === "original-recorded"` với `scriptSha256 === null` khi `script` là `null`.
  - `content-dir.ts`: `ProductionLessonSummary` thêm `source: "original-tts" | "original-recorded"`; `detail()` không trả `null` nếu có `brief.yaml` mà thiếu `script.json` (đã đúng, chỉ cần đảm bảo `audio` tính đúng với bài thu thật).
  - `transcript-edit.ts`: `TranscriptEdit` thêm `speaker?: string`, `parseSaveTranscriptInput` chấp nhận `speaker` tùy chọn (`^[A-Z]$`), thêm hàm thuần `redistributeWords(text: string, oldWords: { t: string; s: number; e: number; c?: number }[], startMs: number, endMs: number)` tách từ theo token mới và nội suy `s, e` đều trong `[startMs, endMs]` (đảm bảo `s < e` và không chồng chéo).
  - `data.ts`: thêm `getNewLessonContext()` (trả `enabled`, `options`, `approvedScripts: { slug: string; title: string; cefr: string }[]`, `asrFakeEnabled: process.env.NOIDI_ASR_FAKE === "1"`); `getAudioTab(slug)` đọc thêm `consent: ConsentStatus` và active run cho cả `audio` lẫn `import`; `getPublishTab(slug)` trả thêm `isRecorded: boolean`, `consentOk: boolean`, `consentError: string | null`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi TypeScript.
- **AC:** AC1, AC2, AC3, AC4

### Bước 5 — Route Handlers upload audio thu thật & file đồng ý + unit test bảo mật

- [x] Xong
- **File:** `src/app/api/admin/lessons/import/route.ts` (tạo), `src/app/api/admin/lessons/import/route.test.ts` (tạo), `src/app/api/admin/lessons/[slug]/consent/route.ts` (tạo), `src/app/api/admin/lessons/[slug]/consent/route.test.ts` (tạo)
- **Làm gì:**
  - Cả 2 route kiểm theo thứ tự: (1) Origin khớp `resolveAppOrigin` (hoặc same-origin), (2) `getSessionUser()` + `isAdmin` → 401/403, (3) `pipelineEnabled()` → 403 khi tắt `NOIDI_ADMIN_PIPELINE=1`.
  - `POST /api/admin/lessons/import`: parse `request.formData()`; kiểm `provider` (`whisperx` hoặc `fake` chỉ khi `NOIDI_ASR_FAKE === "1"`, thiếu env thì 403); kiểm `audio` (`validateWavFile`, ≤ 60 MB) và `consent` (`validateConsentFile`, ≤ 10 MB) + `speakerName` (1..80 ký tự); nếu `mode === "script"` kiểm `existingSlug` hợp lệ và có `script.json` đã duyệt; nếu `mode === "free"` kiểm `slug` (`isCreatableSlug`) và tạo `brief.yaml` qua `runPipeline(["brief", slug, ...])`; lưu `audio/source.wav` và `consent/consent.<ext>` + `consent.json` (tên file cố định, chống path traversal); gọi `startImportRun(...)`; trả `202 { ok: true, slug }`.
  - `POST /api/admin/lessons/[slug]/consent`: kiểm `isValidSlug(slug)`, thư mục bài tồn tại, validate `consent` + `speakerName`, gọi `writeConsent`, trả `200 { ok: true, consent }`.
  - Unit test: kiểm 401 (chưa đăng nhập), 403 (user thường, tắt `NOIDI_ADMIN_PIPELINE`, chọn `fake` khi thiếu `NOIDI_ASR_FAKE`), 400 (thiếu consent, magic bytes giả mạo EXE/text đổi đuôi `.wav`/`.pdf`, path traversal `../evil.pdf`, vượt 10 MB/60 MB), 202/200 happy path.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass toàn bộ Vitest.
- **AC:** AC1, AC3 + Trọng tâm review (phân quyền, fail-closed, upload an toàn)

### Bước 6 — Giao diện Admin (tạo bài thu thật, sửa Transcript tô vàng, kiểm consent ở Đưa lên)

- [x] Xong
- **File:** `src/content/admin.ts`, `src/content/player.ts`, `src/app/admin/lessons/new/page.tsx`, `src/features/admin/components/new-lesson-tabs.tsx` (tạo), `src/features/admin/components/real-audio-import-form.tsx` (tạo), `src/app/admin/lessons/[slug]/audio/page.tsx`, `src/features/admin/components/recorded-transcript-editor.tsx` (tạo), `src/features/admin/components/consent-upload-card.tsx` (tạo), `src/app/admin/lessons/[slug]/publish/page.tsx`
- **Skill:** `react-best-practices`: `server-parallel-fetching`, `rerender-functional-setstate`, `rendering-conditional-render`; `composition-patterns`: tránh boolean prop proliferation, tách riêng `RecordedTranscriptEditor` thay vì nhồi cờ vào `TranscriptEditor`.
- **Làm gì:** Dựng đúng 3 màn hình Admin theo mục 6 UI spec:
  - `NewLessonTabs`: chuyển 2 tab **Từ brief (TTS)** và **Từ bản thu thật** (client component nhỏ bọc `BriefForm` và `RealAudioImportForm`).
  - `RealAudioImportForm`: submit `FormData` tới `POST /api/admin/lessons/import`, thành công gọi `router.push(\`/admin/lessons/${data.slug}/audio\`)`.
  - `RecordedTranscriptEditor`: bọc `LessonPlayer` (captionScope `"preview"`), hiển thị danh sách câu & nút từ (tô vàng `bg-warn/20 border-warn` + icon `TriangleAlert` cho `c < 0.7`), thanh tổng hợp số từ độ tin cậy thấp + nút nhảy tới từ kế tiếp, form sửa câu (khi sửa text câu tự gọi `redistributeWords` để hỗ trợ thêm/bớt từ), chọn người nói, chỉnh ±10 ms, nghe từ/câu, lưu qua `saveTranscript`.
  - `ConsentUploadCard`: hiện trạng thái file đồng ý hiện có (tên, người nói, ngày tải) và form tải lên/thay mới gọi `POST /api/admin/lessons/${slug}/consent` rồi `router.refresh()`.
  - `publish/page.tsx`: thêm dòng `Check` cho file đồng ý khi `data.isRecorded`, chặn `PublishPanel` nếu `!data.consentOk`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint` và `node scripts/agents/verify.mjs types` → 0 lỗi.
- **AC:** AC1, AC2, AC3

### Bước 7 — Nhãn "Giọng thật" trên Thư viện người học

- [x] Xong
- **File:** `src/content/library.ts`, `src/features/library/filters.ts`, `src/features/library/data.ts`, `src/features/library/components/lesson-card.tsx`, `src/features/library/components/lesson-card.test.tsx` (tạo)
- **Làm gì:**
  - `src/content/library.ts`: thêm `realVoice: "Giọng thật"`.
  - `src/features/library/filters.ts`: `LibraryLessonBase` thêm `source?: string | null` (optional để không phá vỡ fixture/test cũ).
  - `src/features/library/data.ts`: thêm `source` vào `columns` và `lessonBase`.
  - `src/features/library/components/lesson-card.tsx`: import `Mic` từ `lucide-react`; khi `lesson.source === "original-recorded"` hiển thị huy hiệu **"Giọng thật"** đúng spec mục 6.
  - `lesson-card.test.tsx`: test `source: "original-recorded"` hiện nhãn `"Giọng thật"`, `source: "original-tts"` không hiện.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass.
- **AC:** AC4

### Bước 8 — Xác minh toàn bộ

- [x] Xong
- **Làm gì:** Chạy toàn bộ bộ kiểm tra tự động (lint, typecheck, test, schema, pipeline, build) và ghi kết quả vào `docs/work/E01-US06/implement-report.md`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs` → tất cả xanh; `package.json` không thêm dependency mới (ngân sách bundle client giữ nguyên).
- **AC:** Tất cả AC + Trọng tâm review

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1: Có script căn theo script; không có dùng transcript tự động | pytest | `pipeline/tests/test_import.py` | `test_import_with_script`, `test_import_free_speech` |
| AC2: Báo cáo từ độ tin cậy thấp | pytest + unit | `pipeline/tests/test_import.py`, `src/features/player/transcript-edit.test.ts` | Kiểm `lowConfidenceCount`, CLI in từ thấp, `redistributeWords` giữ hợp lệ |
| AC3: Bắt buộc đính kèm file đồng ý trước khi xuất bản | pytest + unit | `pipeline/tests/test_import.py`, `src/app/api/admin/lessons/import/route.test.ts` | `build_lesson` báo lỗi khi thiếu/sai sha256 consent; API trả 400 khi thiếu consent |
| AC4: Gói bài giống TTS, `source: "original-recorded"`, nhãn "Giọng thật" | pytest + unit | `pipeline/tests/test_import.py`, `src/features/library/components/lesson-card.test.tsx` | Chuỗi `import → package → validate_lesson` đạt schema; `LessonCard` hiện `"Giọng thật"` |
| AC5: CLI `lesson import audio.wav [--script script.json]` | pytest | `pipeline/tests/test_import.py` | `CliRunner` chạy `lesson import` với và không có `--script` |
| Review: Client không phải admin gọi API upload/consent | unit | `src/app/api/admin/lessons/import/route.test.ts`, `.../consent/route.test.ts` | Session `null` → 401; user thường → 403 |
| Review: Thiếu `NOIDI_ADMIN_PIPELINE` / `NOIDI_ASR_FAKE` (fail-closed) | unit + pytest | `route.test.ts`, `pipeline/tests/test_import.py` | Cổng đóng 403; `resolve_asr_provider("fake")` báo lỗi |
| Review: Path traversal, magic bytes giả, file quá dung lượng | unit | `src/app/api/admin/lessons/import/route.test.ts` | Từ chối 400, không tạo file trên đĩa |
| Review: Sửa transcript (thêm/bớt từ) không tạo timestamp lỗi và hạ về draft | pytest + unit | `pipeline/tests/test_import.py`, `src/features/player/transcript-edit.test.ts` | Nội suy hợp lệ, từ chối `s >= e` / chồng chéo, bỏ `approved` |
| UI 375/768/1280 px & luồng tự kiểm tra | Playwright (Pha 3b) | `docs/work/E01-US06/screens/` | Chụp `/admin/lessons/new?mode=recorded`, tab Audio (tô vàng + sửa), tab Đưa lên, thẻ Thư viện |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

## 10. Không được làm

- Không thay đổi DB schema / không tạo migration SQL.
- Không thêm gói npm mới vào `package.json`.
- Không cài `whisperx` vào `dependencies` mặc định của `pipeline/pyproject.toml` (chỉ đặt ở `optional-dependencies`).
- Không commit bất kỳ file nào trong `content/lessons/*/consent/` hay `.env*`.
- Không làm hỏng các bài TTS hiện có (`original-tts`).

## 11. Câu hỏi còn mở

(Không có)
