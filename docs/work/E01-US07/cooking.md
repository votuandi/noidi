---
id: E01-US07
status: implemented
implementer: herdr-worker
updated: 2026-12-26
pr: https://github.com/votuandi/noidi/pull/48
---

# Cooking · E01-US07 · Video cho bài học

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Nối báo cáo kết quả vào `docs/work/E01-US07/implement-report.md`. Không commit/push.

## 1. Phạm vi

**Làm:**
- Pipeline Python (`ffmpeg.py`, `import_workflow.py`, `cli.py`, `package.py`):
  - Tách audio PCM 24 kHz mono từ video (`extract_audio_from_video`) khi chỉ có video.
  - Chuyển mã video H.264 (`libx264`, `yuv420p`, tối đa 720p giữ tỉ lệ, chia hết cho 2) và mux audio `audio.m4a` đã chuẩn hóa (`-movflags +faststart`) → `audio/video.mp4`.
  - Đo thông số video (`probe_video_meta`: `codec`, `width`, `height`, `durationMs`, `avOffsetMs`) và lưu `transcript.json["video"]`; thêm cảnh báo `code: "av_sync"` nếu `avOffsetMs > 40`.
  - CLI `lesson import [audio] [--video <file>]`: cho phép truyền cả `audio` và `--video`, hoặc chỉ `--video` (không cần `audio`).
  - Đóng gói `package.py`: đặt `media.video = "video.mp4"` khi `audio/video.mp4` tồn tại (và báo `PackageError` nếu `transcript.json["video"]` có khai báo nhưng thiếu file `audio/video.mp4`).
- Server & Storage (Next.js + CLI publish):
  - `.gitignore`: thêm `content/lessons/*/audio/source-video.*`.
  - `src/features/admin/consent.ts`: thêm `MAX_VIDEO_BYTES = 50 * 1024 * 1024` và `validateVideoFile(fileName, bytes)` kiểm đuôi (`.mp4`, `.mov`, `.webm`, `.mkv`) + magic bytes (`ftyp` tại offset 4 cho MP4/MOV; `1A 45 DF A3` cho WebM/MKV).
  - `src/app/api/admin/lessons/import/route.ts`: nhận thêm trường `video` (tùy chọn); bắt buộc có ít nhất `audio` hoặc `video`; lưu `audio/source-video.<ext>` và truyền `--video` vào CLI `lesson import`.
  - `src/features/admin/audio-files.ts`: `resolveAudioFile` chấp nhận thêm `name === "video.mp4"` (`Content-Type: video/mp4`).
  - `src/features/admin/audio-state.ts`: mở rộng `AudioView` với `video?: AudioVideoMeta | null` và validate trong `parseAudioTranscript`.
  - `src/features/admin/publish.ts`, `src/app/admin/lessons/actions.ts`, `db/scripts/lesson-publish.mjs`: khi `lesson.media.video` khác `null`, đọc `audio/video.mp4`, kiểm kích thước ≤ `MAX_OBJECT_BYTES.lessons`, upload `lessons/<slug>/v<N>/video.mp4` và truyền `video` vào `ingest_lesson_draft`.
  - `src/features/admin/data.ts`, `src/features/player/data.ts`, `src/features/player/controls.ts`: thêm `videoUrl?: string | null` vào `PlayerLesson`, đọc `media.video` ở cả local lẫn DB.
- UI Admin & Người học:
  - `src/content/admin.ts`, `src/content/player.ts`: chuỗi tiếng Việt cho tải video, báo cáo video/độ lệch A/V, nút Ẩn/Hiện video.
  - `src/features/admin/components/real-audio-import-form.tsx`: thêm ô chọn video (MP4/MOV/WebM/MKV, tùy chọn); khi có video thì ô audio WAV là tùy chọn.
  - `src/features/admin/components/audio-report.tsx`: hiển thị thông số Video (codec H.264, độ phân giải, độ lệch A/V `X ms`, trạng thái đạt `≤ 40 ms` / cảnh báo `> 40 ms`).
  - `src/app/admin/lessons/[slug]/audio/page.tsx`: truyền `videoUrl` vào `LessonPlayer` khi `audio.video` tồn tại.
  - `src/features/player/components/lesson-player.tsx`: dùng `HTMLMediaElement` ref chung; khi có `lesson.videoUrl` render `<video playsInline disablePictureInPicture controlsList="nodownload nofullscreen">` không bật `controls` native + nút **Ẩn video** / **Hiện video** (icon `VideoOff`/`Video`, `aria-pressed`, lưu `localStorage` khóa `noidi.player.hideVideo`, giữ `<video>` mounted trong khung thu gọn `h-0 w-0 overflow-hidden opacity-0 pointer-events-none` khi ẩn để không ngắt tiếng hay lệch timestamp).

