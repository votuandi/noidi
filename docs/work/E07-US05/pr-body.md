## E07-US05 · Admin: người học và chỉ số beta

Story: [E07-US05](https://github.com/votuandi/noidi/blob/story/e07-us05-admin-nguoi-hoc-va-chi-so-beta/docs/plan/stories/E07-US05.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e07-us05-admin-nguoi-hoc-va-chi-so-beta/docs/work/E07-US05/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e07-us05-admin-nguoi-hoc-va-chi-so-beta/docs/work/E07-US05/cooking.md)

### Tóm tắt

Bổ sung mục **Người học** (`/admin/learners`) trong Admin CMS, trang chi tiết tóm tắt tiến độ từng người (`/admin/learners/[id]`) tái sử dụng `fetchProgressSummaryWithDb` và `WeeklyCharts` của E07-US01, 3 ô chỉ số beta trên `/admin/dashboard` (Người học 7 ngày, Giữ chân ngày 7, Phút học trung bình), và luồng xóa tài khoản hộ người dùng thử xác nhận 2 bước dùng lại `deleteUserAccount` của E07-US04 kèm nhật ký kiểm toán `public.admin_account_deletion_log`.

### Tiêu chí chấp nhận

- [x] Chỉ admin; dữ liệu tổng hợp đọc ở server bằng `system()` sau `requireAdmin`, không thêm policy đọc dữ liệu người khác cho `noidi_app` — kiểm bằng `src/features/admin/learners.test.ts`, `src/app/admin/learners/[id]/actions.test.ts`, `db/tests/23_admin_account_deletion_log.test.sql`.
- [x] Không hiện nội dung tóm tắt, bản ghi giọng, hay đáp án của người học — kiểm bằng `src/features/admin/learners.test.ts` và kiểm tra UI thực tế trên `/admin/learners/[id]`.
- [x] Giữ chân ngày 7 tính theo định nghĩa trong `05-roadmap.md` (mục tiêu ≥ 30%) — kiểm bằng `src/features/admin/learners-metrics.test.ts`.
- [x] Xóa tài khoản từ admin ghi lại ai xóa, lúc nào — bảng `public.admin_account_deletion_log` + `deleteLearnerAccountAction` + `src/app/admin/learners/[id]/actions.test.ts`.

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
npm run db:check
npm run check
npm run build
```

Kiểm tra tay trên trình duyệt:
1. Đăng nhập tài khoản admin → mở `/admin/dashboard` → thấy 3 ô chỉ số beta (**Người học 7 ngày**, **Giữ chân ngày 7**, **Phút học trung bình (7 ngày)**) và mục **Người học** ở menu trái.
2. Mở `/admin/learners` → kiểm tra lọc "Chưa học 3 ngày", tìm theo email, sắp xếp và mục **Lịch sử xóa tài khoản**.
3. Mở một người học `/admin/learners/[id]` → thấy tóm tắt tiến độ giống `/progress` (không lộ bài viết/bản ghi/đáp án) và thẻ **Xóa tài khoản** xác nhận 2 bước.

### Giao diện

Đã kiểm tra bằng Playwright trên bản production build tại `375 px`, `768 px`, `1280 px` cho `/admin/dashboard`, `/admin/learners`, `/admin/learners/[id]`: 0 lỗi console, không tràn ngang, đầy đủ trạng thái và nhãn tiếng Việt khớp UI spec.

### Thay đổi dữ liệu / môi trường

- Migration: `db/migrations/20261226163000_admin_account_deletion_log.sql` (tạo bảng `public.admin_account_deletion_log`, bật RLS chỉ `is_admin()` SELECT, không cấp quyền ghi cho `noidi_app`) + `db/tests/23_admin_account_deletion_log.test.sql` + cập nhật `src/lib/db/types.ts`.
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Đảm bảo chạy migration mới trên staging/production trước khi dùng nút xóa tài khoản từ admin.

### Trước khi merge

- [x] Đã kiểm tra UI trên build thật (375 / 768 / 1280 px)
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [x] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng review độc lập trên Herdr (đã sửa toàn bộ blocker/major #1–#5; hoãn 1 minor #6). Xem `docs/work/E07-US05/review.md`.
