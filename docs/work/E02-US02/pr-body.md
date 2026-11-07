## E02-US02 · Thư viện bài và bộ lọc

Story: [E02-US02](https://github.com/votuandi/noidi/blob/story/e02-us02-thu-vien-bai-va-bo-loc/docs/plan/stories/E02-US02.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e02-us02-thu-vien-bai-va-bo-loc/docs/work/E02-US02/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e02-us02-thu-vien-bai-va-bo-loc/docs/work/E02-US02/cooking.md)

### Tóm tắt

`/library` thay trang tạm: danh sách bài đã xuất bản, lọc theo chủ đề, CEFR, giọng, thời lượng (kết hợp được, lọc tại client, nhớ qua URL + `localStorage`), thẻ bài có trạng thái học và điểm cao nhất. `/lesson/[slug]` giới thiệu bài, nghe thử 10 giây đầu, nút Bắt đầu "Sắp có". Thêm cột `lesson.situation` (tình huống tiếng Việt) vào DB, schema gói bài và seed. Admin có liên kết "Xem trong Thư viện" cho bài đã xuất bản.

### Tiêu chí chấp nhận

- [x] Chỉ bài `published` hiện (kể cả với tài khoản admin) — DAL lọc tường minh; e2e gỡ → mất / xuất bản → quay lại, `/lesson/<bài gỡ>` → không tìm thấy
- [x] Lọc 4 nhóm, kết hợp, nhớ lần sau — unit `filters.test.ts`; e2e lọc + khôi phục + URL chia sẻ được giữ nguyên
- [x] Thẻ: tiêu đề, tình huống, CEFR, giọng, thời lượng, tốc độ, trạng thái (chưa học / đang học / đã xong · điểm) — unit `status.test.ts`; e2e
- [x] Nghe thử 10 giây đầu — unit `preview.test.ts`; e2e phát rồi tự dừng, audio lỗi có thông báo
- [x] < 1 s với 100 bài trên 4G — `e02-us02-library-perf.spec.ts` trên bản build, giả lập 150 ms / 1,6 Mbps: 565 / 622 / 594 ms (trung vị 594 ms)
- [x] Trạng thái rỗng (kèm Xóa lọc) và chưa có bài nào — e2e
- [x] Thẻ "Đang học" / "Đã xong · 89 điểm" — e2e ghi tiến độ và điểm

### Cách kiểm thử

```bash
npm install
npm run db:reset          # áp migration situation + seed
npm run dev
# Đăng nhập người học → /library: 2 bài; chọn B1; mở bài, Nghe thử.
# Tài khoản admin → /admin/lessons/system/<slug> → Gỡ bài → tải lại /library: bài biến mất; Xuất bản lại → quay lại.
npx playwright test tests/e2e/e02-us02-library.spec.ts
# Đo: npm run build && npx next start -p 8051; PERF_BASE_URL=http://localhost:8051 npx playwright test tests/e2e/e02-us02-library-perf.spec.ts
```

### Giao diện

`/library`, `/lesson/[slug]`, trang không tìm thấy bài — kiểm ở 375/768/1280 px (Playwright, bản build): đạt spec, không cuộn ngang, không lỗi console, vùng chạm ≥ 44 px.

### Thay đổi dữ liệu / môi trường

- Migration: có — `20261107120000_lesson_situation.sql` (cột nullable, check 1–160 ký tự)
- Schema gói bài: trường tùy chọn `situation`
- Biến môi trường mới: không

### Rủi ro và việc còn lại

- Bài không tồn tại trả HTTP 200 kèm nội dung "Không tìm thấy bài" (`notFound()` gọi trong `Suspense` sau khi đã stream).
- Khôi phục lọc từ `localStorage` chạy sau hydrate nên danh sách đầy đủ có thể nháy một khoảnh.
- Pipeline chưa sinh `situation` (để E01-US04).
- Khi chạy e2e trên dev server có sẵn, dev server có thể giữ bản cũ của file vừa sửa (Turbopack/WSL); khởi động lại dev server nếu ca admin lỗi.

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

Approved vòng 1 (story-reviewer, ngữ cảnh sạch): 0 blocker, 0 major; 4 minor (sửa 3, hoãn 1 — nháy khi khôi phục lọc), 5 nit. Chi tiết: docs/work/E02-US02/review.md.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
