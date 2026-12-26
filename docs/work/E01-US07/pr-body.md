## E01-US07 · Video cho bài học

Story: [E01-US07](https://github.com/votuandi/noidi/blob/story/e01-us07-video-cho-bai-hoc/docs/plan/stories/E01-US07.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e01-us07-video-cho-bai-hoc/docs/work/E01-US07/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e01-us07-video-cho-bai-hoc/docs/work/E01-US07/cooking.md)

### Tóm tắt

Bổ sung hỗ trợ video người nói cho bài học thu thật (E01-US06 → E01-US07): pipeline Python tách audio từ video (khi chỉ tải video) hoặc nhận kèm WAV, chuyển mã H.264 tối đa 720p (`yuv420p`, `+faststart`) mux chung audio đã chuẩn hóa `-16 LUFS`, đo độ lệch A/V (`≤ 40 ms`) và đóng gói `media.video = "video.mp4"`. Phía Admin cho tải video trong luồng "Từ bản thu thật", báo cáo thông số video và độ lệch A/V trên tab Audio, đồng thời upload kèm `video.mp4` khi đưa lên kho `lessons`. Phía người học, `LessonPlayer` phát `<video playsInline>` không bật toàn màn hình trên điện thoại, giữ đồng bộ 100% chữ chạy/lặp câu/tốc độ và có nút **Ẩn video / Hiện video** để học chỉ bằng tai.

### Tiêu chí chấp nhận

- [x] Video H.264, tối đa 720p; audio và video lệch nhau không quá 40 ms — kiểm chứng bằng `pipeline/tests/test_video_import.py` (video 1080p thật qua `ffmpeg` → `h264`, `height <= 720`, `avOffsetMs <= 40`) và hiển thị báo cáo trên tab Audio (`AudioReport`).
- [x] Chữ chạy, lặp câu, đổi tốc độ hoạt động với video như với audio — `LessonPlayer` dùng chung `HTMLMediaElement` ref cho `<video>` và `<audio>`; kiểm chứng bằng `src/features/player/components/lesson-player.test.tsx`.
- [x] Có nút ẩn video để học chỉ bằng tai — nút **Ẩn video / Hiện video** lưu `localStorage` (`noidi.player.hideVideo`), giữ `<video>` mounted không ngắt tiếng; kiểm chứng bằng `lesson-player.test.tsx`.
- [x] Trên điện thoại, video không tự bật toàn màn hình — `<video playsInline disablePictureInPicture controlsList="nodownload nofullscreen">` không có `controls` native; kiểm chứng bằng `lesson-player.test.tsx`.

### Cách kiểm thử

```bash
node scripts/agents/verify.mjs
uv --directory pipeline run pytest tests/test_video_import.py
npx vitest run src/features/player/components/lesson-player.test.tsx
```

### Giao diện

- `/admin/lessons/new` (tab Từ bản thu thật): ô tải video (MP4/MOV/WebM/MKV ≤ 50 MB), WAV thành tùy chọn khi đã chọn video.
- `/admin/lessons/[slug]/audio`: `LessonPlayer` phát video khớp phụ đề + `AudioReport` hiển thị codec H.264, độ phân giải và độ lệch A/V (`≤ 40 ms` / cảnh báo).
- `/lesson/[slug]/learn` & `/admin/lessons/[slug]/preview`: khung video `aspect-video` gọn (375 px: `max-h-64`, ≥ 640 px: `max-h-80`), nút **Ẩn video / Hiện video** vùng chạm `min-h-11`.

### Thay đổi dữ liệu / môi trường

- Migration: Không (DB `lesson_content.media` và `lesson.schema.json` đã hỗ trợ `media.video`).
- Biến môi trường mới: Không.

### Rủi ro và việc còn lại

- Video chuyển mã bằng `libx264 -preset veryfast -crf 24` chạy nền qua `RunPoller`; máy local và CI đã có `ffmpeg`/`libx264`.

### Trước khi merge

- [x] `node scripts/agents/verify.mjs` đạt toàn bộ (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`)
- [x] Review đạt (PR đã bỏ nháp) — `verdict: approved` (vòng 1, 0 blocker, 0 major)
- [x] CI xanh (`web`, `pipeline`, `db`)

### Review

`verdict: approved` (vòng 1 — 0 blocker, 0 major, 3 minor/nit). Chi tiết tại `docs/work/E01-US07/review.md`.
