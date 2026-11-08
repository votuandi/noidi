## E03-US01 · Học từ khó trước khi nghe

Story: [E03-US01](https://github.com/votuandi/noidi/blob/story/e03-us01-hoc-tu-kho-truoc-khi-nghe/docs/plan/stories/E03-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e03-us01-hoc-tu-kho-truoc-khi-nghe/docs/work/E03-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e03-us01-hoc-tu-kho-truoc-khi-nghe/docs/work/E03-US01/cooking.md)

### Tóm tắt

Thêm bước **Từ vựng** trước phần nghe. Người học vào bài lần đầu sẽ xem lần lượt 6–10 thẻ: từ, IPA, nghĩa, câu chứa từ, cách đọc gần đúng (tính lúc hiển thị từ bảng reduction và cờ nối âm). Nút **Nghe từ** phát đoạn đó trong audio bài, thêm 150 ms ở mỗi đầu; nút **Nghe cả câu** phát cả câu. Cả hai dùng một audio riêng nên không ghi tiến độ nghe. **Đã biết** lưu ở localStorage. **Lưu vào sổ từ** gọi `POST /api/vocab` để ghi hoặc xóa dòng trong `vocab_item`. Trang xem trước của admin có cùng bước này, nhưng đánh dấu ở đó không được lưu.

### Tiêu chí chấp nhận

- [x] 6–10 thẻ theo thứ tự xuất hiện — `cards.test.ts` (`sortCards`), e2e `e03-us01-vocab` (Thẻ 1/6 … 6/6)
- [x] Audio từ đúng khoảng ±150 ms — `cards.test.ts` (`clipRange`), e2e đo `currentTime`
- [x] Cụm khó nghe có ký hiệu đọc gần đúng — `cards.test.ts` (`soundHints`: wanna, gonna, nối âm ‿)
- [x] Bỏ qua được cả bước; lựa chọn đánh dấu được lưu — e2e (Bỏ qua, tải lại vẫn giữ Đã biết và Đã lưu), `route.test.ts`, pgTAP `10_vocab_item`

### Cách kiểm thử

```bash
npm run db:start && npm run db:reset
npm run dev
# Đăng nhập bằng một tài khoản mới → /lesson/standup-delay-b1/learn → bước Từ vựng
# Admin: /admin/lessons/<slug>/preview → bước Từ vựng, có nhãn "Xem trước — đánh dấu không được lưu"
```

Đã chạy: `node scripts/agents/verify.mjs` đạt (lint, types, test, schema, seed, skills, pipeline, build). `verify.mjs db` đạt. E2E `e03-us01`, `e03-us03`, `e03-us04`, `e05-us01` đạt 25/25 trên bản build production.

### Giao diện

Đã kiểm `/lesson/[slug]/learn` và `/admin/lessons/[slug]/preview` ở 375, 768 và 1280 px. Ở 375 px, lưới nút ban đầu quá hẹp nên đã đổi thành 1 cột. Bài seed không có cụm reduction nào, nên chip "Nghe như" mới chỉ được kiểm bằng unit test.

### Thay đổi dữ liệu / môi trường

- Migration: có. `20261108150000_vocab_item_unique.sql` thêm `unique (user_id, lesson_id, term)` và giới hạn `term` ≤ 60 ký tự.
- Biến môi trường mới: không có.

### Rủi ro và việc còn lại

- Bốn spec e2e cũ giờ phải bấm **Bỏ qua** khi vào `/learn` lần đầu.
- Bảng reduction cố định, có thể bỏ sót một số cụm. Các cụm ngoài bảng vẫn có dấu nối ‿ nhờ cờ `linkNext`.

### Trước khi merge

- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

Codex review (phiên mới, độc lập với phiên viết code): vòng 1 changes-requested (2 major, 1 minor) → đã sửa; vòng 2 **approved**. Còn 1 minor: thiếu test loader cho trường hợp tiến độ ghim v1 trong khi bài đã lên v2 (logic chọn phiên bản có từ E03-US04, story này không đổi).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
