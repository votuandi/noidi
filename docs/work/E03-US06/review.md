---
id: E03-US06
verdict: changes-requested
round: 1
reviewer: story-reviewer
updated: 2026-12-20
---

# Review · E03-US06 · vòng 1

## Tóm tắt

Phần nền dữ liệu, bảo mật (migration `daily_activity`, `admin_commute_stats` kiểm `is_admin()`, 13 assertions pgTAP, API `POST /api/commute/activity`, lọc `l.status = 'published'`, lối vào `/library`, `LessonFlow` và ô thống kê `/admin/dashboard`) được triển khai sạch và đúng yêu cầu. Tuy nhiên, còn **3 lỗi mức major** ở `CommutePlayer` và kiểm thử: kết thúc bài cuối (đặc biệt là `clip` shadowing) không gọi `audio.pause()`, rò rỉ/race condition listener `loadedmetadata` khi bấm đổi bài liên tục, và `syncMediaSession()` bị gọi lại ~4 lần/giây theo `timeupdate` đồng thời chưa có unit test chứng minh hủy timer khoảng lặng như Trọng tâm review #4 yêu cầu. Cần sửa các mục major trước khi duyệt.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Hiển thị tên bài và điều khiển trên màn hình khóa qua Media Session API trên Android Chrome và iOS Safari | chưa đạt hoàn toàn | `src/features/commute/media-session.ts:50-110`, `media-session.test.ts`; tuy nhiên `commute-player.tsx:486-517` gọi lại `syncMediaSession` 4 lần/giây theo `positionMs` (phát hiện #3) |
| Phát tiếp khi khóa màn hình (với PWA đã cài và trình duyệt thường) | chưa đạt hoàn toàn | 1 thẻ `<audio playsInline preload="auto">` không unmount (`commute-player.tsx:534-550`), nhưng có lỗi không dừng audio ở clip cuối (#1) và race condition `loadedmetadata` (#2) |
| Tùy chọn "lặp mỗi câu 2 lần" và khoảng lặng giữa các câu để nhẩm theo | đạt (thiếu test hủy timer) | `src/features/commute/engine.ts:58-100`, `engine.test.ts`, `commute-player.tsx:669-725`; thiếu unit test hủy timer khoảng lặng theo Trọng tâm review #4 (#3) |
| Phút nghe ở chế độ này được tính vào mục tiêu ngày | đạt | `db/migrations/20261220120000_commute_listening.sql`, `db/tests/21_commute_listening.test.sql` (13/13), `src/app/api/commute/activity/route.ts` + `route.test.ts` (7/7), `src/app/admin/dashboard/page.tsx:55-65` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (`node scripts/agents/verify.mjs` ở SHA `4928029`) |
| types | đạt (`node scripts/agents/verify.mjs` ở SHA `4928029`) |
| test | đạt (`node scripts/agents/verify.mjs` + `npm run db:check` ở SHA `4928029`) |
| build | đạt (`node scripts/agents/verify.mjs` ở SHA `4928029`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/commute/components/commute-player.tsx:368-377` | Khi hết bài cuối danh sách phát (đặc biệt là `clip` câu shadowing điểm thấp), `advanceAfterTrackEnd()` chỉ gọi `setIsPlaying(false)` mà không gọi `audioRef.current?.pause()`. | Gọi `audioRef.current?.pause()` trong nhánh `else` của `advanceAfterTrackEnd()` trước `setIsPlaying(false)`. | implementer | — |
| 2 | major | `src/features/commute/components/commute-player.tsx:255-264` | Race condition & rò rỉ listener `loadedmetadata` trong `loadAndPlayTrack()`, và bỏ qua chờ `loadedmetadata` khi `needChangeSrc` là `false` nhưng `readyState < 1`. | Lưu cleanup vào `pendingMetaCleanupRef`, luôn hủy trước khi gắn mới, trong `handlePause()` và unmount; kiểm `if (audio.readyState < 1)`. | implementer | — |
| 3 | major | `src/features/commute/components/commute-player.tsx:486-517`, `commute-player.test.tsx` | `syncMediaSession()` chạy lại 4 lần/giây theo `positionMs` và thiếu unit test hủy timer khoảng lặng theo Trọng tâm review #4. | Tách sync `metadata` + `handlers` khỏi `positionState`; tách helper `createGapScheduler` trong `engine.ts` + unit test với `vi.useFakeTimers()` chứng minh hủy timer khi pause/chuyển bài/cleanup. | implementer | — |
| 4 | minor | `src/features/commute/data.ts:94-109` | Query câu shadowing điểm thấp lọc `overall < 75` trước `distinct on` và xếp theo `lesson_id` thay vì `created_at desc`. | Bọc `distinct on` trong subquery lấy lần mới nhất của mỗi câu rồi lọc `where overall < 75 order by created_at desc limit 16`. | implementer | — |
| 5 | minor | `src/app/api/commute/activity/route.ts:64-109` | 2 request đồng thời lần đầu trong ngày có thể race ở `on conflict do update`. | Gộp thành 1 câu SQL `insert ... on conflict do update` nguyên tử. | implementer | — |
| 6 | nit | `src/features/commute/media-session.ts:24-31` | Thiếu action `seekto` như nêu trong plan. | Bổ sung `seekto` qua `safeSetHandler`. | implementer | — |

Mốc diff của vòng này: `origin/main..4928029`.
