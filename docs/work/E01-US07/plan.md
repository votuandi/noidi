---
id: E01-US07
status: approved
updated: 2026-12-26
---

# Plan · E01-US07 · Video cho bài học

## 1. Hiểu story

Người học muốn xem video người nói ở một số bài (5–6 bài thu âm người thật trong MVP) để quan sát khẩu hình khi shadowing, đồng thời có thể bấm **Ẩn video** để chuyển sang học chỉ bằng tai mà không mất vị trí hay thay đổi các chế độ học. Về phía admin, trong luồng **Từ bản thu thật** (E01-US06), admin có thể tải kèm video (hoặc tải mỗi video để hệ thống tự tách audio căn thời gian), hệ thống chuyển mã video về H.264 tối đa 720p, mux đồng bộ với audio đã chuẩn hóa `-16 LUFS`, đo và báo độ lệch audio/video (`≤ 40 ms`), cho xem trước video chạy khớp chữ ngay trên Tab **Audio** và **Xem trước**, rồi đóng gói/đưa lên kho `lessons` để người học xem trên cả điện thoại mà không tự bật toàn màn hình.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json` | Đã có `media: { audio: "*.m4a", video: string \| null }` (`pattern: "^[a-z0-9._-]+\\.mp4$"`) | Không cần sửa schema; chỉ cần điền `"video.mp4"` khi bài có video |
| `src/lib/storage/objects.ts` | Đã cho phép `.mp4` (`video/mp4`) trong bucket `lessons`, `MAX_OBJECT_BYTES.lessons = 50 MB`, hỗ trợ Range 206 | Đã sẵn sàng phục vụ `/media/lessons/<slug>/v<N>/video.mp4` |
| `pipeline/src/noidi_pipeline/lesson/ffmpeg.py` | `denoise_and_normalize`, `encode_m4a`, `measure`, `probe_duration_ms` | Bổ sung `extract_audio_from_video`, `transcode_video_h264_720p` (mux chung `audio.m4a`, `+faststart`, `yuv420p`) và `probe_video_meta` (codec, width, height, durationMs, avOffsetMs) |
| `pipeline/src/noidi_pipeline/lesson/import_workflow.py`, `cli.py` | `lesson import <audio.wav>` xử lý audio WAV thu thật và ghi `audio/audio.m4a` + `audio/transcript.json` | Bổ sung `--video <path>` tùy chọn (và cho phép bỏ `audio` nếu có `--video` để tự tách audio), xuất `audio/video.mp4` + metadata `video` vào `transcript.json`, thêm cảnh báo `av_sync` nếu lệch > 40 ms |
| `pipeline/src/noidi_pipeline/lesson/package.py` | Gán cứng `media=dict(audio='audio.m4a', video=None)` | Nếu bài có `audio/video.mp4` và metadata video hợp lệ → gán `media=dict(audio='audio.m4a', video='video.mp4')` |
| `src/features/admin/publish.ts`, `src/app/admin/lessons/actions.ts`, `db/scripts/lesson-publish.mjs` | Chỉ upload `audio.m4a` và ghi `media: { audio, video: null }` vào `ingest_lesson_draft` | Nếu `lesson.media.video` khác `null`, đọc `audio/video.mp4`, kiểm kích thước ≤ 50 MB, upload `lessons/<slug>/v<N>/video.mp4` và truyền `video` vào `ingest_lesson_draft` |
| `src/features/admin/audio-files.ts`, `src/app/admin/lessons/[slug]/audio/file/[name]/route.ts` | Chỉ phục vụ `audio.m4a`, `audio.wav`, `preview-*.wav` có hỗ trợ Range | Mở rộng `resolveAudioFile` nhận `video.mp4` với `Content-Type: video/mp4` |
| `src/features/admin/audio-state.ts`, `src/features/admin/components/audio-report.tsx` | `AudioView` và `AudioReport` chỉ đọc thông số audio | Thêm trường tùy chọn `video?: VideoMeta \| null` vào `AudioView`, hiển thị độ phân giải, codec H.264 và độ lệch A/V (`avOffsetMs` ms, đạt ≤ 40 ms / cảnh báo > 40 ms) |
| `src/features/admin/consent.ts`, `src/app/api/admin/lessons/import/route.ts`, `src/features/admin/components/real-audio-import-form.tsx` | Form "Từ bản thu thật" chỉ nhận `audio` WAV + `consent` | Thêm validation magic bytes cho video (MP4/MOV/WebM/MKV ≤ 50 MB), cho phép tải `video` kèm `audio` hoặc chỉ `video` (tự tách audio), truyền `--video` sang CLI `lesson import` |
| `src/features/admin/data.ts`, `src/app/admin/lessons/[slug]/audio/page.tsx`, `src/app/admin/lessons/[slug]/preview/page.tsx` | Truyền `audioUrl` vào `LessonPlayer` | Truyền thêm `videoUrl` (local `/admin/lessons/[slug]/audio/file/video.mp4?v=...` hoặc DB `lessonMediaUrl(media.video)`) |
| `src/features/player/data.ts`, `src/features/player/controls.ts`, `src/features/player/components/lesson-player.tsx` | `LessonPlayer` dùng `<audio>` và `PlayerLesson` chỉ có `audioUrl` | Thêm `videoUrl?: string \| null` vào `PlayerLesson`; khi có `videoUrl` dùng `<video playsInline disablePictureInPicture controlsList="nodownload nofullscreen">` làm phần tử media chính duy nhất + nút **Ẩn video / Hiện video** (lưu `localStorage`, giữ nguyên vị trí phát không ngắt tiếng) |
| `.gitignore` | Đã ignore `content/lessons/*/audio/*.wav` | Thêm `content/lessons/*/audio/source-video.*` để không commit file video gốc chưa chuẩn hóa |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Dùng 1 thẻ `<video>` (đã mux `audio.m4a`) hay 2 thẻ `<video>` + `<audio>` đồng bộ bằng JS? | **1 thẻ `<video>` duy nhất đã mux `audio.m4a`** trong `video.mp4` (còn `audio.m4a` vẫn giữ riêng trong gói cho vocab/shadowing). Trình duyệt đồng bộ audio/video ở tầng giải mã phần cứng, không bao giờ lệch khi đổi tốc độ `playbackRate`, lặp câu, tua hay chạy trên iOS Safari. | Tự quyết định (theo yêu cầu tự động) |
| 2 | Khi người học bấm **Ẩn video**, có đổi sang `<audio>` hay giữ `<video>` ẩn? | **Giữ nguyên phần tử `<video>` đang phát và thu gọn khung hiển thị về 0 (`h-0 w-0 overflow-hidden opacity-0 pointer-events-none`, `aria-hidden="true"`)**. Chuyển đổi tức thì 0 ms, không khựng tiếng, không cần tải lại file hay re-seek `currentTime`, mọi nút lặp/tốc độ/phụ đề tiếp tục hoạt động liên tục. | Tự quyết định (theo yêu cầu tự động) |
| 3 | Khi admin tải video trong luồng "Từ bản thu thật", có bắt buộc tải WAV riêng không? | **Không bắt buộc WAV nếu đã tải video**: admin có thể tải cả WAV + video (dùng WAV chất lượng cao làm nguồn audio, mux vào video), HOẶC chỉ tải mỗi file video (hệ thống tự tách audio từ video bằng `ffmpeg` rồi khử ồn, chuẩn hóa `-16 LUFS` và căn thời gian). | Tự quyết định (khớp User journey Admin mục 2) |
| 4 | Lưu `video.mp4` ở đâu trong thư mục bài local? | `content/lessons/<slug>/audio/video.mp4` (cùng thư mục với `audio.m4a` và `transcript.json`) để thao tác thay thư mục nguyên tử (`temp.rename(target)`) trong `import_recorded_audio` bảo toàn tính nhất quán giữa `audio.m4a`, `video.mp4` và `transcript.json`. | Tự quyết định (nhất quán với `import_workflow.py`) |
| 5 | Cách đo và kiểm soát độ lệch audio/video ≤ 40 ms? | Transcode `video.mp4` dùng `libx264` + `yuv420p` + mux `audio.m4a` (`-map 0:v:0 -map 1:a:0 -c:a copy -shortest -movflags +faststart`), sau đó `ffprobe -show_streams -of json` đọc `start_time` của stream video & audio, tính `avOffsetMs = abs(round((v_start - a_start) * 1000))`. Nếu `> 40` ms thì ghi cảnh báo `code: "av_sync"` vào `warnings` để admin thấy rõ trên Tab Audio và yêu cầu xác nhận khi duyệt. | Tự quyết định |

## 4. Phạm vi

**Trong phạm vi:**

- Pipeline Python (`ffmpeg.py`, `import_workflow.py`, `cli.py`, `package.py`):
  - Tách audio từ video (`extract_audio_from_video`) khi chỉ nhập video.
  - Chuyển mã video H.264 (`libx264`, `yuv420p`), tối đa 720p (`min(1280,iw) × min(720,ih)` giữ tỉ lệ, chia hết cho 2), mux audio đã chuẩn hóa `-16 LUFS`, `+faststart`.
  - Đo thông số video bằng `ffprobe` (`codec`, `width`, `height`, `durationMs`, `avOffsetMs`) và lưu vào `transcript.json["video"]`; thêm cảnh báo `av_sync` nếu `avOffsetMs > 40`.
  - CLI `lesson import [audio.wav] [--video video.mp4] [--script ...] [--slug ...] [--consent ...] [--provider ...]`.
  - Đóng gói `package.py`: điền `media.video = "video.mp4"` khi có `audio/video.mp4` hợp lệ.
- Lưu trữ & Đưa lên DB:
  - `uploadLessonDraft`, `uploadDraft` action và `db/scripts/lesson-publish.mjs`: upload `video.mp4` lên kho `lessons/<slug>/v<N>/video.mp4` và ghi vào `lesson_content.media.video`.
  - `resolveAudioFile`: phục vụ `video.mp4` (`video/mp4`, hỗ trợ Range 206) cho admin preview local.
- Giao diện Admin:
  - `/admin/lessons/new` (`RealAudioImportForm`) + `POST /api/admin/lessons/import`: thêm ô tải video (MP4/MOV/WebM/MKV ≤ 50 MB, kiểm magic bytes), cho phép chỉ tải video hoặc tải cùng WAV.
  - Tab `/admin/lessons/[slug]/audio` & `/admin/lessons/[slug]/preview`: phát video chạy chung phụ đề trong `LessonPlayer`; `AudioReport` hiển thị thông số video (H.264, độ phân giải, độ lệch A/V ms, trạng thái đạt ≤ 40 ms / cảnh báo).
- Giao diện Người học:
  - `getLearnLesson` đọc `media.video` → `videoUrl`.
  - `LessonPlayer`: hiển thị khung video 16:9 gọn phía trên phụ đề khi bài có `videoUrl`; dùng `playsInline` + `disablePictureInPicture` + `controlsList="nodownload nofullscreen"` để không tự bật toàn màn hình trên điện thoại; nút **Ẩn video** / **Hiện video** (có icon + chữ, lưu `localStorage`, giữ nguyên vị trí phát); chữ chạy, lặp câu, lặp A–B, đổi tốc độ, tua, phím tắt hoạt động y hệt audio.

**Ngoài phạm vi:**

- Video dựng tự động từ timestamp (Remotion / waveform animation) cho bài TTS — chỉ phục vụ video thu thật.
- Tự quay video trực tiếp trên trình duyệt (MediaRecorder camera).
- Streaming thích ứng HLS/DASH (`.m3u8`) — MVP dùng MP4 H.264 `+faststart` với HTTP Range.
- Nâng giới hạn file vượt 50 MB trên kho `lessons` (video 2 phút 720p H.264 CRF 24 chỉ ~8–15 MB).

**Anti-goal:** Video và audio chạy lệch miệng (> 40 ms) hoặc bị khựng/mất vị trí khi bấm "Ẩn video" / đổi tốc độ / lặp câu; hoặc trên iOS/Android điện thoại trình duyệt tự bật trình phát toàn màn hình che mất khung phụ đề và nút điều khiển shadowing.

## 5. Giải pháp

Mở rộng trực tiếp luồng **Từ bản thu thật** (E01-US06) và trình phát chung `LessonPlayer` (E03-US02) mà không đổi DB schema hay JSON Schema (vì cả hai đã thiết kế sẵn `media.video`).

Ở tầng pipeline Python, `import_recorded_audio` nhận thêm `video_path: Path | None`. Nếu chỉ có `video_path` (không có `audio_path`), `extract_audio_from_video` trích audio PCM mono 24 kHz từ video trước khi đi vào bước `denoise_and_normalize` → `encode_m4a` → `aligner.align` quen thuộc. Sau khi có `audio.m4a`, `transcode_video_h264_720p` chuyển mã luồng hình ảnh sang H.264 (`libx264`, `-pix_fmt yuv420p`, scale tối đa 1280×720 giữ tỉ lệ) và mux trực tiếp `audio.m4a` vào `video.mp4` với `-movflags +faststart`. `probe_video_meta` kiểm tra bằng `ffprobe` để xác nhận codec `h264`, kích thước `≤ 720p`, và tính `avOffsetMs`. Thông tin này được ghi vào `transcript.json["video"]` và đi qua `package.py` → `uploadLessonDraft` → `lesson_content.media.video`.

Ở tầng giao diện, `LessonPlayer` nâng cấp ref nội bộ từ `HTMLAudioElement` sang `HTMLMediaElement`. Khi `lesson.videoUrl` tồn tại, component render duy nhất một thẻ `<video src={lesson.videoUrl} playsInline disablePictureInPicture controlsList="nodownload nofullscreen">` — mọi bộ điều khiển tốc độ, tua, lặp câu, lặp A–B, phụ đề rAF và phím tắt dùng chung một phần tử media nên đồng bộ tuyệt đối. Nút **Ẩn video / Hiện video** trên thanh công cụ cho phép ẩn khung hình mà không unmount `<video>`, lưu lựa chọn vào `localStorage` (`noidi.player.hideVideo`).

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Render song song `<audio>` và `<video muted>` rồi sync `currentTime` bằng JS | Dễ lệch > 40 ms trên iOS Safari, khi đổi tốc độ `playbackRate`, hoặc khi mạng chậm buffer khác nhau |
| Đổi qua lại giữa `<video>` và `<audio>` khi bấm Ẩn/Hiện video | Làm ngắt tiếng, phải tải lại stream và seek lại `currentTime`, kém mượt khi shadowing |
| Cho phép upload video không qua transcode H.264/720p | Video quay từ điện thoại (HEVC/4K/MOV) không phát được trên mọi trình duyệt và quá nặng |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - DB schema & `lesson.schema.json`: giữ nguyên (đã có `lesson_content.media.video` và `Media.video: string | null`).
  - `transcript.json`: thêm trường tùy chọn `video?: { file: "video.mp4", codec: string, width: number, height: number, durationMs: number, avOffsetMs: number }`.
  - `.gitignore`: thêm `content/lessons/*/audio/source-video.*`.
- **API / server:**
  - `POST /api/admin/lessons/import`: nhận thêm `video` (tùy chọn, kiểm magic bytes MP4/MOV/WebM/MKV và ≤ 50 MB); bắt buộc có ít nhất 1 trong 2: `audio` (WAV) hoặc `video`. Lưu `source-video.<ext>` vào `audio/` và truyền `--video` vào CLI `lesson import`.
  - `GET /admin/lessons/[slug]/audio/file/[name]`: mở rộng `resolveAudioFile` chấp nhận `video.mp4` (`Content-Type: video/mp4`, Range 206).
  - `uploadLessonDraft` + `uploadDraft` + `db/scripts/lesson-publish.mjs`: upload kèm `video.mp4` khi `lesson.media.video` khác `null`.
  - `getLearnLesson` & `getPreviewLesson`: trả thêm `videoUrl: string | null`.
- **UI:**
  - **Admin `/admin/lessons/new` (tab Từ bản thu thật):** thêm ô tải file Video (MP4/MOV/WebM, tối đa 50 MB), ghi chú "Có thể tải kèm WAV chất lượng cao hoặc chỉ tải video để hệ thống tự tách audio".
  - **Admin `/admin/lessons/[slug]/audio`:** `LessonPlayer` hiển thị video chạy khớp chữ + nút Ẩn/Hiện video; `AudioReport` hiển thị thêm thông số Video (codec, độ phân giải, độ lệch A/V `X ms`, badge đạt `≤ 40 ms` hoặc cảnh báo `> 40 ms`).
  - **Người học `/lesson/[slug]/learn` (và Admin `/admin/lessons/[slug]/preview`):** khi bài có `videoUrl`, khung video bo góc `rounded-2xl bg-ink` tỉ lệ `aspect-video` (tối đa chiều cao gọn để vẫn thấy phụ đề trên màn hình 375 px) hiển thị ngay trong `LessonPlayer` phía trên phụ đề, kèm nút **Ẩn video** / **Hiện video** trên thanh công cụ. Các chế độ học (Nghe 3 lượt, Bài test, Shadowing) không đổi.
- **Dịch vụ ngoài, biến môi trường:**
  - Dùng `ffmpeg` / `ffprobe` (libx264) đã có sẵn trên máy local và CI. Không thêm biến môi trường hay thư viện npm/Python mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Video H.264, tối đa 720p; audio và video lệch nhau không quá 40 ms | `transcode_video_h264_720p` dùng `libx264`, `yuv420p`, `scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`, mux `audio.m4a` (`+faststart`); `probe_video_meta` đo codec, width, height, `avOffsetMs` và cảnh báo nếu `> 40` ms | pytest (`test_video_import.py`) tạo video thật 1080p bằng `ffmpeg` testsrc, chạy `import_recorded_audio`, xác minh `codec == "h264"`, `height <= 720`, `width <= 1280`, `avOffsetMs <= 40` |
| Chữ chạy, lặp câu, đổi tốc độ hoạt động với video như với audio | `LessonPlayer` dùng chung `HTMLMediaElement` ref cho `<video>` và `<audio>`; mọi tính năng rAF captions, `playbackRate` + `preservesPitch`, lặp câu, lặp A–B, tua, phím tắt giữ nguyên logic | Vitest (`lesson-player.test.tsx` / `controls.test.ts`) + Playwright kiểm tra đổi tốc độ, lặp câu, tua trên bài có video |
| Có nút ẩn video để học chỉ bằng tai | Nút **Ẩn video** / **Hiện video** (icon `VideoOff`/`Video`, `aria-pressed`, `min-h-11`), ẩn khung hình mà không ngắt `<video>`, lưu `localStorage` | Vitest kiểm tra toggle ẩn/hiện & lưu trạng thái + Playwright kiểm tra bấm "Ẩn video" ẩn khung video và chuyển nhãn thành "Hiện video" |
| Trên điện thoại, video không tự bật toàn màn hình | Thẻ `<video>` có `playsInline`, `disablePictureInPicture`, `controlsList="nodownload nofullscreen"`, không bật `controls` native | Vitest & Playwright (viewport 375 px) kiểm tra thuộc tính `playsinline` tồn tại và `controls` không tồn tại trên `<video>` |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client (người học thường / chưa đăng nhập) tự gọi `POST /api/admin/lessons/import` kèm file video | Trả 401/403 trước khi đọc body hay ghi đĩa | Vitest test route `import/route.test.ts` |
| Upload file video giả mạo (file thực thi/HTML đổi đuôi `.mp4`, tên chứa `../`, hoặc vượt 50 MB) | `validateVideoFile` từ chối 400 dựa trên magic bytes (`ftyp` cho MP4/MOV, `1A 45 DF A3` cho WebM/MKV) và kích thước; tên file lưu cố định `source-video.<ext>` | Vitest test `validateVideoFile` và `import/route.test.ts` |
| Thiếu cờ `NOIDI_ADMIN_PIPELINE=1` | Cổng đóng (403 trên API import, ẩn form ghi ở admin) | Vitest test `import/route.test.ts` |
| Bài có `media.video = "video.mp4"` nhưng file `audio/video.mp4` bị xóa hoặc không phải file hợp lệ khi đóng gói/đưa lên | `package.py` và `uploadLessonDraft` từ chối đóng gói/đưa lên với lỗi rõ ràng, không tạo bản ghi DB trỏ tới video 404 | pytest test `build_lesson` + Vitest test `uploadLessonDraft` |
| Người dùng bấm "Ẩn video" rồi tải lại trang, hoặc trên bài không có video | Bài có video nhớ trạng thái ẩn/hiện qua `localStorage`; bài không có video không hiện nút "Ẩn video" và vẫn dùng `<audio>` như cũ | Vitest & Playwright kiểm tra cả bài có video và bài chỉ có audio |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| File video 1080p dài chuyển mã tốn thời gian trên máy yếu | Dùng `-preset veryfast -crf 24` cho `libx264` (chất lượng tốt cho khẩu hình 720p, tốc độ nhanh gấp 3–4× `medium`, dung lượng nhỏ ~10 MB / 2 phút) và chạy nền qua `startImportRun` + `RunPoller` |
| Một số môi trường `ffmpeg` thiếu `libx264` | Kiểm tra trước trên máy local/CI (`ffmpeg -encoders \| grep libx264`); thông báo lỗi rõ ràng nếu thiếu encoder |
| Trình duyệt ẩn `<video>` bằng `display: none` có thể tối ưu quá mức ở một số mobile browser | Dùng khung thu gọn `h-0 w-0 overflow-hidden opacity-0 pointer-events-none` (không dùng `display: none`), giữ `audio` trong `<video>` phát liên tục không khựng |

## 10. Chia bước lớn

1. **Pipeline Python (ffmpeg + import + package):** bổ sung `extract_audio_from_video`, `transcode_video_h264_720p`, `probe_video_meta` trong `ffmpeg.py`; mở rộng `import_workflow.py` và `cli.py` hỗ trợ `--video` (kèm hoặc không kèm WAV); mở rộng `package.py` xuất `media.video`; viết pytest thật với `ffmpeg` testsrc kiểm H.264, ≤ 720p, lệch ≤ 40 ms.
2. **Server & Storage Admin (Next.js + CLI publish):** cập nhật `.gitignore`, `consent.ts` (`validateVideoFile`), `import/route.ts`, `audio-files.ts`, `audio-state.ts`, `publish.ts`, `actions.ts`, `db/scripts/lesson-publish.mjs`, `admin/data.ts`, `player/data.ts`, `player/controls.ts` + unit tests.
3. **UI Admin & Trình phát người học:** cập nhật `RealAudioImportForm` (tải video tùy chọn / chỉ tải video), `AudioReport` (hiển thị codec, độ phân giải, độ lệch A/V ms), `AudioPage` & `PreviewPage` (truyền `videoUrl`), `LessonPlayer` (`<video playsInline>` + nút Ẩn/Hiện video + đồng bộ đầy đủ) + copy tiếng Việt trong `src/content/admin.ts` và `src/content/player.ts`.
4. **Xác minh & kiểm tra UI:** chạy `node scripts/agents/verify.mjs` (`lint`, `typecheck`, `test`, `schema`, `pipeline`, `build`) và kiểm tra UI bằng Playwright (375 / 768 / 1280 px) cho Admin import/audio/preview và trình phát người học (mobile `playsInline`, nút Ẩn video).

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính cho cả Admin và Người học
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có sẵn (`ffmpeg`/`ffprobe`)
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