**Không làm:**
- Không đổi DB schema, không tạo migration SQL, không sửa `lesson.schema.json`.
- Không thêm thư viện npm hoặc Python mới.
- Không dựng video tự động cho bài TTS.

## 2. Chuẩn bị (điều phối viên làm trước)

- Đã xác minh trên máy: `ffmpeg` có sẵn `libx264` và `aac`; `ffprobe` có sẵn.
- `packages/lesson-schema/lesson.schema.json` đã có `media.video: string | null` (`^[a-z0-9._-]+\.mp4$`).
- `src/lib/storage/objects.ts` đã cho phép `.mp4` (`video/mp4`, `MAX_OBJECT_BYTES.lessons = 50 MB`) trong bucket `lessons`.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `.gitignore` | sửa | Ignore `content/lessons/*/audio/source-video.*` | 1 |
| `pipeline/src/noidi_pipeline/lesson/ffmpeg.py` | sửa | `extract_audio_from_video`, `transcode_video_h264_720p`, `probe_video_meta` | 1 |
| `pipeline/src/noidi_pipeline/lesson/import_workflow.py` | sửa | Hỗ trợ `video_path`, tạo `audio/video.mp4`, ghi `transcript["video"]`, cảnh báo `av_sync` | 1 |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | sửa | `lesson import [audio] [--video <path>]`, in thông số video & độ lệch | 1 |
| `pipeline/src/noidi_pipeline/lesson/package.py` | sửa | Xuất `media.video = "video.mp4"` và kiểm file tồn tại | 1 |
| `pipeline/tests/test_video_import.py` | tạo | Pytest thật với ffmpeg: H.264, ≤ 720p, lệch ≤ 40 ms, tách audio từ video, package | 1 |
| `src/features/admin/consent.ts` | sửa | Thêm `MAX_VIDEO_BYTES`, `validateVideoFile` + test trong `consent.test.ts` | 2 |
| `src/app/api/admin/lessons/import/route.ts` | sửa | Nhận thêm `video` (tùy chọn), cho phép chỉ tải `video` + test trong `route.test.ts` | 2 |
| `src/features/admin/audio-files.ts` | sửa | Hỗ trợ `video.mp4` (`video/mp4`) + test trong `audio-files.test.ts` | 2 |
| `src/features/admin/audio-state.ts` | sửa | Thêm `AudioVideoMeta` vào `AudioView` & `parseAudioTranscript` + test | 2 |
| `src/features/admin/publish.ts` | sửa | Tham số tùy chọn `video?: Uint8Array \| null`, upload `video.mp4` + test | 2 |
| `src/app/admin/lessons/actions.ts` | sửa | Đọc `audio/video.mp4` nếu `lesson.media.video` có giá trị, truyền vào `uploadLessonDraft` | 2 |
| `db/scripts/lesson-publish.mjs` | sửa | Upload `video.mp4` khi `lesson.media.video` có giá trị | 2 |
| `src/features/player/controls.ts` | sửa | Thêm `videoUrl?: string \| null` vào `PlayerLesson` | 3 |
| `src/features/player/data.ts` | sửa | Đọc `media.video` → `videoUrl` trong `getLearnLesson` | 3 |
| `src/features/admin/data.ts` | sửa | Đọc `video.mp4` / `media.video` → `videoUrl` trong `getPreviewLesson` | 3 |
| `src/content/admin.ts` | sửa | Chuỗi tiếng Việt cho ô tải video & báo cáo video/độ lệch A/V | 3 |
| `src/content/player.ts` | sửa | Chuỗi tiếng Việt cho nút Ẩn video / Hiện video / trạng thái chỉ nghe | 3 |
| `src/features/admin/components/real-audio-import-form.tsx` | sửa | Thêm ô chọn file video (MP4/MOV/WebM/MKV), WAV tùy chọn khi có video | 4 |
| `src/features/admin/components/audio-report.tsx` | sửa | Hiển thị thông số video (codec, độ phân giải, độ lệch A/V ms, trạng thái ≤ 40 ms) | 4 |
| `src/app/admin/lessons/[slug]/audio/page.tsx` | sửa | Truyền `videoUrl` vào `LessonPlayer` khi `audio.video` tồn tại | 4 |
| `src/features/player/components/lesson-player.tsx` | sửa | Hỗ trợ `<video playsInline>` + nút Ẩn/Hiện video, đồng bộ hoàn toàn | 4 |
| `src/features/player/components/lesson-player.test.tsx` | tạo | Vitest kiểm `<video playsInline>`, không `controls`, Ẩn/Hiện video, đổi tốc độ, lặp câu | 4 |

