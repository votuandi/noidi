---
id: E02-US01
verdict: approved
round: 2
reviewer: antigravity
updated: 2026-12-27
---

# Review · E02-US01 · vòng 2

## Tóm tắt

Cả 2 lỗi mức `major` (#1 ở `ClipPlayer`, #2 ở `OnboardingFlow`) cùng các mục `minor`/`nit` (#4, #5, #6, #7) đã được sửa đúng hướng, gọn gàng, không gây hồi quy và không nới lỏng test. Với mục #3 (`profile_goal_check`), đã kiểm chứng `db/tests/02_user_data.test.sql:9,35-36,40` ghi giá trị `'ban-dau'`/`'da-sua'` vào `public.profile.goal` nên đồng ý hoãn constraint ở bảng `profile` (tầng `placement_attempt.goal` và các route/action của E02-US01 vẫn kiểm tra chặt 4 mục tiêu hợp lệ). Lệnh `node scripts/agents/verify.mjs lint types test` đều đạt. Đủ điều kiện `approved`.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Bài kiểm tra có 6 đoạn A2 → B2 do admin chọn; dừng sớm khi sai 2 đoạn liên tiếp. | đạt | `src/features/placement/config.ts:1`, `src/features/placement/scoring.ts:74-79`, `src/app/api/placement/answer/route.ts:138-150`, `src/features/placement/scoring.test.ts:72-86`, `src/app/api/placement/routes.test.ts:192-270`, `tests/e2e/e02-us01-onboarding.spec.ts:74-154` |
| Trình độ nghe tính từ độ chính xác chép chính tả và câu hỏi; lưu vào `profile`. | đạt | `src/features/placement/scoring.ts:49-103`, `src/app/api/placement/complete/route.ts:130-195`, `src/features/placement/scoring.test.ts:30-119`, `src/app/api/placement/routes.test.ts:327-368` |
| Người học sửa được trình độ và mục tiêu trong Cài đặt bất kỳ lúc nào. | đạt | `src/app/(app)/settings/actions.ts:91-142`, `src/app/(app)/settings/profile-settings-card.tsx:17-152`, `src/app/(app)/settings/actions.test.ts:55-105`, `tests/e2e/e02-us01-onboarding.spec.ts:164-179` |
| Trước khi story này xong, trình độ mặc định là B1 và chỉnh tay trong Cài đặt. | đạt | `src/features/placement/config.ts:7` (`DEFAULT_LEVEL = "B1"`), `src/app/(app)/settings/page.tsx:73-79`, `src/app/(app)/settings/actions.test.ts:55-57` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT (`node scripts/agents/verify.mjs lint types test`) |
| types | ĐẠT (`node scripts/agents/verify.mjs lint types test`) |
| test | ĐẠT (`node scripts/agents/verify.mjs lint types test`) |
| build | Chưa chạy lại trong vòng review (theo `implement-report.md`: đã ĐẠT cùng `db` và Playwright E2E) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/placement/components/clip-player.tsx:56-90` | Gán `audio.currentTime = startSec` trước `audio.play()` khi `<audio preload="metadata">` chưa kịp tải metadata (hoặc trên mobile/Safari bỏ qua preload) sẽ bị bỏ qua hoặc reset về `0`. Với các đoạn có `startMs > 0` (từ `s2` trở đi), trình phát sẽ chạy từ `0:00` đến `endSec`, làm lộ các câu trước và hiển thị thời gian `0:00` sai lệch. | Bổ sung `onLoadedMetadata` để seek về `startSec`, và sau `await audio.play()` (cũng như trong `handleTimeUpdate`) nếu `audio.currentTime < startSec - 0.1` thì seek lại về `startSec`. | implementer | đã sửa |
| 2 | major | `src/features/placement/components/onboarding-flow.tsx:261-269` | `handleToggleRecording` gọi `await rec.start()` (đợi `getUserMedia`) nhưng không khóa nút (`busy`) trong lúc chờ và không kiểm tra trạng thái unmount. Nếu người dùng bấm nhanh 2 lần, instance `WavRecorder` đầu bị ghi đè khỏi `recorderRef.current` và `MediaStream` không bao giờ được đóng; tương tự nếu rời trang trong lúc `getUserMedia` đang chờ thì `cleanup` chạy trước khi `stream` được gán. | Khóa nút bằng `busy` (hoặc `startingRef`) trong lúc `rec.start()` đang chạy, và kiểm tra `mountedRef` sau `await rec.start()` để gọi `rec.cancel()` ngay nếu component đã unmount. | implementer | đã sửa |
| 3 | minor | `db/migrations/20261226190000_placement_onboarding.sql:1-4` | Migration thiếu constraint `profile_goal_check` cho `public.profile.goal` dù `cooking.md` (mục 4) và `implement-report.md` đều ghi có. Tầng ứng dụng đã validate, nhưng tầng DB vẫn cho phép ghi giá trị `goal` ngoài enum. | Bổ sung `alter table public.profile drop constraint if exists profile_goal_check, add constraint profile_goal_check check (goal is null or goal in ('meetings_work', 'presentations', 'daily_conversation', 'news'));` và thêm ca test trong `db/tests/25_placement_onboarding.test.sql`. | implementer | hoãn (đã kiểm chứng `db/tests/02_user_data.test.sql:9,35-40` dùng `'ban-dau'`/`'da-sua'`; giữ nguyên để không vỡ test nền, `placement_attempt.goal` và tầng ứng dụng đã chặn chặt) |
| 4 | minor | `src/app/api/placement/complete/route.ts:105-190`, `src/app/api/placement/speak/route.ts:224-243` | `/api/placement/complete` không dùng `for update` và không kiểm tra `attempt.completed_at !== null` (không nhất quán với `/answer` và `/speak`), cho phép gọi chốt lại nhiều lần cùng một `attemptId`. Ở `/api/placement/speak`, câu `update` cuối không kèm `and completed_at is null` nên request chấm phát âm đang bay có thể ghi đè `speaking_results` sau khi người dùng đã bấm bỏ qua và chốt phiên. | Kiểm tra `attempt.completed_at !== null` (trả 400 hoặc xử lý idempotent) trong transaction `for update` ở `/complete`; thêm `and completed_at is null` khi cập nhật `speaking_results` ở `/speak`. | implementer | đã sửa |
| 5 | minor | `src/features/admin/components/placement-overview.tsx:131-162` | Trên mỗi thẻ band đã gắn ở `/admin/placement`, tiêu đề bài học bị lặp 2 lần cùng trỏ về `/admin/lessons/system/<slug>` (link ở đầu thẻ và nút `ButtonLink` dài ở cuối thẻ, thấy rõ ở ảnh `admin-placement-1280.png`). | Đổi nhãn nút cuối thẻ thành `"Sửa đoạn"` (hoặc bỏ nút thừa vì tiêu đề phía trên đã là link tới trang bài). | implementer | đã sửa |
| 6 | minor | `src/features/admin/components/placement-marker.tsx:148-156` | Nút gỡ chip band dùng `size-6` (24×24 px), nhỏ hơn vùng chạm tối thiểu 44 px theo checklist A11y. | Tăng vùng chạm của nút gỡ lên tối thiểu 44×44 px (`min-h-11 min-w-11` hoặc mở rộng vùng bấm tương đương). | implementer | đã sửa |
| 7 | nit | `src/app/(app)/settings/page.tsx:29-39` | Truy vấn thêm cột `onboarding_completed_at` từ `public.profile` nhưng không sử dụng trong `SettingsContent`. | Bỏ `onboarding_completed_at` khỏi câu `select` nếu chưa cần hiển thị. | implementer | đã sửa |

Mốc diff của vòng này: `ab881bd..18d0af2` (vòng 1: `584bfa1..ab881bd`).

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/placement` | ĐẠT | ĐẠT | ĐẠT | Không tràn ngang; ghi nhận mục #5 lặp nút tiêu đề bài trên thẻ band |
| `/library` (thẻ mời onboarding) | ĐẠT | ĐẠT | ĐẠT | Bố cục gọn, rõ ràng |
| `/onboarding` (bước 1, 3, 5) | ĐẠT | ĐẠT | ĐẠT | Thanh tiến độ, form nghe và thẻ kết quả cân đối ở cả 375 px |
| `/settings` (Trình độ & mục tiêu) | ĐẠT | ĐẠT | ĐẠT | Các nút chọn CEFR và mục tiêu rõ ràng, dễ bấm |
