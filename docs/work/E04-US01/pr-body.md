## E04-US01 · Trắc nghiệm có phát lại đoạn chứa đáp án

Story: [E04-US01](https://github.com/votuandi/noidi/blob/story/e04-us01-trac-nghiem-co-phat-lai-doan-chua-dap/docs/plan/stories/E04-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e04-us01-trac-nghiem-co-phat-lai-doan-chua-dap/docs/work/E04-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e04-us01-trac-nghiem-co-phat-lai-doan-chua-dap/docs/work/E04-US01/cooking.md)

### Tóm tắt

Hoàn thiện phần **Trắc nghiệm** trong bước **Bài test** của bài học: người học làm 3–5 câu với phương án được xáo trộn mỗi lần làm, mặc định ẩn audio (có tùy chọn bật **Chế độ luyện** để nghe lại không phụ đề). Sau khi nộp, server chấm điểm qua `POST /api/test-attempt`, lưu `public.test_attempt`, hiển thị giải thích tiếng Việt (từ trường `explanation` tùy chọn mới hoặc fallback sang bản dịch câu bằng chứng `segment.vi`) và nút **Nghe lại đoạn này** phát đúng câu bằng chứng kèm phụ đề. Admin dùng chính component `McqTest` trong **Xem trước** và nút **Làm thử trắc nghiệm** ở tab **Bài test** (đọc trực tiếp state đang sửa, không lưu DB).

### Tiêu chí chấp nhận

- [x] Thứ tự phương án được xáo trộn mỗi lần làm — `src/features/tests/mcq.test.ts` + kiểm tra bấm Làm lại trong Playwright
- [x] Không được nghe lại audio trong lúc làm (tùy chọn bật "chế độ luyện" thì được) — `McqTest` + `PracticeAudioBar`, kiểm tra 375/768/1280 px
- [x] Sau khi nộp, mỗi câu có giải thích ngắn bằng tiếng Việt và nút phát đoạn bằng chứng — `lesson.schema.json` (`explanation` tùy chọn + fallback `segment.vi`), `pipeline/tests/test_lesson_tests_workflow.py`, `useClipPlayer` phát đúng `[startMs, endMs]`
- [x] Lưu `test_attempt` với từng đáp án và điểm (chỉ với người học, không với chế độ làm thử của admin) — `src/app/api/test-attempt/route.test.ts` + kiểm tra DB & network trong Playwright

### Cách kiểm thử

```bash
npm run check
npm run build
npm run dev
# 1. Đăng nhập tài khoản người học, vào /lesson/standup-delay-b1/learn -> bước Bài test.
# 2. Kiểm tra mặc định không có audio; bật "Chế độ luyện" thấy trình phát không phụ đề.
# 3. Cố chọn sai 1 câu, bấm "Nộp bài" -> thấy giải thích tiếng Việt, phụ đề bằng chứng, bấm "Nghe lại đoạn này" phát đúng câu bằng chứng.
# 4. Vào /admin/lessons/standup-delay-b1/preview -> bước Bài test (hoặc tab Bài test -> Làm thử trắc nghiệm): nộp bài không gọi /api/test-attempt và không thêm dòng vào test_attempt.
```

### Giao diện

Đã kiểm tra Playwright ở 375 / 768 / 1280 px (0 lỗi console, 0 tràn ngang, vùng chạm ≥ 44 px):
- `/lesson/standup-delay-b1/learn` (mặc định, chế độ luyện, sau khi nộp)
- `/admin/lessons/standup-delay-b1/preview` (bước Bài test)
- Đã sửa lỗi bó chữ phương án ở 375 px khi hiển thị cùng lúc nhãn `Đáp án đúng` và `Bạn chọn` trong `src/features/tests/components/mcq-test.tsx`.

### Thay đổi dữ liệu / môi trường

- Migration: Không (dùng nguyên bảng `public.test_attempt` và RLS hiện có).
- Biến môi trường mới: Không.

### Rủi ro và việc còn lại

- Các phần Điền từ (E04-US02), Chép chính tả (E04-US03), Tóm tắt (E04-US04) và Kết quả bài nghe (E04-US05) hiện giữ nhãn `Sắp có` trên thanh 4 phần của `TestStep`.
- Chưa có bài local nào trong `content/lessons/` chứa sẵn `tests.json` để chụp ảnh trực tiếp nút `Làm thử trắc nghiệm` trên `/admin/lessons/<slug>/tests` (đã xác minh code + `preview` dùng chung `McqTest`).

### Trước khi merge

- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` (vòng 1 — 0 blocker, 0 major; đã sửa cả 2 minor về focus `h2` và fallback thông báo audio bằng chứng). Chi tiết tại [review.md](https://github.com/votuandi/noidi/blob/story/e04-us01-trac-nghiem-co-phat-lai-doan-chua-dap/docs/work/E04-US01/review.md).