## 4. Dữ liệu

Không đổi DB schema hay `lesson.schema.json`.

Cấu trúc `transcript.json["video"]` (tùy chọn):
```ts
export type AudioVideoMeta = {
  file: "video.mp4";
  codec: string;      // "h264"
  width: number;      // <= 1280
  height: number;     // <= 720
  durationMs: number;
  avOffsetMs: number; // abs(round((v_start - a_start) * 1000)), ngưỡng đạt <= 40
};
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/admin/lessons/import` | POST | Admin (cờ `NOIDI_ADMIN_PIPELINE=1`) | `multipart/form-data`: `mode`, `speakerName`, `consent`, `audio` (WAV, tùy chọn nếu có `video`), `video` (MP4/MOV/WebM/MKV ≤ 50 MB, tùy chọn), cùng các trường brief/slug hiện có | `202 { ok: true, slug }` | `400` thiếu cả audio lẫn video / sai magic bytes / vượt 50 MB; `401`/`403` phân quyền hoặc tắt cờ; `409` đang chạy lượt khác |
| `/admin/lessons/[slug]/audio/file/video.mp4` | GET | Admin | Header `Range` tùy chọn | `200`/`206` `Content-Type: video/mp4` | `404` không phải admin / không thấy file; `416` Range sai |

## 6. UI spec

### 6.1 Khung video & nút Ẩn/Hiện video trong `LessonPlayer` (`src/features/player/components/lesson-player.tsx`)

Wireframe (375 px, khi bài có `videoUrl` và đang hiện video):

