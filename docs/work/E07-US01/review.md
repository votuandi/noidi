---
id: E07-US01
verdict: approved
round: 1
reviewer: antigravity
updated: 2026-12-26
---

# Review · E07-US01 · vòng 1

## Tóm tắt

Đạt yêu cầu và đủ điều kiện phê duyệt (`approved`). Toàn bộ 5 tiêu chí chấp nhận và 5 mục **Trọng tâm review** trong `plan.md` đều được triển khai đúng, có kiểm thử đơn vị, component và e2e chứng minh; không phát hiện lỗi mức `blocker` hoặc `major`. Chỉ có 3 phát hiện mức `minor` (xử lý biên khi lọc 5 câu luyện âm yếu, kiểm soát đồng thời `lessons_done` ở mức SQL, và assertion e2e sau reload) cùng 1 `nit` nhỏ về copy/query URL — có thể cải thiện sau mà không chặn merge.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Biểu đồ theo tuần cho: phút học, điểm nghe trung bình, điểm phát âm trung bình, tỷ lệ đúng theo nhóm lỗi nghe | đạt | `src/features/progress/metrics.ts:288-524`, `src/features/progress/components/weekly-charts.tsx:1-504`, `src/features/progress/metrics.test.ts:137-232`, `src/features/progress/components/progress-dashboard.test.tsx:94-110` |
| Âm yếu tính từ `phoneme_stat` với ít nhất 10 lần xuất hiện; hiện xu hướng 4 tuần | đạt | `src/features/progress/metrics.ts:41,525-576` (`WEAK_PHONEME_MIN_ATTEMPTS = 10`, `weeklyTrend` 4 tuần, `delta4w`), `src/features/progress/metrics.test.ts:60-135`, `tests/e2e/e07-us01-progress.spec.ts:132-135` |
| Bấm một âm yếu mở bài luyện của luật tương ứng (E06-US03) và các câu có âm đó trong bài đã học | đạt | `src/features/progress/data.ts:261-425` (lọc `vn_error_rule.status = 'approved'` + ghép câu từ `speech_attempt` trong bài `published`), `src/features/progress/components/phoneme-practice-panel.tsx:59-111` (tái sử dụng `ErrorRuleTips`), `src/features/progress/data.test.ts:138-262`, `src/features/progress/components/progress-dashboard.test.tsx:112-123` |
| Dữ liệu cập nhật ngay sau mỗi bài | đạt | `src/features/progress/record.ts:54-178`, `src/app/api/speech-assess/route.ts:675-681,745-751,873-879`, `src/app/api/listening-result/route.ts:285-290`, `src/app/api/listen-pass/route.ts:55-58`, `src/app/(app)/progress/page.tsx:34-36` (đọc trực tiếp từ DB không cache tĩnh), `src/features/progress/record.test.ts:48-150` và test 3 route |
| Phần tính số liệu tách thành hàm dùng lại được cho trang admin của E07-US05 | đạt | `src/features/progress/metrics.ts:288` (`computeProgressSummary`), `src/features/progress/data.ts:240-247` (`fetchProgressSummaryWithDb(db, userId)` không gọi `withUser`), `src/features/progress/data.test.ts:111-136` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (theo `docs/work/E07-US01/implement-report.md`) |
| types | đạt (theo `docs/work/E07-US01/implement-report.md`) |
| test | đạt (theo `docs/work/E07-US01/implement-report.md`) |
| build | đạt (Playwright chạy trên production build `next start -p 8050` theo `implement-report.md`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/features/progress/data.ts:276-288` | Vòng lặp thu thập câu mẫu cho âm yếu dừng sớm khi `matches.length >= 5` *trước* khi đối chiếu với `lesson` có `status = 'published'` và `segmentId` tồn tại trong `lesson_content`. Nếu 5 bản ghi `speech_attempt` gần nhất là `shadow_passage` (không có `segmentId` khớp câu đơn) hoặc thuộc bài đã gỡ công bố, danh sách `sentences` có thể bị rỗng dù vẫn còn câu hợp lệ ở các lần thử cũ hơn. | Thu thập rộng hơn (hoặc loại `segment_id` không phải câu đơn) rồi mới cắt tối đa 5 phần tử sau bước lọc `if (!lesson || !seg) continue`. | implementer | — |
| 2 | minor | `src/features/progress/record.ts:129-149` | `recordListeningCompletion` dựa vào cờ `wasAlreadyCompleted` đọc trước đó để quyết định có cộng `daily_activity.lessons_done` hay không; trong tình huống hiếm có 2 giao dịch đồng thời cùng thấy `completed_at` là `null`, cả hai đều có thể cộng `lessons_done`. | Dùng câu lệnh nguyên tử `insert into public.lesson_progress ... on conflict (user_id, lesson_id) do update set completed_at = now() where public.lesson_progress.completed_at is null returning lesson_id` và chỉ cộng `daily_activity` khi câu lệnh trả về dòng. | implementer | — |
| 3 | minor | `tests/e2e/e07-us01-progress.spec.ts:177-185` | Bước kiểm thử "Cập nhật ngay sau khi thêm hoạt động mới" tăng `sentences_shadowed` thêm 15 và gọi `page.reload()`, nhưng chỉ assert tiêu đề `"Tiến độ học"` hiển thị chứ chưa kiểm tra giá trị mới của thẻ **Câu đã shadow** đã thay đổi trên giao diện. | Assert trực tiếp số mới của thẻ **Câu đã shadow** sau `page.reload()`. | điều phối viên | — |
| 4 | nit | `src/features/progress/components/progress-dashboard.tsx:76,150,232` | Một vài chuỗi ngắn (`"phút"`, `"đ"`, `"Xu hướng 4 tuần âm /.../"`) ghi trực tiếp trong component thay vì lấy từ `src/content/progress.ts`; đồng thời `initialPhoneme` từ `?phoneme=...` chưa chuẩn hóa qua `normalizePhonemeToIpa` và khi chọn/đóng âm chưa đồng bộ lại query URL. | Chuyển các chuỗi ngắn về `progressCopy` và cân nhắc chuẩn hóa `initialPhoneme` bằng `normalizePhonemeToIpa`. | implementer | — |

Mốc diff của vòng này: `b4f5d9f..d7388b4`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/progress` (tổng quan, 3 âm yếu, 3 nhóm lỗi nghe, 4 biểu đồ 8 tuần, ngăn luyện âm `/s/`) | đạt | đạt | đạt | Theo `implement-report.md` và `tests/e2e/e07-us01-progress.spec.ts`: không tràn ngang (`scrollWidth - innerWidth <= 1`), 0 lỗi console/page, `AppNav` dùng nhãn ngắn trên `< sm`, vùng chạm `min-h-11` (≥ 44 px), tôn trọng `useReducedMotion`. |
