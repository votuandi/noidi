## E03-US02 · Nghe 3 lượt có hướng dẫn

Story: [E03-US02](https://github.com/votuandi/noidi/blob/story/e03-us02-nghe-3-luot-co-huong-dan/docs/plan/stories/E03-US02.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e03-us02-nghe-3-luot-co-huong-dan/docs/work/E03-US02/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e03-us02-nghe-3-luot-co-huong-dan/docs/work/E03-US02/cooking.md)

### Tóm tắt

Trang học thành luồng 7 bước (Từ vựng → Nghe 1 → Nghe 2 → Nghe 3 → Bài test → Shadowing → Tổng kết) với 3 lượt nghe khác mục đích: lượt 1 không phụ đề + câu ý chính (chấm ở server) + tự đánh giá; lượt 2 phụ đề và đủ công cụ; lượt 3 không phụ đề, ẩn lặp câu/A–B, tự đánh giá lại. Tiến độ lượt + vị trí lưu ở server (bảng mới `listen_pass`, `lesson_progress.listen_passes`), có guard chống nhảy lượt/gửi lặp. Admin xem trước đủ bước không ghi, dashboard có ô "Lượt nghe hoàn thành (7 ngày)".

### Tiêu chí chấp nhận

- [x] Thanh bước cố định 7 bước, bước chưa có hiện "Sắp có" — `passes.test.ts`, e2e `e03-us02-listen-passes`
- [x] Mỗi lượt có câu hướng dẫn mục đích ở đầu — e2e
- [x] Lượt 1 và 3 mặc định tắt phụ đề (không nhớ localStorage), bật được và ghi `captions_used` — e2e kiểm DB
- [x] Tự đánh giá 0–100% 5 mức, lưu cả hai lần — route test, pgTAP `12_listen_pass`, e2e (rating 50 / 75)
- [x] Nhảy thẳng bài test sau lượt 1 — route test (409 khi chưa xong lượt 1), e2e
- [x] Thoát giữa chừng quay lại đúng lượt và vị trí — e2e (reload giữa lượt 2; flush vị trí lượt cũ không đè lượt mới)
- [x] Admin: dashboard 7 ngày (hàm `admin_listen_pass_count` kiểm `is_admin()`), xem trước không gửi `/api/progress` hay `/api/listen-pass` — pgTAP, e2e

### Cách kiểm thử

```bash
npm install
npm run db:reset && npm run dev
# Đăng nhập người học mới → /lesson/standup-delay-b1/learn → Bỏ qua → tua tới cuối → Xong lượt 1 → trả lời, chọn mức → Sang lượt 2
# Giữa lượt 2 tải lại trang → vẫn Nghe 2, đúng câu. Admin: /admin/dashboard, /admin/lessons/standup-delay-b1/preview?source=db
```

### Giao diện

Kiểm bằng ui-verifier trên build production ở 375/768/1280 px: learn, preview admin, dashboard. Đã sửa tràn ngang của thanh bước ở 375/768 và `aria-describedby` cho nút "Xong lượt". Ngoài phạm vi: logo header cao 36 px.

### Thay đổi dữ liệu / môi trường

- Migration: có — `20261112150000_listen_pass.sql` (bảng `listen_pass` RLS chủ nhân đọc/thêm, không sửa/xóa; `listen_passes <= 3`; hàm admin đếm 7 ngày)
- Hợp đồng `POST /api/progress`: thêm khóa bắt buộc `pass`; chỉ ghi khi đúng lượt hiện hành
- Biến môi trường mới: không

### Rủi ro và việc còn lại

- `LessonSteps` bị thay bằng `LessonFlow`; spec e2e E03-US01/03/04, E05-US01 đã cập nhật theo luồng mới và đạt.
- `e02-us02-library` có 1 test sai từ trước (chờ nút "Bắt đầu" bị tắt; từ E03-US04 là link) — không thuộc story này.
- Chạm từ để tra ở lượt 2 thuộc E03-US05.

### Trước khi merge

- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**approved** · 1 vòng (story-reviewer). 0 blocker, 0 major; minor #2, #5, #9 đã sửa; #1, #3 là chủ đích (câu ý chính tự kiểm; tua tới cuối tính là xong theo quyết định plan); còn lại hoãn — xem `docs/work/E03-US02/review.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