```
┌──────────────────────────────────┐
│ [Phụ đề: Tiếng Anh] [Nối âm...]  │
│ [Ẩn video]                       │
├──────────────────────────────────┤
│ ┌──────────────────────────────┐ │
│ │      <video playsInline>     │ │
│ │      aspect-video, max-h     │ │
│ └──────────────────────────────┘ │
├──────────────────────────────────┤
│ Phụ đề câu đang chạy...          │
│ Câu 1/12 · Mai           0:04/1:30│
│ ────────●─────────────────────── │
│      [<<]    [▶/❚❚]    [>>]      │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Khung video | Bọc trong `<div className={videoHidden ? "h-0 w-0 overflow-hidden opacity-0 pointer-events-none" : "overflow-hidden rounded-2xl bg-ink"} aria-hidden={videoHidden || undefined}>` |
| Thẻ `<video>` | `ref={media}` (chung `HTMLMediaElement` ref), `src={lesson.videoUrl}`, `preload="auto"`, `playsInline`, `disablePictureInPicture`, `controlsList="nodownload nofullscreen"`, không có thuộc tính `controls`; lớp `mx-auto aspect-video max-h-64 w-full object-contain sm:max-h-80` |
| Nút Ẩn/Hiện video | Đặt cùng hàng thanh công cụ phía trên (cạnh nút Phụ đề / Nối âm), dùng đúng kiểu `pill`: `inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold`; khi đang hiện video: `bg-white text-ink`, icon `VideoOff` (`size-4`), chữ `"Ẩn video"`, `aria-pressed={false}`; khi đã ẩn video: `bg-ink text-white`, icon `Video` (`size-4`), chữ `"Hiện video"`, `aria-pressed={true}`. Dùng `onKeyDown={blockSpace}` giống các nút pill khác. |
| Lưu tùy chọn | `localStorage` khóa `"noidi.player.hideVideo"` (`"1"` = ẩn, `"0"` = hiện); bọc `try/catch` |
| Trạng thái | Không có `videoUrl`: giữ nguyên `<audio>` như cũ, không render nút Ẩn/Hiện video. Khi ẩn video: giữ `<video>` mounted để không ngắt tiếng hay mất `currentTime`. |
| Responsive | 375 px: khung video full-width, `max-h-64` (256 px) để vẫn nhìn thấy phụ đề và nút phát ngay bên dưới; ≥ 640 px: `sm:max-h-80` (320 px). |
| A11y | `aria-pressed={videoHidden}`, vùng chạm ≥ 44 px (`min-h-11`), có cả icon và chữ tiếng Việt rõ ràng; khung video khi ẩn có `aria-hidden="true"`. |

### 6.2 Ô tải video trong `RealAudioImportForm` (`/admin/lessons/new`)

- Đặt ngay dưới ô chọn file audio WAV, cùng kiểu `border-ink/20 rounded-2xl bg-white p-4` / `inputClass`.
- Nhãn: `"Video người nói (tùy chọn — MP4/MOV/WebM, tối đa 50 MB)"`.
- Gợi ý: `"Có thể tải kèm bản thu WAV để giữ chất lượng tiếng cao nhất, hoặc chỉ tải video để hệ thống tự tách audio và căn thời gian."`.
- Ô audio WAV đổi `required` thành `!videoFile` và nhãn phụ `(tùy chọn nếu đã tải video)`.

### 6.3 Thông số Video & độ lệch A/V trong `AudioReport` (`/admin/lessons/[slug]/audio`)

- Chỉ hiển thị khi `audio.video` khác `null`/`undefined`.
- Thêm 2 mục vào `<dl>` sẵn có:
  - `"Video"`: `H.264 · ${width}×${height}` (nếu `height > 720` kèm nhãn `text-warn` `"Vượt 720p"`).
  - `"Độ lệch audio/video"`: `${avOffsetMs} ms` kèm badge icon + chữ: nếu `avOffsetMs <= 40` → `CircleCheck` `text-good` `"Khớp (≤ 40 ms)"`; nếu `avOffsetMs > 40` → `TriangleAlert` `text-warn` `"Lệch (> 40 ms)"`.

## 7. Các bước thực hiện

### Bước 1 — Pipeline Python (ffmpeg, import_workflow, cli, package, pytest)

- [x] Xong
- **File:** `.gitignore`, `pipeline/src/noidi_pipeline/lesson/ffmpeg.py`, `import_workflow.py`, `cli.py`, `package.py`, `pipeline/tests/test_video_import.py`
- **Làm gì:**
  1. `.gitignore`: thêm `content/lessons/*/audio/source-video.*`.
  2. `ffmpeg.py`:
     - `MAX_AV_OFFSET_MS = 40`
     - `extract_audio_from_video(video_path: Path, dst_wav: Path, sample_rate: int = 24000) -> None`: chạy `ffmpeg -i <video> -vn -ac 1 -ar <sample_rate> -c:a pcm_s16le <dst_wav>`.
     - `transcode_video_h264_720p(video_src: Path, audio_m4a: Path, dst_mp4: Path) -> None`: chạy `ffmpeg -i <video_src> -i <audio_m4a> -map 0:v:0 -map 1:a:0 -vf "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2" -c:v libx264 -preset veryfast -crf 24 -pix_fmt yuv420p -c:a copy -shortest -movflags +faststart <dst_mp4>`.
     - `probe_video_meta(path: Path) -> dict`: chạy `ffprobe -v error -show_streams -show_format -of json <path>`, tìm stream video đầu tiên (`codec_type == "video"`) và stream audio đầu tiên (`codec_type == "audio"`). Lấy `codec = codec_name`, `width`, `height`, `durationMs = round(float(format.duration) * 1000)`, `v_start = float(v_stream.get("start_time") or 0)`, `a_start = float(a_stream.get("start_time") or 0)`, `avOffsetMs = abs(round((v_start - a_start) * 1000))`. Báo `AudioError` nếu thiếu stream video hoặc audio.
  3. `import_workflow.py`:
     - Cập nhật `import_recorded_audio(folder, audio_path: Path | None, aligner, *, provider, cefr, script, run_id, now, video_path: Path | None = None) -> dict`.
     - Kiểm tra: phải có ít nhất `audio_path` hoặc `video_path`. Nếu `audio_path is None`: gọi `extract_audio_from_video(video_path, temp / "extracted.wav", sample_rate)` rồi dùng nó làm nguồn cho `denoise_and_normalize`.
     - Sau khi tạo `audio.m4a`: nếu `video_path is not None`, gọi `transcode_video_h264_720p(video_path, m4a, temp / "video.mp4")` và `video_meta = probe_video_meta(temp / "video.mp4")`, thêm `"file": "video.mp4"`.
     - Nếu `video_meta["avOffsetMs"] > MAX_AV_OFFSET_MS`: thêm warning `{"code": "av_sync", "message": f"Độ lệch audio/video là {video_meta['avOffsetMs']} ms (vượt ngưỡng 40 ms)."}`.
     - Nếu `video_meta["codec"] != "h264"` hoặc `video_meta["height"] > 720`: raise `AudioError`.
     - Ghi `transcript["video"] = video_meta` (chỉ thêm key `"video"` khi có video, giữ tương thích ngược 100% với bài không có video).
  4. `cli.py`:
     - Trong `import_audio`: cho `audio: Annotated[Path | None, typer.Argument(...)] = None` và thêm `video: Annotated[Path | None, typer.Option("--video", help="File video người nói (MP4/MOV/WebM/MKV).")] = None`.
     - Kiểm ít nhất một trong `audio` hoặc `video` tồn tại; nếu thiếu `slug` thì suy ra từ `audio.stem` hoặc `video.stem`.
     - Truyền `video_path=video` vào `import_recorded_audio`. In thêm dòng thông số video & độ lệch A/V nếu có.
  5. `package.py`:
     - Nếu `isinstance(transcript.get("video"), dict)`: kiểm `(folder / "audio" / "video.mp4").is_file()`, thiếu thì raise `PackageError("Thiếu file video audio/video.mp4.")`, có thì đặt `video_file = "video.mp4"`. Ngược lại `video_file = None`.
     - Đặt `media=dict(audio='audio.m4a', video=video_file)`.
  6. `pipeline/tests/test_video_import.py`: dùng `ffmpeg` tạo video 1080p (`1920x1080`, 2s, có sine audio 440Hz) trong `tmp_path`, test:
     - Import chỉ có `--video` (tự tách audio) với `FakeAligner`: tạo `audio.m4a` + `video.mp4`, `codec == "h264"`, `height <= 720`, `width <= 1280`, `avOffsetMs <= 40`.
     - Import có cả `audio.wav` + `--video`.
     - `build_lesson` xuất `media == {"audio": "audio.m4a", "video": "video.mp4"}` đạt `validate_lesson`; và báo `PackageError` nếu xóa `audio/video.mp4`.
- **Kiểm tra xong bước:** `uv --directory pipeline run pytest tests/test_video_import.py` → tất cả PASS.
- **AC:** AC1.

### Bước 2 — Server, Validation, Storage & Publish (Next.js + CLI publish)

- [x] Xong
- **File:** `src/features/admin/consent.ts`, `src/features/admin/consent.test.ts`, `src/app/api/admin/lessons/import/route.ts`, `src/app/api/admin/lessons/import/route.test.ts`, `src/features/admin/audio-files.ts`, `src/features/admin/audio-files.test.ts`, `src/features/admin/audio-state.ts`, `src/features/admin/audio-state.test.ts`, `src/features/admin/publish.ts`, `src/features/admin/publish.test.ts`, `src/app/admin/lessons/actions.ts`, `db/scripts/lesson-publish.mjs`
- **Làm gì:**
  1. `consent.ts`: thêm `MAX_VIDEO_BYTES = 50 * 1024 * 1024`, `validateVideoFile(fileName, bytes)` kiểm không có path traversal (`/` `\` `..`), đuôi `.mp4`/`.mov`/`.webm`/`.mkv`, `0 < size <= MAX_VIDEO_BYTES`, và magic bytes (`ftyp` tại byte 4..7 cho `.mp4`/`.mov`; `0x1A 0x45 0xDF 0xA3` tại byte 0..3 cho `.webm`/`.mkv`).
  2. `import/route.ts`: đọc `videoFile = getFile(formData, "video")`. Nếu thiếu cả `audioFile` và `videoFile` → 400. Validate `audioFile` (nếu có) và `videoFile` (nếu có). Khi có `videoFile`, ghi vào `audio/source-video${videoCheck.ext}` và thêm `"--video", sourceVideoPath` vào `extraArgs` (và chỉ đưa `sourceWav` vào `extraArgs` nếu có `audioFile`).
  3. `audio-files.ts`: `resolveAudioFile` nhận thêm `name === "video.mp4"` → `{ file: path.join(root, slug, "audio", "video.mp4"), type: "video/mp4" }`.
  4. `audio-state.ts`: thêm `AudioVideoMeta`, cho phép `video?: AudioVideoMeta | null` trong `AudioView` và validate đầy đủ kiểu số nguyên không âm/chuỗi trong `parseAudioTranscript`.
  5. `publish.ts`: mở rộng `uploadLessonDraft(slug, lesson, audio, actor, video?: Uint8Array | null)`: nếu `record.media?.video` là chuỗi `.mp4`, bắt buộc có `video` hợp lệ (`0 < byteLength <= MAX_OBJECT_BYTES.lessons`), upload `lessons/<slug>/v<next>/${videoFile}`, truyền `{ audio: objectPath, video: videoObjectPath }` vào `ingest_lesson_draft`.
  6. `actions.ts` (`uploadDraft`): nếu `packaged.lesson.media.video` là chuỗi, đọc `path.join(contentRoot(), slug, "audio", videoFile)` (nếu không tồn tại → báo lỗi), truyền vào `uploadLessonDraft`.
  7. `db/scripts/lesson-publish.mjs`: tương tự, nếu `lesson.media.video` khác `null`, đọc file video cùng thư mục với `audioFile` (hoặc tham số thứ 3 nếu truyền), upload lên `lessons/<slug>/v<next>/<video>` và truyền `video` vào `ingest_lesson_draft`.
  8. Viết/cập nhật unit tests cho từng file trên (bao gồm các ca bảo mật trong Trọng tâm review: người học thường gọi import kèm video → 403, magic bytes giả → 400, thiếu `NOIDI_ADMIN_PIPELINE` → 403, `media.video` khai báo nhưng thiếu bytes → lỗi).
- **Kiểm tra xong bước:** `npx vitest run src/features/admin/consent.test.ts src/app/api/admin/lessons/import/route.test.ts src/features/admin/audio-files.test.ts src/features/admin/audio-state.test.ts src/features/admin/publish.test.ts` → PASS.
- **AC:** AC1, Trọng tâm review 1–4.

### Bước 3 — Data loaders & Copy tiếng Việt

- [x] Xong
- **File:** `src/features/player/controls.ts`, `src/features/player/data.ts`, `src/features/admin/data.ts`, `src/content/admin.ts`, `src/content/player.ts`
- **Làm gì:**
  1. `controls.ts`: thêm `videoUrl?: string | null` vào `PlayerLesson`.
  2. `player/data.ts` (`getLearnLesson`): đọc thêm `media.video` từ `content.media` (kiểu `{ audio?: unknown; video?: unknown }`), nếu là `string` hợp lệ → `videoUrl = lessonMediaUrl(content.media.video)`, ngược lại `null`; gắn vào `lesson`.
  3. `admin/data.ts` (`getPreviewLesson`):
     - Local: nếu `tab.audio.video` có giá trị → `videoUrl = /admin/lessons/${slug}/audio/file/video.mp4?v=${encodeURIComponent(tab.audio.createdAt)}`.
     - DB: nếu `media.video` là `string` hợp lệ → `videoUrl = lessonMediaUrl(media.video)`.
  4. `src/content/player.ts`: thêm `hideVideo: "Ẩn video"`, `showVideo: "Hiện video"`, `audioOnly: "Đang ẩn video · học chỉ bằng tai"`.
  5. `src/content/admin.ts`: bổ sung copy cho ô video trong `realAudio` và các nhãn `video`, `avOffset`, `avSyncOk`, `avSyncWarn`, `videoTooTall` trong `audioTab`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → PASS.
- **AC:** AC2, AC3, AC4.

### Bước 4 — Giao diện Admin & `LessonPlayer` hỗ trợ video

- [x] Xong
- **File:** `src/features/admin/components/real-audio-import-form.tsx`, `src/features/admin/components/audio-report.tsx`, `src/app/admin/lessons/[slug]/audio/page.tsx`, `src/features/player/components/lesson-player.tsx`, `src/features/player/components/lesson-player.test.tsx`
- **Skill:** `react-best-practices`: `rerender-memo` (tránh re-render không cần thiết cho Captions), `client-localstorage-schema` (bọc `try/catch` đọc/ghi `noidi.player.hideVideo`).
- **Làm gì:**
  1. `real-audio-import-form.tsx`: thêm state `videoFile`, ô `<input type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.mkv">`; cho phép submit khi có `audioFile` hoặc `videoFile` (hoặc cả hai); append `video` vào `FormData` nếu có.
  2. `audio-report.tsx`: nếu `audio.video` tồn tại, render thêm 2 mục trong `<dl>` theo UI spec 6.3 (`Video` và `Độ lệch audio/video` kèm icon `CircleCheck`/`TriangleAlert`).
  3. `audio/page.tsx`: tính `videoUrl = audio?.video ? /admin/lessons/${slug}/audio/file/video.mp4?v=${encodeURIComponent(audio.createdAt)} : null` và truyền `videoUrl` vào `LessonPlayer`.
  4. `lesson-player.tsx`:
     - Nhận `lesson: Pick<PlayerLesson, "audioUrl" | "videoUrl" | "durationMs" | "segments" | "annotated">`.
     - Đổi `audio = useRef<HTMLAudioElement>(null)` thành `media = useRef<HTMLMediaElement>(null)`.
     - State `videoHidden` đọc từ `localStorage.getItem("noidi.player.hideVideo") === "1"` trong `useEffect` (giống `marks`).
     - Khi `lesson.videoUrl` có giá trị:
       - Thêm nút **Ẩn video / Hiện video** trên thanh công cụ theo UI spec 6.1.
       - Render khung `<video ref={media as RefObject<HTMLVideoElement>} src={lesson.videoUrl} preload="auto" playsInline disablePictureInPicture controlsList="nodownload nofullscreen" ... />` phía trên `{children ?? <Captions />}` (không có thuộc tính `controls`).
       - Khi `videoHidden` là `true`: khung bọc dùng lớp `h-0 w-0 overflow-hidden opacity-0 pointer-events-none` và `aria-hidden="true"`, không unmount `<video>`.
     - Khi không có `lesson.videoUrl`: render `<audio ref={media as RefObject<HTMLAudioElement>} ... />` y hệt trước đây.
  5. `lesson-player.test.tsx`: viết Vitest test (dùng `jsdom` + `@testing-library/react` hoặc kiểu test component hiện có của repo — kiểm tra cách test component trong `src/` trước khi viết):
     - Bài có `videoUrl`: render `<video>` có `playsInline`, không có `controls`, có nút **Ẩn video**; bấm **Ẩn video** ẩn khung (`aria-hidden="true"`), đổi nút thành **Hiện video** và lưu `localStorage`; đổi tốc độ cập nhật `media.playbackRate`; lặp câu & tua hoạt động.
     - Bài không có `videoUrl`: render `<audio>`, không có nút **Ẩn video**.
- **Kiểm tra xong bước:** `npx vitest run src/features/player/` → PASS.
- **AC:** AC2, AC3, AC4, Trọng tâm review 5.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1: Video H.264 ≤ 720p, lệch A/V ≤ 40 ms | pytest | `pipeline/tests/test_video_import.py` | Video 1080p → H.264, `height <= 720`, `avOffsetMs <= 40`; tự tách audio từ video; package `media.video` |
| AC2: Chữ chạy, lặp câu, đổi tốc độ trên video | unit + e2e | `src/features/player/components/lesson-player.test.tsx` | Đổi tốc độ cập nhật `video.playbackRate`, bật lặp câu, tua vị trí |
| AC3: Nút ẩn video để học chỉ bằng tai | unit + e2e | `src/features/player/components/lesson-player.test.tsx` | Bấm Ẩn video → ẩn khung, giữ `<video>` mounted, lưu `localStorage`, bấm lại hiện video |
| AC4: Điện thoại không tự bật toàn màn hình | unit + e2e | `src/features/player/components/lesson-player.test.tsx` | `<video>` có `playsinline`, `disablepictureinpicture`, không có `controls` |
| Review 1–3: Bảo mật route import video | unit | `src/app/api/admin/lessons/import/route.test.ts` | User thường 403, tắt cờ 403, magic bytes giả 400, vượt 50 MB 400 |
| Review 4: Thiếu file video khi đóng gói/đưa lên | pytest + unit | `pipeline/tests/test_video_import.py`, `src/features/admin/publish.test.ts` | `build_lesson` báo `PackageError`; `uploadLessonDraft` từ chối khi `media.video` có nhưng thiếu bytes |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs > docs/work/E01-US07/verify.log 2>&1
```

## 10. Không được làm

- Không sửa DB schema / migration / `lesson.schema.json`.
- Không thêm thư viện npm hoặc Python mới.
- Không commit/push (điều phối viên xử lý ở Pha 4).

## 11. Câu hỏi còn mở

(Không có)
