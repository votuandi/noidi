## E04-US05 · Kết quả bài nghe

Story: [E04-US05](https://github.com/votuandi/noidi/blob/story/e04-us05-ket-qua-bai-nghe/docs/plan/stories/E04-US05.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e04-us05-ket-qua-bai-nghe/docs/work/E04-US05/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e04-us05-ket-qua-bai-nghe/docs/work/E04-US05/cooking.md)

### Tóm tắt

Hoàn thiện màn hình **Kết quả bài nghe** cho người học sau khi làm bài test nghe (Trắc nghiệm 25%, Điền từ 25%, Chép chính tả 30%, Tóm tắt 20%, phần bỏ qua không tính), thống kê 5 nhóm lỗi so với trung bình 5 bài gần nhất, tối đa 5 **Câu bạn nghe sót** kèm nút nghe lại và đánh dấu ưu tiên cho bước Shadowing, hỗ trợ làm lại mà vẫn giữ cả lần đầu và lần cao nhất. Phía Admin, bổ sung thống kê gộp ẩn danh (số người đã làm, điểm nghe trung bình, top 3 câu hay bị nghe sót nhất) trên `/admin/lessons` qua 2 hàm RPC `SECURITY DEFINER`, tuyệt đối không lộ kết quả cá nhân.

### Tiêu chí chấp nhận

- [x] Điểm nghe tổng = trung bình có trọng số (25% / 25% / 30% / 20%), phần bỏ qua không tính — kiểm bởi `src/features/tests/results.test.ts`, `src/app/api/listening-result/route.test.ts` và Playwright.
- [x] Hiện thống kê nhóm lỗi của bài này so với trung bình 5 bài gần nhất — kiểm bởi `src/features/tests/results.test.ts` và Playwright.
- [x] Câu nghe sót (tối đa 5 câu) được đánh dấu ưu tiên trong bước shadowing — lưu ở `listening_test_result.missed_segment_ids`, hiển thị khối **Câu ưu tiên từ bài test** ở đầu `ShadowingStep`.
- [x] Làm lại bài test được; giữ cả lần đầu (`attempt_no = 1`) và lần cao nhất — kiểm bởi unit test, pgTAP (không update/delete), và Playwright.
- [x] Số liệu ở admin chỉ là số gộp; không hiện kết quả cá nhân — RLS chặn admin đọc trực tiếp bảng `listening_test_result`, 2 RPC `SECURITY DEFINER` kiểm `is_admin()` chỉ trả số gộp (`db/tests/15_listening_test_result.test.sql`).

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
node scripts/agents/verify.mjs
node scripts/agents/verify.mjs db
npm run dev
# 1. Đăng nhập, mở /lesson/repeat-on-call-b1/learn → Bài test → làm 2–4 phần → bấm "Xem kết quả bài nghe"
# 2. Kiểm tra điểm tổng trọng số, 5 nhóm lỗi, tối đa 5 Câu bạn nghe sót (nghe lại), bấm "Sang shadowing" thấy mục Câu ưu tiên từ bài test
# 3. Quay lại Bài test → "Làm lại bài test" → nộp lại → kiểm tra hiển thị cả Lần đầu và Cao nhất
# 4. Mở /admin/lessons?group=system và /admin/lessons/system/repeat-on-call-b1 → kiểm tra Điểm nghe TB và 3 câu hay bị nghe sót nhất (không có email/user_id)
```

### Giao diện

Đã kiểm tra bằng Playwright ở 375 / 768 / 1280 px cho Người học (Kết quả bài nghe vòng 1 & 2, Shadowing ưu tiên), Admin (danh sách + chi tiết bài) và Admin Preview (`/admin/lessons/repeat-on-call-b1/preview?source=db`): 0 lỗi console, 0 tràn ngang, 0 request `POST /api/listening-result` trong chế độ preview.

### Thay đổi dữ liệu / môi trường

- Migration: Có — `db/migrations/20261219073000_listening_test_result.sql` (bảng `public.listening_test_result` + 2 RPC `admin_lesson_listening_stats`, `admin_lessons_listening_overview`) và pgTAP `db/tests/15_listening_test_result.test.sql`; đã cập nhật `src/lib/db/types.ts`.
- Biến môi trường mới: Không.

### Rủi ro và việc còn lại

- Nút **Nghe khi di chuyển** đang hiển thị trạng thái `Sắp có` (tính năng danh sách phát khi di chuyển thuộc story `E03-US06`).
- Luồng ghi âm/chấm shadowing từng câu sẽ đọc danh sách câu ưu tiên này ở `E05-US02`.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng review độc lập (đã sửa dứt điểm 1 blocker `ON CONFLICT DO NOTHING`, 1 major `testsCopy.audioError`, và 7 minor/nit). Xem [review.md](https://github.com/votuandi/noidi/blob/story/e04-us05-ket-qua-bai-nghe/docs/work/E04-US05/review.md).
