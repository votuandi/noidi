---
id: E01-US07
verdict: approved
round: 1
reviewer: antigravity
updated: 2026-12-26
---

# Review · E01-US07 · vòng 1

## Tóm tắt

Đạt yêu cầu: toàn bộ 4 tiêu chí chấp nhận và 5 tình huống trong Trọng tâm review đều được triển khai đúng phạm vi `cooking.md`, không sửa DB schema hay `lesson.schema.json`, không thêm thư viện ngoài. Pipeline Python chuyển mã H.264 ≤ 720p kèm mux audio và đo độ lệch A/V có pytest chạy `ffmpeg` thật; phía Next.js kiểm tra phân quyền, cờ `NOIDI_ADMIN_PIPELINE`, magic bytes và hỗ trợ `<video playsInline>` kèm nút Ẩn/Hiện video giữ nguyên mạch phát. Không có phát hiện mức blocker hay major; chỉ có 3 ghi chú nhỏ mức minor/nit.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Video H.264, tối đa 720p; audio và video lệch nhau không quá 40 ms | đạt | `pipeline/src/noidi_pipeline/lesson/ffmpeg.py:127-195`, `pipeline/src/noidi_pipeline/lesson/import_workflow.py:78-121`, `pipeline/tests/test_video_import.py:72-148` |
| Chữ chạy, lặp câu, đổi tốc độ hoạt động với video như với audio | đạt | Dùng chung `HTMLMediaElement` ref trên `<video>` đã mux `audio.m4a` tại `src/features/player/components/lesson-player.tsx:37-173`, kiểm thử tại `src/features/player/components/lesson-player.test.tsx:50-117` |
| Có nút ẩn video để học chỉ bằng tai | đạt | Nút Ẩn/Hiện video + khung thu gọn giữ `<video>` mounted + lưu `localStorage` tại `src/features/player/components/lesson-player.tsx:29-34,205-220`, kiểm thử tại `src/features/player/components/lesson-player.test.tsx:76-89` |
| Trên điện thoại, video không tự bật toàn màn hình | đạt | Thuộc tính `playsInline`, `disablePictureInPicture`, `controlsList="nodownload nofullscreen"` và không bật `controls` tại `src/features/player/components/lesson-player.tsx:210-218`, kiểm thử tại `src/features/player/components/lesson-player.test.tsx:58-66` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (theo `docs/work/E01-US07/implement-report.md` / `verify.log`) |
| types | đạt (theo `docs/work/E01-US07/implement-report.md` / `verify.log`) |
| test | đạt — pytest 12 passed, Vitest admin 27 passed & player 20 passed (theo `implement-report.md`) |
| build | đạt (theo `docs/work/E01-US07/implement-report.md` / `verify.log`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/content/player.ts:20` | Chuỗi `audioOnly: "Đang ẩn video · học chỉ bằng tai"` được khai báo nhưng chưa được tham chiếu trong `lesson-player.tsx` hay file nào khác. | Xóa chuỗi thừa hoặc dùng làm thông báo trạng thái (`role="status"` / `sr-only`) khi `videoHidden` bật. | implementer | — |
| 2 | nit | `src/features/player/components/lesson-player.tsx:34` | Trong `useEffect` đọc `localStorage`, khi chưa có khóa `noidi.player.hideVideo` (`null`), `parseHideVideo(null)` trả `false` sẽ ghi đè `initialVideoHidden` nếu prop này được truyền `true` ở phía client. | Chỉ gọi `updateVideoHidden(parseHideVideo(stored))` khi `stored !== null`, hoặc giữ nguyên nếu prop chỉ dùng cho test SSR. | implementer | — |
| 3 | nit | `src/app/api/admin/lessons/import/route.ts:76-82` | Đọc toàn bộ `videoFile.arrayBuffer()` vào RAM trước khi kiểm tra giới hạn 50 MB trong `validateVideoFile`. | Kiểm tra nhanh `videoFile.size > MAX_VIDEO_BYTES` trước khi gọi `arrayBuffer()` để tránh cấp phát bộ nhớ không cần thiết với file quá lớn. | implementer | — |

Mốc diff của vòng này: `4067971..67c1760`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/lessons/new` (Từ bản thu thật) | chưa chạy trình duyệt | chưa chạy trình duyệt | chưa chạy trình duyệt | Review tĩnh theo diff: layout & token khớp `cooking.md` 6.2 (`min-h-11`, `rounded-xl`, `border-ink/20`). |
| `/admin/lessons/[slug]/audio` (`AudioReport` + `LessonPlayer`) | chưa chạy trình duyệt | chưa chạy trình duyệt | chưa chạy trình duyệt | Review tĩnh theo diff: `<dl>` hiển thị codec, độ phân giải và độ lệch A/V khớp `cooking.md` 6.3. |
| `/lesson/[slug]/learn` & `/admin/lessons/[slug]/preview` (`LessonPlayer`) | chưa chạy trình duyệt | chưa chạy trình duyệt | chưa chạy trình duyệt | Review tĩnh theo diff: `aspect-video max-h-64 sm:max-h-80`, nút pill `min-h-11`, `playsInline` không `controls` khớp `cooking.md` 6.1. |
