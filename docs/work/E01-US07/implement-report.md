---
id: E01-US07
status: implemented
updated: 2026-12-26
---

# Báo cáo triển khai · E01-US07 · Video cho bài học

## 1. Tóm tắt kết quả

Đã hoàn thành toàn bộ 4 bước trong `docs/work/E01-US07/cooking.md` và đánh dấu `[x]` sau khi kiểm thử từng bước. Không thay đổi DB schema, không thêm migration SQL, không sửa `lesson.schema.json`, không cài thêm thư viện npm/Python mới, không commit/push.

## 2. Chi tiết thay đổi theo từng bước

### Bước 1 — Pipeline Python (`ffmpeg`, `import_workflow`, `cli`, `package`, `pytest`)
- `.gitignore`: thêm `content/lessons/*/audio/source-video.*`.
- `pipeline/src/noidi_pipeline/lesson/ffmpeg.py`:
  - Thêm hằng số `MAX_AV_OFFSET_MS = 40`.
  - Thêm `extract_audio_from_video(video_path, dst_wav, sample_rate=24000)` tách audio PCM mono 24 kHz từ video.
  - Thêm `transcode_video_h264_720p(video_src, audio_m4a, dst_mp4)` chuyển mã H.264 (`libx264`, `yuv420p`, tối đa 1280×720 giữ tỉ lệ và chia hết cho 2) và mux `audio.m4a` với `-movflags +faststart`.
  - Thêm `probe_video_meta(path)` đọc `codec`, `width`, `height`, `durationMs`, `avOffsetMs` qua `ffprobe`.
- `pipeline/src/noidi_pipeline/lesson/import_workflow.py`:
  - Cập nhật `import_recorded_audio` chấp nhận `audio_path: Path | None` và `video_path: Path | None = None` (bắt buộc có ít nhất một trong hai).
  - Tự tách audio khi chỉ có video, xóa file tạm `extracted.wav` sau khi chuẩn hóa.
  - Tạo `audio/video.mp4`, kiểm tra H.264 và chiều cao `<= 720`, lưu `transcript["video"]`, thêm cảnh báo `code: "av_sync"` nếu `avOffsetMs > 40`.
- `pipeline/src/noidi_pipeline/lesson/cli.py`:
  - Cập nhật lệnh `lesson import [audio] [--video <path>]`, suy ra `slug` từ `audio` hoặc `video`, in thông số video và độ lệch A/V.
- `pipeline/src/noidi_pipeline/lesson/package.py`:
  - Xuất `media.video = "video.mp4"` khi `transcript["video"]` có khai báo và `audio/video.mp4` tồn tại; báo `PackageError` nếu thiếu file `audio/video.mp4`.
- `pipeline/tests/test_video_import.py`:
  - Thêm 4 ca kiểm thử thật với `ffmpeg` (chỉ `--video` 1080p → H.264 720p + `avOffsetMs <= 40`, kết hợp `audio.wav` + `--video`, lỗi thiếu cả hai, `build_lesson` xuất `media.video` đạt JSON Schema và báo `PackageError` khi thiếu `audio/video.mp4`).

### Bước 2 — Server, Validation, Storage & Publish (Next.js + CLI publish)
- `src/features/admin/consent.ts`: thêm `MAX_VIDEO_BYTES = 50 * 1024 * 1024` và `validateVideoFile(fileName, bytes)` kiểm path traversal, đuôi `.mp4`/`.mov`/`.webm`/`.mkv`, kích thước ≤ 50 MB và magic bytes (`ftyp` tại offset 4 cho MP4/MOV; `1A 45 DF A3` cho WebM/MKV).
- `src/app/api/admin/lessons/import/route.ts`: nhận thêm trường `video` (tùy chọn), yêu cầu có ít nhất `audio` hoặc `video`, ghi `audio/source-video.<ext>` và truyền `--video` vào CLI `lesson import`.
- `src/features/admin/audio-files.ts`: mở rộng `resolveAudioFile` cho `video.mp4` (`Content-Type: video/mp4`).
- `src/features/admin/audio-state.ts`: thêm kiểu `AudioVideoMeta`, trường `video?: AudioVideoMeta | null` vào `AudioView` và validate trong `parseAudioTranscript`.
- `src/features/admin/publish.ts`, `src/app/admin/lessons/actions.ts`, `db/scripts/lesson-publish.mjs`: khi `lesson.media.video` là chuỗi `.mp4`, đọc và kiểm `audio/video.mp4` ≤ 50 MB, upload `lessons/<slug>/v<N>/video.mp4` và truyền `video` vào `ingest_lesson_draft`.
- Kiểm thử đơn vị: tạo mới `src/features/admin/consent.test.ts` và cập nhật `src/app/api/admin/lessons/import/route.test.ts`, `src/features/admin/audio-files.test.ts`, `src/features/admin/audio-state.test.ts`, `src/features/admin/publish.test.ts`.

