## E04-US02 · Điền từ vào chỗ trống

Story: [E04-US02](https://github.com/votuandi/noidi/blob/story/e04-us02-dien-tu-vao-cho-trong/docs/plan/stories/E04-US02.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e04-us02-dien-tu-vao-cho-trong/docs/work/E04-US02/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e04-us02-dien-tu-vao-cho-trong/docs/work/E04-US02/cooking.md)

### Tóm tắt

Mở phần **Điền từ** trong bước **Bài test** của bài học (`TestStep`) dùng component chung `GapTest` cho cả Người học, Xem trước và Admin Làm thử. Người học xem toàn bộ transcript với 6–10 chỗ trống, bấm nghe từng câu tối đa 3 lần trước khi kiểm tra, nộp lên `POST /api/test-attempt` (`type: "gap"`) để chấm 100% ở server theo `content_version` đã ghim và lưu điểm tổng cùng thống kê theo 4 nhóm lỗi (`byGroup`) vào `public.test_attempt`. Trong Admin tab **Bài test → Điền từ**, admin có thể chỉnh vị trí chỗ trống (`segmentId`, `wordStart`, `wordCount`), loại lỗi, danh sách đáp án chấp nhận và bấm **Làm thử điền từ** ngay trên state đang sửa mà không lưu kết quả.

### Tiêu chí chấp nhận

- [x] So sánh không phân biệt hoa thường, bỏ qua dấu câu; chấp nhận mọi đáp án trong danh sách thay thế — unit test `src/features/tests/gaps.test.ts` + kiểm tra Admin Làm thử.
- [x] Sai một ký tự với từ dài trên 5 chữ cái được tính "gần đúng" và báo lỗi chính tả, không tính sai nghe (ngoại trừ thiếu/sai đúng hậu tố `-s`/`-ed` ở nhóm `final-s`/`final-ed`) — unit test `src/features/tests/gaps.test.ts`.
- [x] Mỗi chỗ trống gắn nhóm lỗi: âm cuối, từ đọc yếu, nối âm, số/tên riêng — `gapErrorGroup()` + hiển thị badge & tóm tắt 4 nhóm trong `GapTest`.
- [x] Lưu điểm theo nhóm lỗi để trang tiến độ (`E07-US01`) tổng hợp — route test `src/app/api/test-attempt/route.test.ts` (`type = 'gap'`, `answers.byGroup`, chấm ở server).
- [x] Trên điện thoại, bàn phím không che câu đang điền — `scrollIntoView({ block: "center" })`, listener `visualViewport` resize, `pb-[45vh] sm:pb-0`; đã kiểm tra Playwright ở 375 px (mô phỏng bàn phím `375×420`).

### Cách kiểm thử

```bash
npm run db:start
npm run dev
# 1. Đăng nhập tài khoản người học → mở /lesson/standup-delay-b1/learn → bước Bài test → tab Điền từ
#    - Bấm nghe từng câu (tối đa 3 lượt trước khi nộp), điền từ, bấm Kiểm tra → xem đáp án, nhóm lỗi, mở khóa Nghe lại.
# 2. Đăng nhập tài khoản admin → mở /admin/lessons/<slug>/tests → phần Điền từ
#    - Thêm đáp án chấp nhận mới cho một chỗ trống → bấm Làm thử điền từ → gõ đáp án mới (Đúng), gõ sai 1 ký tự ở từ > 5 chữ cái (Gần đúng · Lỗi chính tả); kiểm tra không gửi POST /api/test-attempt.
```

### Giao diện

Đã kiểm tra bằng Playwright ở 375 / 768 / 1280 px cho Người học (`/lesson/standup-delay-b1/learn`), Admin Preview (`/admin/lessons/standup-delay-b1/preview`) và Admin `TestsEditor` (Làm thử điền từ): 0 lỗi console, 0 failed requests, không tràn ngang, vùng chạm ≥ 44 px, giữ câu đang điền trong vùng nhìn thấy ở 375×420. Chi tiết trong `docs/work/E04-US02/implement-report.md`.

### Thay đổi dữ liệu / môi trường

- Migration: Không (dùng bảng `public.test_attempt` hiện có với `type = 'gap'`).
- Biến môi trường mới: Không.

### Rủi ro và việc còn lại

- `E04-US05` (Kết quả bài nghe tổng hợp) và `E07-US01` (Trang tiến độ) có thể đọc trực tiếp `test_attempt.answers.byGroup` và `answers.items` của các dòng `type = 'gap'`.

### Trước khi merge

- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng (vòng 1 phát hiện 1 major, 2 minor, 1 nit — tất cả đã sửa và xác nhận ở vòng 2, 0 phát hiện mới). Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e04-us02-dien-tu-vao-cho-trong/docs/work/E04-US02/review.md).
