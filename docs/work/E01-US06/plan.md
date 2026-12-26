---
id: E01-US06
status: approved
updated: 2026-12-26
---

# Plan · E01-US06 · Nhập bài từ audio thu thật

## 1. Hiểu story

Người sản xuất nội dung (admin) muốn nhập một bản thu âm tiếng Anh thật (của đồng nghiệp hoặc người lồng tiếng, WAV 48 kHz) ngay trong trang quản trị `/admin/lessons/new` hoặc qua CLI `lesson import` để biến thành bài học hoàn chỉnh mà không cần TTS. Hệ thống sẽ lưu file đồng ý của người nói, khử ồn và chuẩn hóa âm lượng bằng `ffmpeg`, dùng WhisperX để chuyển thành chữ (nếu nói tự do) hoặc căn thời gian theo kịch bản đã duyệt (nếu có), sau đó tô vàng các từ có độ tin cậy thấp để admin kiểm tra và sửa transcript trước khi duyệt. Sau khi duyệt audio/transcript, bài đi tiếp các tab Chú thích, Bài test, Đưa lên giống hệt bài TTS; gói bài đầu ra khớp JSON Schema với `source: "original-recorded"` và `license: "consent"`, và khi xuất bản sẽ hiện nhãn "Giọng thật" trên thẻ bài trong Thư viện người học.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json` | Đã có `source` enum gồm `"original-recorded"` và `license` enum gồm `"consent"` | Không cần đổi schema; gói bài thu thật dùng lại đúng định dạng và validate bằng `validate_lesson` |
| `pipeline/pyproject.toml` | Dự án uv Python 3.12 nhẹ (Typer, jsonschema, ffmpeg, TTS, LLM) | Thêm optional extra `[project.optional-dependencies] whisperx = [...]` để máy local cài `uv sync --extra whisperx` mà không làm nặng CI |
| `pipeline/src/noidi_pipeline/lesson/ffmpeg.py` | `normalize` (-16 LUFS), `encode_m4a` (64k AAC mono), `measure`, `require_ffmpeg` | Bổ sung bước tiền xử lý khử ồn + lọc tần số thấp (`highpass=f=80,afftdn`) trước `loudnorm` cho audio thu thật |
| `pipeline/src/noidi_pipeline/lesson/audio.py`, `audio_workflow.py`, `transcript_edit.py` | `audio_state` & `audio_gate_or_exit` bắt buộc có `script.json` khớp `scriptSha256`; `apply_transcript_edits` giữ nguyên số từ | Mở rộng hỗ trợ bài `source: "original-recorded"` (cho phép `scriptSha256: null` khi nói tự do, thêm độ tin cậy `c` trên từng từ, cho sửa cả câu kèm thêm/bớt từ với nội suy timestamp) |
| `pipeline/src/noidi_pipeline/lesson/annotations.py`, `annotate_workflow.py`, `tests_workflow.py`, `package.py` | Đọc `script.json` cho `cefr`, `speakers`, `vocab`, `keyPoints`; `package.py` cứng `source='original-tts', license='owned'` | Đọc fallback từ `brief.yaml` / `transcript.json` khi nói tự do (không có `script.json`); `package.py` kiểm bắt buộc file đồng ý và ghi `source='original-recorded', license='consent'` |
| `pipeline/src/noidi_pipeline/lesson/cli.py`, `runs.py` | Lệnh `lesson audio`, `transcript-save`, `package`, khóa heartbeat `lock.json` & `runs.jsonl` | Thêm lệnh `lesson import <audio.wav> [--script script.json] [--slug ...] [--consent ...]`, `lesson consent-check` / mở rộng `kind: "import"` trong `runs.py` |
| `src/app/admin/lessons/new/page.tsx`, `src/features/admin/components/brief-form.tsx` | Trang tạo bài mới chỉ có form tạo brief cho TTS | Thêm 2 chế độ: **Từ brief (TTS)** và **Từ bản thu thật** (chọn bài đã có kịch bản duyệt hoặc nhập thông tin bài mới + tải audio WAV + file đồng ý + bấm Căn thời gian) |
| `src/app/admin/lessons/[slug]/audio/page.tsx`, `src/features/admin/components/transcript-editor.tsx` | Tab Audio hiện player + bảng transcript chỉ đọc; `TranscriptEditor` chỉ ở Preview và không thêm/bớt từ | Hiển thị bảng sửa Transcript ngay trên tab Audio cho bài thu thật: tô vàng từ độ tin cậy thấp (`< 0.7`) kèm icon + bộ đếm, cho sửa từng từ hoặc sửa cả câu (thêm/bớt từ nội suy timestamp), chỉnh ±10 ms, nghe từ/câu, lưu và duyệt |
| `src/app/admin/lessons/[slug]/publish/page.tsx`, `src/features/admin/data.ts`, `audio-state.ts`, `content-dir.ts` | Kiểm tra captions, tests, package; `audioState` luôn yêu cầu `script.json` | Thêm trạng thái file đồng ý (`consent`) vào `getPublishTab` & chặn đóng gói/Đưa lên khi thiếu; `content-dir.ts` & `audio-state.ts` hỗ trợ bài thu thật không có `script.json` |
| `src/features/library/data.ts`, `filters.ts`, `components/lesson-card.tsx`, `src/content/library.ts` | `listLibrary` chưa `select source`; `LessonCard` chỉ hiện trạng thái học, chủ đề, CEFR, giọng, thời lượng, WPM | Chọn thêm cột `source` từ `public.lesson` và hiển thị nhãn **"Giọng thật"** kèm icon trên `LessonCard` khi `source === "original-recorded"` |
| `.gitignore`, `.env.example` | Đã ignore `content/lessons/*/.pipeline/`, `content/lessons/*/audio/*.wav` | Thêm `content/lessons/*/consent/` (trừ không có file nhạy cảm nào được commit) vào `.gitignore`; thêm `NOIDI_ASR_FAKE`, `NOIDI_WHISPERX_MODEL`, `NOIDI_WHISPERX_DEVICE` vào `.env.example` |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Cách tích hợp WhisperX mà không làm nặng CI | Cài dạng optional dependency trong `pipeline/` (`uv sync --extra whisperx`) + adapter giả `fake` (`NOIDI_ASR_FAKE=1`) cho test/CI; khử ồn bằng `ffmpeg` (`highpass` + `afftdn` + `loudnorm -16 LUFS`). | Bạn |
| 2 | Nơi lưu và kiểm tra file đồng ý của người nói | Lưu cục bộ tại `content/lessons/<slug>/consent/` (gitignore để không lộ PII) kèm metadata `consent.json` (tên file, sha256, ngày tải, người nói); chặn đóng gói & tab Đưa lên nếu thiếu file đồng ý thật trên đĩa. | Bạn |
| 3 | Luồng chọn kịch bản đã duyệt tại `/admin/lessons/new` | Có 2 chế độ: **Từ brief (TTS)** (như cũ) và **Từ bản thu thật** (chọn 1 bài đã có kịch bản duyệt để dùng luôn brief + script, HOẶC nhập thông tin bài mới cho bài nói tự do + tải WAV + file đồng ý → bấm Căn thời gian). | Bạn |
| 4 | Mức độ sửa Transcript trên web cho bài thu thật | Cho sửa chữ từng từ, sửa cả câu (kể cả thêm/bớt từ với phân bổ timestamp nội suy trong khoảng câu), chỉnh timestamp ±10 ms, tô vàng từ độ tin cậy thấp (`< 0.7`) kèm icon/bộ đếm, nghe từ/câu và duyệt ngay trên tab Audio/Transcript. | Bạn |
| 5 | Cơ chế upload file WAV lớn (48 kHz có thể 15–50 MB) trên Next.js 16.4 | Dùng Route Handler `POST /api/admin/lessons/import` (multipart/form-data) thay vì Server Action (giới hạn 1 MB), kiểm `requireAdmin()`, `isAdminPipelineEnabled()`, Origin, magic bytes/kích thước file. | Suy ra từ Next.js 16.4 + `architecture.md` |

## 4. Phạm vi

**Trong phạm vi:**

- CLI Python `lesson import <audio.wav> [--script script.json] [--slug <slug>] [--consent <file>] [--provider whisperx|fake] [--force] [--run-id <id>]` (và hỗ trợ cả khi đã có thư mục bài hoặc tạo mới kèm brief tối thiểu).
- Pipeline khử ồn (`ffmpeg`: `highpass=f=80,afftdn`) + chuẩn hóa `-16 LUFS` + mã hóa `audio.m4a` (AAC 64 kbps mono).
- Adapter ASR/căn thời gian: `WhisperXAligner` (optional extra `whisperx`, có 2 chế độ: căn theo kịch bản `--script` và nhận diện + căn tự do không cần kịch bản) và `FakeAligner` (chỉ bật khi `NOIDI_ASR_FAKE=1`, tạo từ mẫu có sẵn vài từ độ tin cậy thấp để test tự động và kiểm thử UI).
- Quản lý file đồng ý người nói (`content/lessons/<slug>/consent/` gitignore + `consent.json` lưu metadata/sha256 + kiểm tra tồn tại file thật ở `package.py`, tab Đưa lên và CLI `lesson package` / `lesson publish`).
- Mở rộng `audio_state`, `audio_gate_or_exit`, `annotate_workflow`, `tests_workflow`, `package.py`, `transcript_edit.py` để bài thu thật (có hoặc không có `script.json`) đi trọn luồng Chú thích → Bài test → Đưa lên, xuất `lesson.json` chuẩn schema với `source: "original-recorded"` và `license: "consent"`.
- Giao diện Admin:
  - `/admin/lessons/new`: 2 tab **Từ brief (TTS)** và **Từ bản thu thật** (chọn bài có kịch bản duyệt hoặc tạo bài nói tự do + tải audio WAV + tải file đồng ý + bấm **Căn thời gian**).
  - Route Handler `POST /api/admin/lessons/import` (và `POST /api/admin/lessons/[slug]/consent` để bổ sung/thay file đồng ý nếu cần).
  - Tab `/admin/lessons/[slug]/audio`: trạng thái chạy nền (`RunPoller`), báo cáo từ độ tin cậy thấp (`< 0.7`, tô vàng + icon + bộ đếm), trình sửa Transcript trực tiếp (sửa từ, sửa câu có thêm/bớt từ với nội suy timestamp, chỉnh ±10 ms, nghe từ/câu, lưu), và duyệt audio.
  - Tab `/admin/lessons/[slug]/publish`: thêm dòng kiểm tra "Có file đồng ý của người nói" cho bài thu thật, chặn nút Đưa lên nếu thiếu.
- Giao diện Người học: hiển thị nhãn **"Giọng thật"** (kèm icon `Mic`) trên thẻ bài trong `/library` (`LessonCard`) khi `source === "original-recorded"`.

**Ngoài phạm vi:**

- Video cho bài học (MP4, mux audio/video) — thuộc E01-US07.
- Lưu file đồng ý lên S3/R2 hoặc thêm bảng/cột DB mới — giữ nguyên schema PostgreSQL hiện tại (cột `lesson.source` và `lesson.license` đã có sẵn).
- Tự động tách người nói bằng pyannote diarization (cần HuggingFace token riêng) — với bài nói tự do nhiều người, mặc định gán người nói `A` và cho admin đổi người nói của từng câu trong Transcript editor.
- Bộ lọc "Giọng thật" trên trang Thư viện (story chỉ yêu cầu nhãn trên thẻ bài).

**Anti-goal:** Bài thu thật tạo ra định dạng `lesson.json` hoặc luồng Chú thích/Bài test/Đưa lên khác với bài TTS, khiến người học gặp lỗi khi phát/shadowing hoặc admin phải sửa tay file JSON; hoặc để lọt bài thu thật không có file đồng ý xuất bản ra hệ thống / lộ file đồng ý (PII) lên git.

## 5. Giải pháp

Mở rộng pipeline sản xuất nội dung theo đúng kiến trúc sẵn có: mọi xử lý âm thanh, WhisperX và ghi file nội dung đều đi qua CLI Python (`pipeline/`), còn web Admin Next.js chỉ nhận upload qua Route Handler có xác thực admin + cờ `NOIDI_ADMIN_PIPELINE=1`, lưu file tạm/consent vào thư mục bài rồi gọi nền `lesson import --run-id ...` dùng chung cơ chế khóa `lock.json` và lịch sử `runs.jsonl`.

Về dữ liệu cục bộ, bài thu thật ghi `source: "original-recorded"` vào `audio/transcript.json` (kèm `scriptSha256: <sha> | null`, `lowConfidenceThreshold: 0.7`, `lowConfidenceCount`, và `c` trên từng từ). Các bước sau (`annotate`, `tests`, `package`) dùng hàm trợ giúp thống nhất lấy `cefr`, `speakers`, `vocab`, `keyPoints` từ `script.json` nếu có, hoặc fallback từ `brief.yaml` / `transcript.json` khi nói tự do. Riêng `package.py` kiểm tra file đồng ý thật trên đĩa (`consent.json` trỏ tới file tồn tại và khớp `sha256`) trước khi đóng gói và đặt `source = "original-recorded"`, `license = "consent"`.

Trên giao diện, `/admin/lessons/new` thêm tab **Từ bản thu thật**; tab `/admin/lessons/[slug]/audio` tích hợp trình sửa Transcript hỗ trợ tô vàng từ `c < 0.7` và cho phép thêm/bớt từ trong câu (nội suy timestamp đều theo độ dài ký tự trong khoảng thời gian câu, vẫn đảm bảo `s < e` và không chồng chéo). Phía người học, `listLibrary` đọc thêm `lesson.source` và `LessonCard` hiển thị nhãn **"Giọng thật"** kèm icon.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Cài `whisperx` vào `dependencies` mặc định của `pipeline/pyproject.toml` | Kéo theo `torch` (~2–4 GB), làm chậm/hỏng CI `pipeline:test` trên runner CPU |
| Dùng Next.js Server Action để upload file WAV 48 kHz | Server Action mặc định giới hạn body 1 MB; file WAV 2 phút có thể 12–35 MB |
| Commit file đồng ý người nói vào git | File đồng ý chứa họ tên/chữ ký (PII), không được đưa vào lịch sử git |
| Tạo định dạng transcript riêng cho bài thu thật | Phá vỡ tái sử dụng `LessonPlayer`, `Captions`, `annotate`, `tests`, `package` |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Không đổi DB schema (cột `public.lesson.source` và `license` đã hỗ trợ `'original-recorded'` và `'consent'`).
  - `content/lessons/<slug>/consent/` (gitignore): chứa file đồng ý gốc (`consent.<ext>`, chỉ nhận `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`) và `consent.json` (`{ fileName, mimeType, sizeBytes, sha256, speakerName, uploadedAt }`).
  - `content/lessons/<slug>/audio/transcript.json`: tương thích ngược 100% với TTS; bài thu thật có thêm `source: "original-recorded"`, `scriptSha256: string | null`, `lowConfidenceThreshold: 0.7`, `lowConfidenceCount: number`, và mỗi từ có tùy chọn `c?: number` (0..1, làm tròn 2 chữ số).
  - `content/lessons/<slug>/audio/source.wav` (đã bị ignore bởi `content/lessons/*/audio/*.wav`): bản thu gốc tạm để khử ồn → `audio.wav` → `audio.m4a`.
- **API / server:**
  - `POST /api/admin/lessons/import`: kiểm `requireAdmin()`, `isAdminPipelineEnabled()`, Origin, parse `multipart/form-data` (audio ≤ 60 MB, consent ≤ 10 MB, kiểm phần mở rộng + magic bytes RIFF/WAVE hoặc PDF/PNG/JPEG/WEBP), tạo hoặc dùng thư mục bài đã có kịch bản duyệt, ghi `brief.yaml` (nếu bài mới) qua CLI `lesson brief`, lưu file audio + `consent/`, khởi chạy nền `lesson import` qua `startPipelineRun(root, slug, { kind: "import", ... }, args)`. Trả `{ ok: true, slug }` để client chuyển sang `/admin/lessons/<slug>/audio`.
  - `POST /api/admin/lessons/[slug]/consent`: cho phép bổ sung/thay file đồng ý ngay từ tab Audio hoặc tab Đưa lên nếu file đồng ý trên đĩa bị thiếu/hỏng.
  - Server action `saveTranscript`: mở rộng `transcript-save` chấp nhận thêm/bớt từ và đổi người nói trong câu cho bài thu thật (vẫn kiểm `createdAt`, `s < e`, không chồng chéo, nằm trong `[startMs, endMs]`, bỏ trạng thái `approved` khi nội dung đổi).
- **UI:**
  - **Admin `/admin/lessons/new`:** 2 tab chuyển chế độ: **Từ brief (TTS)** và **Từ bản thu thật**. Trong chế độ thu thật: chọn nguồn kịch bản ("Nói tự do — tạo bài mới" hoặc chọn từ danh sách bài đã có kịch bản duyệt), thông tin bài (ẩn khi chọn bài đã có kịch bản), ô chọn file audio WAV, ô chọn file đồng ý + tên người nói, chọn bộ căn thời gian (`WhisperX` hoặc `Giả lập` khi `NOIDI_ASR_FAKE=1`), nút **Căn thời gian**.
  - **Admin `/admin/lessons/[slug]/audio`:** hiện trạng thái đang chạy nền (`RunPoller`); khi xong hiện trình phát, cảnh báo audio + thẻ **Báo cáo độ tin cậy** ("N từ độ tin cậy thấp < 70% cần kiểm tra"), khối **Transcript** cho bấm trực tiếp vào từ bị tô vàng (`bg-warn/20` + viền `border-warn` + icon `TriangleAlert` / nhãn a11y), sửa từ hoặc sửa cả câu (tự tính lại timestamp từ khi số từ đổi), đổi người nói, chỉnh ±10 ms, nghe từ/câu, lưu và bấm **Duyệt audio**.
  - **Admin `/admin/lessons/[slug]/publish`:** thêm dòng kiểm tra "Có file đồng ý của người nói" cho bài `original-recorded`; thiếu thì hiện nút đi bổ sung và vô hiệu hóa nút Đưa lên.
  - **Người học `/library`:** trên `LessonCard`, khi `lesson.source === "original-recorded"` hiển thị huy hiệu **"Giọng thật"** kèm icon `Mic` (`bg-mist text-ink` hoặc `border-azure/30 bg-azure/10 text-azure`, luôn có chữ + icon).
- **Dịch vụ ngoài, biến môi trường:**
  - `ffmpeg` / `ffprobe`: đã có trên máy local (`/usr/bin/ffmpeg`) và CI.
  - `whisperx` (local, optional extra `[project.optional-dependencies] whisperx` trong `pipeline/pyproject.toml`): máy local có GPU NVIDIA GTX 1660 Ti + `uv`, cài bằng `uv --directory pipeline sync --extra whisperx`.
  - Biến môi trường mới trong `.env.example`: `NOIDI_ASR_FAKE=0` (chỉ bật `1` cho test/e2e), `NOIDI_WHISPERX_MODEL=small.en`, `NOIDI_WHISPERX_DEVICE=auto` (chỉ server/CLI, không `NEXT_PUBLIC_`).

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Có script thì căn theo script; không có thì dùng transcript tự động để sửa | `lesson import` nhận `--script` tùy chọn; có script thì WhisperX forced alignment theo các câu của script và giữ `scriptSha256`; không có script thì ASR chuyển thành chữ + căn từ và để `scriptSha256: null` | pytest (`test_import.py`) với cả 2 nhánh có/không có `--script` bằng `FakeAligner` + test `WhisperXAligner` mock |
| Báo cáo các từ có độ tin cậy thấp để kiểm tra lại | `transcript.json` lưu `c` từng từ, `lowConfidenceThreshold: 0.7`, `lowConfidenceCount`; CLI in danh sách/số từ độ tin cậy thấp; UI tab Audio hiện thẻ báo cáo + tô vàng từ `< 0.7` kèm icon & nhãn a11y | pytest kiểm `lowConfidenceCount` & báo cáo CLI; Vitest kiểm component/logic lọc từ thấp; Playwright kiểm tô vàng trên tab Audio |
| Bắt buộc đính kèm file đồng ý của người nói trước khi xuất bản | Form upload bắt buộc file đồng ý; `package.py` kiểm file thật trong `consent/` khớp `consent.json` (sha256) và từ chối đóng gói nếu thiếu; tab Đưa lên chặn nút Đưa lên khi thiếu | pytest kiểm `build_lesson` thất bại khi thiếu hoặc sai sha256 file consent; Vitest kiểm `POST /api/admin/lessons/import` trả 400 khi thiếu consent; kiểm tra UI tab Đưa lên |
| Gói bài sinh ra giống hệt định dạng bài TTS; `source` ghi rõ là bản thu thật | `package.py` xuất `lesson.json` đạt `validate_lesson` (JSON Schema), `source: "original-recorded"`, `license: "consent"`, `media: { audio: "audio.m4a", video: null }`; `LessonCard` hiện nhãn "Giọng thật" | pytest chạy đủ chuỗi `import → approve → annotate → tests → package → validate_lesson`; Vitest kiểm `LessonCard` hiện "Giọng thật" với `original-recorded` và ẩn với `original-tts` |
| CLI `lesson import audio.wav [--script script.json]` vẫn chạy được | Đăng ký lệnh `import` trên `lesson` CLI (Typer), nhận vị trí `audio_path` và cờ `--script`, `--slug`, `--consent`, `--provider`, `--force`, `--run-id`, `--root` | pytest gọi `CliRunner` chạy `lesson import audio.wav` và `lesson import audio.wav --script script.json` |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client (người học thường hoặc chưa đăng nhập) tự gọi thẳng `POST /api/admin/lessons/import` hoặc `POST /api/admin/lessons/[slug]/consent` bằng phiên của mình | Trả 401/403 ngay lập tức (không tạo thư mục, không ghi file, không gọi CLI) | Vitest test route handler với session `null` và user thường |
| Thiếu biến môi trường `NOIDI_ADMIN_PIPELINE=1` hoặc `NOIDI_ASR_FAKE=1` | Thiếu `NOIDI_ADMIN_PIPELINE=1` → cổng đóng (403/ẩn UI); thiếu `NOIDI_ASR_FAKE=1` → không cho chọn `provider=fake` (fail-closed) | Vitest test route handler + pytest test `resolve_asr_provider` |
| Upload file độc hại: tên file chứa `../` (path traversal), file giả mạo phần mở rộng (EXE đổi đuôi `.wav`/`.pdf`), hoặc vượt quá dung lượng (audio > 60 MB / consent > 10 MB) | Từ chối 400 trước khi ghi đĩa; tên file luôn chuẩn hóa cố định (`source.wav`, `consent.<ext>`) sau khi kiểm magic bytes | Vitest test route handler với path traversal, magic bytes sai, kích thước quá lớn |
| Bài thu thật bị xóa file đồng ý trên đĩa (hoặc file thay đổi không khớp sha256) sau khi tạo rồi bấm Đóng gói / Đưa lên | `package.py` và tab Đưa lên phát hiện thiếu/sai sha256, báo lỗi rõ ràng và chặn đóng gói/đưa lên | pytest test `build_lesson` & `check_consent` khi xóa hoặc sửa byte file consent |
| Sửa transcript bài thu thật (thêm/bớt từ trong câu) tạo ra timestamp `s >= e`, chồng chéo từ kế tiếp, hoặc làm `annotations.json` / `tests.json` lệch với transcript | `apply_transcript_edits` nội suy timestamp hợp lệ, từ chối mọi chỉnh sửa sai ràng buộc, tự hạ `status` về `draft` để bắt buộc duyệt lại và đánh dấu `stale` cho chú thích/bài test | pytest test `apply_transcript_edits` + Vitest test `transcript-edit.ts` |
| Ràng buộc hiệu năng/ngân sách: bài 2 phút WAV 48 kHz phải xử lý và đóng gói không làm phình bundle client | Code xử lý upload/file nằm hoàn toàn ở server & Python; không thêm thư viện npm mới vào bundle client; `npm run build` xanh, không có cảnh báo tăng kích thước client bất thường | Kiểm tra `package.json` không thêm dependency mới + `npm run build` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| WhisperX phiên bản mới thay đổi API hoặc xung đột dependency với Python 3.12 | Đóng gói mọi import `whisperx` vào duy nhất 1 module `asr_whisperx.py` (lazy import) sau interface `AsrAligner`; báo lỗi tiếng Việt rõ hướng dẫn cài `uv sync --extra whisperx` nếu thiếu |
| Bài nói tự do không có `script.json` làm vỡ các chỗ cũ giả định `script.json` luôn tồn tại (web `content-dir.ts`, `audio-state.ts`, `data.ts`, Python `audio_gate_or_exit`, `annotate`, `tests`, `package`) | Rà soát toàn bộ điểm đọc `script.json` bằng `rg`, viết hàm dùng chung `load_lesson_meta(folder)` ở Python và cập nhật `audioState`/`content-dir` ở TS kèm unit test cho bài không có `script.json` |
| File đồng ý chứa PII bị vô tình commit vào git | Thêm `content/lessons/*/consent/` vào `.gitignore` và kiểm tra trong test/checklist review |

## 10. Chia bước lớn

1. **Hạ tầng pipeline & WhisperX adapter (Python):** cập nhật `.gitignore`, `.env.example`, `pipeline/pyproject.toml` (extra `whisperx`), bổ sung khử ồn `ffmpeg` (`denoise_and_normalize`), xây dựng `asr.py` (`AsrAligner`, `FakeAligner`, `WhisperXAligner`), `consent.py` (lưu/kiểm tra `consent.json` + sha256), `import_workflow.py` và lệnh CLI `lesson import`.
2. **Tương thích toàn bộ pipeline downstream (Python):** cập nhật `audio.py` (`audio_state`, `audio_gate_or_exit`), `transcript_edit.py` (hỗ trợ thêm/bớt từ + đổi người nói), `annotations.py` / `annotate_workflow.py`, `tests_workflow.py`, `package.py` (bắt buộc consent, xuất `source: "original-recorded"`, `license: "consent"`), `runs.py` (`kind: "import"`), và viết bộ pytest đầy đủ.
3. **API & logic Admin phía server (Next.js):** cập nhật `content-dir.ts`, `audio-state.ts`, `pipeline/runs.ts`, `pipeline/types.ts`, `data.ts`, `transcript-edit.ts`; thêm Route Handler `POST /api/admin/lessons/import` và `POST /api/admin/lessons/[slug]/consent` kèm unit test bảo mật/validation.
4. **Giao diện Admin & Người học:** cập nhật `/admin/lessons/new` (2 tab TTS / Từ bản thu thật), tab `/admin/lessons/[slug]/audio` (trạng thái chạy nền, thẻ độ tin cậy thấp, trình sửa Transcript có tô vàng + thêm/bớt từ), tab `/admin/lessons/[slug]/publish` (kiểm tra consent), và thêm nhãn **"Giọng thật"** trên `LessonCard` ở `/library`.
5. **Xác minh & kiểm tra UI:** chạy `npm run check`, `npm run build`, và kiểm tra UI bằng Playwright (375 / 768 / 1280 px) cho luồng tạo bài thu thật (dùng `NOIDI_ASR_FAKE=1`), sửa từ tô vàng, tab Đưa lên và thẻ Thư viện.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (6 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
