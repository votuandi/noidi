## E03-US03 · Phụ đề nhiều chế độ và chữ chạy theo từ

Story: [E03-US03](https://github.com/votuandi/noidi/blob/story/e03-us03-phu-de-nhieu-che-do-va-chu-chay-theo/docs/plan/stories/E03-US03.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e03-us03-phu-de-nhieu-che-do-va-chu-chay-theo/docs/work/E03-US03/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e03-us03-phu-de-nhieu-che-do-va-chu-chay-theo/docs/work/E03-US03/cooking.md)

### Tóm tắt

Trình phát chung có phụ đề: nút CC (và phím C) xoay Tắt → Tiếng Anh → Song ngữ, từ đang nói sáng lên theo vòng rAF, tên người nói ở đầu mỗi lượt lời, bản dịch chữ nhỏ dưới câu, công tắc nối âm/trọng âm, khung tự cuộn tới câu hiện tại, bấm câu để nhảy tới. Trang xem trước admin có chế độ **Sửa timestamp** (chọn từ, ±10 ms, Nghe từ/câu, sửa chữ câu/từ): bài đang sản xuất lưu qua lệnh CLI mới `transcript-save`, bài trong DB lưu thành phiên bản nội dung mới qua RPC `save_lesson_content`; người đang học dở được ghim ở phiên bản cũ (`lesson_progress.content_version`).

### Tiêu chí chấp nhận

- [x] Từ sáng lệch ≤ 100 ms ở mọi tốc độ — e2e lấy mẫu rAF ở 0.5× và 1.25× (Chromium). **Safari chưa kiểm tay.**
- [x] Tên người nói mỗi lượt — `speakers` tùy chọn trong schema + seed; thiếu thì "Người nói A"; unit + e2e
- [x] Song ngữ: bản dịch dưới câu, chữ nhỏ hơn — e2e
- [x] Tùy chọn ký hiệu nối âm, trọng âm — e2e + unit
- [x] Chế độ được nhớ theo lượt nghe — `localStorage` theo `captionScope` (E03-US02 truyền lượt); e2e tải lại
- [x] Admin sửa câu + timestamp bước 10 ms; mỗi lần lưu tạo phiên bản mới; sai thứ tự/chồng từ bị chặn — unit, pytest, pgTAP, e2e

### Cách kiểm thử

```bash
npm install
npm run db:migrate
npm run dev
# Người học: /lesson/standup-delay-b1/learn → bấm Phụ đề (Tắt → Tiếng Anh → Song ngữ), phát, xem từ sáng, bấm một câu.
# Admin: /admin/lessons/standup-delay-b1/preview?source=db → Sửa timestamp → chọn "finished" → Cuối +10 → Lưu → banner "phiên bản 2".
```

Tự động: `npm run check`, `node scripts/agents/verify.mjs db`, `npx playwright test tests/e2e/e03-us03-captions.spec.ts`.

### Giao diện

Kiểm ở 375/768/1280 px trên prod build (xem `implement-report.md` mục Kiểm tra UI): đạt; đã sửa 2 lệch thấp (banner xuống dòng, vùng chạm nút từ). Ngoài story: hàng tốc độ cuộn ngang ở 375 px.

### Thay đổi dữ liệu / môi trường

- Migration: có — `20261108120000_lesson_content_edit.sql` (cột null được `lesson_progress.content_version`, hàm `save_lesson_content` security definer kiểm `is_admin()`), pgTAP `09_lesson_content_edit`.
- Schema gói bài: thêm `speakers` tùy chọn; seed thêm tên (DB local đã có seed cũ hiện "Người nói A/B" cho tới khi `db:reset`).
- Biến môi trường mới: không.

### Quyết định tự chọn cần bạn xem lại

Phiên chạy được ủy quyền không hỏi lại; các quyết định ở plan mục "Quyết định tự chọn": thêm `speakers` vào schema; chế độ phụ đề mặc định Tiếng Anh, nhớ theo trình duyệt; không sửa biên câu, không thêm/bớt từ; sửa bản local đưa audio về chưa duyệt; bài published sửa xong có hiệu lực ngay cho người học mới (không qua checklist lại); cột `content_version`.

### Rủi ro và việc còn lại

- Safari: kiểm tay độ lệch chữ chạy.
- Phiên bản cũ của người học dùng `lesson.media` hiện hành — đúng khi chỉ sửa chữ/timestamp; story tạo lại audio trong DB sau này phải lưu media theo phiên bản.
- Bản local sau khi sửa: chữ trong `transcript.json` có thể khác `script.json` (cố ý, `scriptSha256` không đổi).
- Có sẵn trên `main`: `e02-us02-library.spec.ts:61` còn chờ nút "Bắt đầu" bị tắt.

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

Approved sau vòng 1 (reviewer độc lập, 0 blocker, 0 major). Đã sửa 3 minor: thông báo lỗi DB, khớp chữ Unicode trong CLI Python, thay chuỗi an toàn trong thông báo lỗi. Hoãn: kiểm tay Safari, pgTAP cho `coalesce`, kiểm payload sâu trong RPC (server action đã `validateLesson`). Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e03-us03-phu-de-nhieu-che-do-va-chu-chay-theo/docs/work/E03-US03/review.md).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
