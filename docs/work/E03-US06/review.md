---
id: E03-US06
verdict: approved
round: 2
reviewer: story-reviewer
updated: 2026-12-25
---

# Review · E03-US06 · vòng 2

## Tóm tắt

Ba lỗi major và ba lỗi minor/nit của vòng 1 đã được sửa đúng, cùng với lỗi "tua trong khoảng lặng làm audio im". Mọi bước xác minh đạt (build phải chạy lại một lần). Không còn blocker hay major; còn 3 minor và 1 nit (#7–#10). Hai AC về màn hình khóa cần thiết bị thật, chưa được kiểm, người dùng cần tự thử trước khi coi story là hoàn tất.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Hiển thị tên bài và điều khiển trên màn hình khóa qua Media Session API trên Android Chrome và iOS Safari | không kiểm được (thiết bị thật) | Phần code đã đối chiếu: `media-session.ts`, `media-session.test.ts` (gồm `seekto` và cập nhật vị trí không đặt lại handler), `commute-player.tsx:560-600`. Chưa thử trên Android Chrome / iOS Safari. Xem thêm #8 |
| Phát tiếp khi khóa màn hình (với PWA đã cài và trình duyệt thường) | không kiểm được (thiết bị thật) | Phần code: một thẻ `<audio playsInline>` không unmount; #1 và #2 đã sửa. Chưa thử khóa màn hình (kể cả hành vi `setTimeout` của khoảng lặng khi màn hình khóa) |
| Tùy chọn "lặp mỗi câu 2 lần" và khoảng lặng giữa các câu để nhẩm theo | đạt | `engine.ts`, `engine.test.ts` (engine và `createGapScheduler` với fake timers); nối dây hủy timer trong component kiểm bằng đọc code |
| Phút nghe ở chế độ này được tính vào mục tiêu ngày | đạt | `route.ts:64-95`; chạy thật câu upsert trên Postgres local bằng `noidi_app` trong transaction rollback: 40 → 70 → 190 giây cho 0/1/3 phút, 14380 + 120 dừng ở 14400 (246/240), gửi thêm không đổi; `route.test.ts`; `db` đạt |

## Lệnh xác minh

`node scripts/agents/verify.mjs` ở SHA `32182ba`.

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt |
| types | đạt |
| test | đạt |
| schema, seed, skills, pipeline, db | đạt |
| build | đạt ở lần chạy lại. Lần đầu dừng với `SecurityFatalError` (Next.js khuyến nghị nâng cấp vì lỗ hổng bảo mật đã biết); không chạy lệnh nâng cấp |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `commute-player.tsx:423-434` | Hết bài cuối không gọi `audio.pause()`. | Gọi `pause()`. | implementer | đã sửa (`:430`) |
| 2 | major | `commute-player.tsx:228-284` | Race/rò rỉ listener `loadedmetadata`. | `pendingMetaCleanupRef`. | implementer | đã sửa (hủy ở `:235`, `:335`, `:425`, `:553`; kiểm `readyState < 1` ở `:270`). Còn một kẽ hở ở nút Phát, xem #7 |
| 3 | major | `commute-player.tsx:560-600`, `engine.ts:118` | Sync Media Session 4 lần/giây; thiếu test hủy timer. | Tách sync; `createGapScheduler` + test. | implementer | đã sửa (hệ quả phụ: #8) |
| 4 | minor | `data.ts:99-117` | Lọc `< 75` trước `distinct on`, sai thứ tự. | Subquery. | implementer | đã sửa (SQL chạy được trên DB local; không có test tự động cho truy vấn) |
| 5 | minor | `route.ts:64-95` | Race ở lần ghi đầu trong ngày. | Một câu upsert nguyên tử. | implementer | đã sửa (tham số ép `::integer`, đã chạy thật; test: xem #9) |
| 6 | nit | `media-session.ts:36,88-99` | Thiếu `seekto`. | Bổ sung. | implementer | đã sửa |
| — | — | `commute-player.tsx:364-419` | (Ngoài bảng cũ) Tua trong khoảng lặng hủy timer, audio im trong khi UI báo đang phát. | `resumeAfterGapSeek`. | implementer | đã sửa (kiểm bằng đọc code; chưa có test tự động) |
| 7 | minor | `commute-player.tsx:304-330` | `handlePlay` không hủy `onMeta` đang chờ. Khi đang tạm dừng, bấm chuyển bài (`autoPlay = false`) rồi bấm Phát trước khi có metadata, `onMeta` sẽ chạy sau và gọi `audio.pause()`, nuốt lệnh Phát. Lỗi này đã có từ vòng 1 với đường đổi `src`, không phải hồi quy mới. | Gọi `clearPendingMeta()` trong `handlePlay`. Nhánh clip đã tự đặt `currentTime` nên không cần listener cũ. | điều phối viên | đã sửa sau duyệt (điều phối viên, chưa review lại) |
| 8 | minor | `commute-player.tsx:477-501,590-600` | Hồi quy từ bản sửa #3: `positionState` không còn được cập nhật sau các lần nhảy do chương trình (lặp câu, hết khoảng lặng), và `playbackState` vẫn là "playing" trong khoảng lặng. Thanh tiến độ trên màn hình khóa sẽ lệch dần so với audio. Không ảnh hưởng điều khiển hay tên bài. | Thêm `onSeeked={() => setPositionSyncNonce((n) => n + 1)}` vào `<audio>`. Phần trôi trong khoảng lặng tự khớp lại ở lần `seeked` kế tiếp. | điều phối viên | đã sửa sau duyệt (điều phối viên, chưa review lại) |
| 9 | minor | `route.test.ts:71-129` | Trần 14400 giây chuyển vào SQL; test cũ về hành vi chạm trần bị bỏ, test mới chỉ kiểm chuỗi SQL và tham số vì `db.one` bị mock. Hành vi hiện đúng (đã chạy tay) nhưng không còn test nào bảo vệ. | Thêm vào `db/tests/21_commute_listening.test.sql` một ca upsert chạm trần (14380 + 120 → 14400, gửi tiếp không đổi). | implementer | hoãn |
| 10 | nit | `commute-player.tsx:427-432` | Sau khi dừng ở clip cuối (nhờ sửa #1), `repeatCountRef` vẫn là 1; bấm Phát lại thì clip đó không được lặp 2 lần. | Đặt `repeatCountRef.current = 0` trong nhánh `else`. | điều phối viên | đã sửa sau duyệt (điều phối viên, chưa review lại) |

Mốc diff của vòng này: `4928029..32182ba`.

## Kiểm tra UI

Không chạy Playwright ở vòng này (diff không đổi markup hay style; chỉ đổi logic trình phát). Các hành vi #7, #8, #10 suy ra từ đọc code, chưa tái hiện trên trình duyệt.
