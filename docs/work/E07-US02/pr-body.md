## E07-US02 · Sổ từ và ôn tập ngắt quãng

Story: [E07-US02](https://github.com/votuandi/noidi/blob/story/e07-us02-so-tu-va-on-tap-ngat-quang/docs/plan/stories/E07-US02.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e07-us02-so-tu-va-on-tap-ngat-quang/docs/work/E07-US02/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e07-us02-so-tu-va-on-tap-ngat-quang/docs/work/E07-US02/cooking.md)

### Tóm tắt

Xây dựng trang **Sổ từ** (`/vocab`, hỗ trợ `/vocab?mode=review`) và mục điều hướng trên `AppNav`, cho phép người học quản lý toàn bộ từ đã lưu từ bước Từ vựng (E03-US01) và chạm-tra trên phụ đề (E03-US05), tìm kiếm, lọc theo bài/trạng thái, xóa từ, và ôn tập theo lịch lặp lại ngắt quãng SM-2 rút gọn. Mặt trước thẻ chỉ phát audio câu ngữ cảnh (không lộ chữ/nghĩa), mặt sau hiện từ, IPA, nghĩa, câu tô sáng từ, tùy chọn đọc to câu chấm phát âm và 4 mức đánh giá Quên / Khó / Nhớ / Dễ tính toán hoàn toàn ở server.

### Tiêu chí chấp nhận

- [x] Thuật toán lặp lại ngắt quãng kiểu SM-2 rút gọn; lưu `ease`, `interval_days`, `due_at` — `src/features/vocab/sm2.ts`, `POST /api/vocab/review` (`sm2.test.ts`, `review/route.test.ts`).
- [x] Mặt trước thẻ là audio câu ngữ cảnh lấy từ bài; mặt sau là từ, IPA, nghĩa, câu — `VocabReviewSession` (`vocab-review-session.test.tsx`, `e07-us02-vocab-notebook.spec.ts`).
- [x] Danh sách sổ từ tìm kiếm được, xóa được, lọc theo bài — `VocabNotebook`, `DELETE /api/vocab/[id]` (`notebook-filter.test.ts`, `[id]/route.test.ts`, `e07-us02-vocab-notebook.spec.ts`).
- [x] Từ lưu từ E03-US01 và E03-US05 đều vào đây — `getVocabNotebook` đọc toàn bộ `vocab_item` của user kèm fallback payload cho bản ghi cũ và lọc `lesson.status = 'published'` (`notebook-data.test.ts`).

### Cách kiểm thử

```bash
node scripts/agents/verify.mjs
npx playwright test tests/e2e/e07-us02-vocab-notebook.spec.ts
```

### Giao diện

- Đã kiểm tra `/vocab` và `/vocab?mode=review` trên 375 / 768 / 1280 px bằng Playwright (0 lỗi console/pageerror).
- Đã thêm `overflow-x-auto` cho `AppNav` trên 375 px và đồng bộ thanh tiến độ phiên ôn theo design system (`bg-mist` / `bg-azure`).

### Thay đổi dữ liệu / môi trường

- Migration: Không (tái sử dụng `public.vocab_item` và RLS hiện có).
- Biến môi trường mới: Không.

### Rủi ro và việc còn lại

- Trang Hôm nay `/today` (E02-US03) sẽ dùng trực tiếp `getDueVocabCount(user)` và liên kết `/vocab?mode=review`.

### Trước khi merge

- [x] Đã kiểm tra UI cục bộ 375/768/1280 px
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [x] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` ở vòng 1 (Antigravity review chéo mã nguồn do Codex viết; 0 blocker, 0 major). Chi tiết xem `docs/work/E07-US02/review.md` và bình luận review bên dưới.