### Bước 3 — Data loaders & Copy tiếng Việt
- `src/features/player/controls.ts`: thêm `videoUrl?: string | null` vào `PlayerLesson`.
- `src/features/player/data.ts`: đọc `media.video` → `videoUrl` trong `getLearnLesson`.
- `src/features/admin/data.ts`: đọc `audio.video` (local) và `media.video` (DB) → `videoUrl` trong `getPreviewLesson`.
- `src/content/player.ts`: thêm chuỗi `hideVideo`, `showVideo`, `audioOnly`.
- `src/content/admin.ts`: thêm chuỗi tải video trong `realAudio` và chuỗi thông số video / độ lệch A/V trong `audioTab`.

### Bước 4 — Giao diện Admin & `LessonPlayer`
- `src/features/admin/components/real-audio-import-form.tsx`: thêm ô chọn file video (MP4/MOV/WebM/MKV), chuyển WAV sang tùy chọn khi đã chọn video, gửi `video` trong `FormData`.
- `src/features/admin/components/audio-report.tsx`: hiển thị thông số Video (codec, độ phân giải, cảnh báo vượt 720p) và Độ lệch audio/video (`X ms` kèm badge `Khớp (≤ 40 ms)` / `Lệch (> 40 ms)`).
- `src/app/admin/lessons/[slug]/audio/page.tsx`: truyền `videoUrl` vào `LessonPlayer` khi `audio.video` tồn tại.
- `src/features/player/components/lesson-player.tsx`:
  - Chuyển sang `HTMLMediaElement` ref chung (`media`).
  - Khi có `lesson.videoUrl`: render `<video playsInline disablePictureInPicture controlsList="nodownload nofullscreen">` không có `controls` native, cùng nút **Ẩn video / Hiện video** (`VideoOff`/`Video`, `aria-pressed`, lưu `localStorage` khóa `noidi.player.hideVideo`).
  - Khi ẩn video: giữ `<video>` mounted trong khung `h-0 w-0 overflow-hidden opacity-0 pointer-events-none` với `aria-hidden="true"` để không ngắt tiếng hay mất vị trí phát.
  - Khi không có `lesson.videoUrl`: giữ nguyên `<audio>` như cũ và không hiển thị nút Ẩn/Hiện video.
- `src/features/player/components/lesson-player.test.tsx`: kiểm thử render `<video playsInline>` không `controls`, trạng thái ẩn/hiện video giữ `<video>` mounted, fallback `<audio>`, lưu/đọc `noidi.player.hideVideo`, đổi tốc độ, lặp câu và lặp A–B.

## 3. Kết quả kiểm thử & xác minh

| Lệnh | Kết quả |
| --- | --- |
| `pipeline/.venv/bin/pytest pipeline/tests/test_video_import.py pipeline/tests/test_import.py pipeline/tests/test_lesson_package.py` | 12 passed |
| `npx vitest run src/features/admin/consent.test.ts src/app/api/admin/lessons/import/route.test.ts src/features/admin/audio-files.test.ts src/features/admin/audio-state.test.ts src/features/admin/publish.test.ts` | 5 files, 27 passed |
| `node scripts/agents/verify.mjs types` | ĐẠT `types` |
| `npx vitest run src/features/player/` | 5 files, 20 passed |
| `node scripts/agents/verify.mjs > docs/work/E01-US07/verify.log 2>&1` | ĐẠT toàn bộ: `lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build` |

Log chi tiết: `docs/work/E01-US07/verify.log`.
