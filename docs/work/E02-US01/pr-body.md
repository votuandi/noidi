## E02-US01 · Onboarding và bài xếp trình độ

Story: [E02-US01](https://github.com/votuandi/noidi/blob/story/e02-us01-onboarding-va-bai-xep-trinh-do/docs/plan/stories/E02-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e02-us01-onboarding-va-bai-xep-trinh-do/docs/work/E02-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e02-us01-onboarding-va-bai-xep-trinh-do/docs/work/E02-US01/cooking.md)

### Tóm tắt

Hoàn thiện luồng onboarding 5 bước (`/onboarding`) cùng bài kiểm tra xếp trình độ nghe thích ứng (tối đa 6 đoạn A2 → B2+, dừng sớm khi sai 2 đoạn liên tiếp) và ước lượng trình độ nói (3 câu đọc to, bỏ qua được), tự động lưu trình độ/mục tiêu vào `public.profile` và gợi ý bài học đầu tiên. Bổ sung giao diện quản trị `/admin/placement` và khối đánh dấu đoạn xếp trình độ trên `/admin/lessons/system/[slug]` cho admin, đồng thời thêm thẻ **Trình độ và mục tiêu** (mặc định B1) trong `/settings` và thẻ mời onboarding trên `/library`.

### Tiêu chí chấp nhận

- [x] AC 1 — Bài kiểm tra có 6 đoạn A2 → B2+ do admin chọn; dừng sớm khi sai 2 đoạn liên tiếp (`scoring.test.ts`, `routes.test.ts`, `e02-us01-onboarding.spec.ts`).
- [x] AC 2 — Trình độ nghe tính từ độ chính xác chép chính tả và câu hỏi ở server; lưu vào `profile` (`scoring.test.ts`, `25_placement_onboarding.test.sql`, `routes.test.ts`).
- [x] AC 3 — Người học sửa được trình độ và mục tiêu trong Cài đặt bất kỳ lúc nào (`actions.test.ts`, `e02-us01-onboarding.spec.ts`).
- [x] AC 4 — Trước khi làm onboarding, trình độ mặc định là B1 và chỉnh tay được trong Cài đặt (`profile-settings-card.tsx`, `actions.test.ts`).

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
npm run check
node scripts/agents/verify.mjs db
npx playwright test tests/e2e/e02-us01-onboarding.spec.ts
```

### Giao diện

Đã kiểm tra bằng Playwright tại 375 / 768 / 1280 px trên `/admin/placement`, `/library`, `/onboarding` (bước 1, 3, 5) và `/settings`: không tràn ngang, không lỗi console/page, ảnh chụp lưu local tại `docs/work/E02-US01/screens/` (gitignore).

### Thay đổi dữ liệu / môi trường

- Migration: có — `db/migrations/20261226190000_placement_onboarding.sql` (mở rộng `public.profile`, tạo `public.placement_item` & `public.placement_attempt` có RLS + GRANT `noidi_app`) + pgTAP `db/tests/25_placement_onboarding.test.sql` + cập nhật `src/lib/db/types.ts`.
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Bước nói ở onboarding tái sử dụng `createServerScoringAdapter()` (cần `AZURE_SPEECH_KEY` hoặc `NOIDI_SPEECH_FAKE=1`); khi dịch vụ không sẵn sàng hoặc trình duyệt không có micro, người học luôn có thể bấm **Bỏ qua bước nói** để hoàn tất onboarding.

### Trước khi merge

- [x] Đã kiểm tra giao diện 375 / 768 / 1280 px
- [x] Review đạt (vòng 2 `approved`, PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

Đạt (`approved`) ở vòng 2 (`ab881bd..18d0af2`): đã sửa toàn bộ 2 lỗi `major` (#1 `ClipPlayer` seek `startSec` khi nạp metadata, #2 `OnboardingFlow` khóa `startingRef` + hủy `MediaStream` nếu unmount) và các mục `minor`/`nit` (#4, #5, #6, #7); hoãn #3 (`profile_goal_check`) để không vỡ test nền `db/tests/02_user_data.test.sql` (tầng `placement_attempt.goal` và ứng dụng đã chặn chặt). Xem chi tiết tại `docs/work/E02-US01/review.md`.
