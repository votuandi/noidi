## E03-US06 · Nghe khi di chuyển

Story: [E03-US06](https://github.com/votuandi/noidi/blob/story/e03-us06-nghe-khi-di-chuyen/docs/plan/stories/E03-US06.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e03-us06-nghe-khi-di-chuyen/docs/work/E03-US06/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e03-us06-nghe-khi-di-chuyen/docs/work/E03-US06/cooking.md)

### Tóm tắt

Thêm chế độ **Nghe khi di chuyển** (`/commute`) giúp người học nghe danh sách phát tự động (bài vừa học, các bài trong 7 ngày qua và tối đa 8 câu shadowing điểm `< 75`) và điều khiển trực tiếp từ màn hình khóa / tai nghe qua **Media Session API**. Trình phát giữ duy nhất một phần tử `<audio playsInline>` bền vững khi chuyển bài, hỗ trợ tùy chọn **lặp mỗi câu 2 lần** và **khoảng lặng giữa câu (0s / 1,5s / 3s / 5s)** để nhẩm theo, cộng dồn phút nghe vào `daily_activity` (mục tiêu ngày) và hiển thị tỷ lệ phút nghe khi di chuyển 7 ngày trên Dashboard admin.

### Tiêu chí chấp nhận

- [ ] (code xong, chờ thử trên máy thật) Hiển thị tên bài và điều khiển trên màn hình khóa qua Media Session API trên Android Chrome và iOS Safari — `src/features/commute/media-session.ts`, `media-session.test.ts`.
- [ ] (code xong, chờ thử trên máy thật) Phát tiếp khi khóa màn hình (với PWA đã cài và trình duyệt thường) — 1 `<audio playsInline preload="auto">` không unmount khi đổi bài, chuyển bài qua `ended`, canh câu qua `timeupdate` (`src/features/commute/components/commute-player.tsx`, `commute-player.test.tsx`).
- [x] Tùy chọn "lặp mỗi câu 2 lần" và khoảng lặng giữa các câu để nhẩm theo — `src/features/commute/engine.ts`, `engine.test.ts`, `commute-player.tsx`.
- [x] Phút nghe ở chế độ này được tính vào mục tiêu ngày — `db/migrations/20261220120000_commute_listening.sql`, `db/tests/21_commute_listening.test.sql`, `POST /api/commute/activity` (`route.test.ts`), ô thống kê 7 ngày trên `/admin/dashboard`.

### Cách kiểm thử

```bash
npm run db:reset
npm run db:check
node scripts/agents/verify.mjs
```

### Giao diện

- `/commute`: thẻ mục tiêu ngày, trình phát di chuyển nút lớn dễ bấm một tay, công tắc lặp mỗi câu 2 lần, bộ chọn khoảng lặng & tốc độ, danh sách phát chia nhóm.
- `/library` & tổng kết bài học: thêm nút **Nghe khi di chuyển** dẫn tới `/commute`.
- `/admin/dashboard`: thêm ô **Phút nghe khi di chuyển / tổng phút (7 ngày)** trong mục Người học.

### Thay đổi dữ liệu / môi trường

- Migration: có (`db/migrations/20261220120000_commute_listening.sql` — thêm `commute_minutes`, `commute_seconds` vào `public.daily_activity` và RPC `public.admin_commute_stats(p_days)` kiểm `is_admin()`).
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Cần kiểm thử thực tế Media Session và khóa màn hình trên iPhone / Android thật ở link preview PR.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

Đạt ở vòng 2 (`review.md`): sửa hết major và minor vòng 1. Các mục #7, #8, #10 của vòng 2 đã sửa sau khi duyệt, chưa review lại. Còn mở #9 (minor): chưa có test tự động cho trần 14400 giây/ngày, mới kiểm bằng tay trên Postgres local.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
