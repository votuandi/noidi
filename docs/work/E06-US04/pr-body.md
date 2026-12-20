## E06-US04 · Báo chấm sai

Story: [E06-US04](https://github.com/votuandi/noidi/blob/story/e06-us04-bao-cham-sai/docs/plan/stories/E06-US04.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e06-us04-bao-cham-sai/docs/work/E06-US04/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e06-us04-bao-cham-sai/docs/work/E06-US04/cooking.md)

### Tóm tắt

Cho phép người học bấm **Chấm sai?** ngay dưới kết quả chấm phát âm, chọn 1 trong 3 lý do (+ ghi chú tùy chọn) và gửi báo cáo trong dưới 10 giây qua `POST /api/score-reports`. Bổ sung trang quản trị **Báo chấm sai** (`/admin/score-reports`) giúp admin lọc báo cáo theo âm vị / lý do / trạng thái, xem điểm từng từ & âm vị, nghe lại bản ghi qua URL ký ngắn hạn tạo ở server (`createRecordingSignedUrl`, 15 phút ≤ 1 giờ), ghi chú nội bộ và đánh dấu "Đã xem". Ở tầng DB, RLS đảm bảo admin chỉ đọc được các `speech_attempt` gắn với báo cáo, không duyệt được kho bản ghi của người học.

### Tiêu chí chấp nhận

- [x] Lưu `score_report` liên kết với lần chấm và bản ghi (nếu người học cho phép lưu) — migration `20261220090000_score_reports.sql`, `POST /api/score-reports` (`route.test.ts` 7/7, `19_score_reports.test.sql` 23/23).
- [x] Trang quản trị liệt kê báo cáo, nghe được bản ghi qua URL ký ngắn hạn tạo ở server (`createRecordingSignedUrl`, ≤ 1 giờ), lọc theo âm vị — `/admin/score-reports`, DAL `src/features/admin/score-reports.ts` (TTL 900 s), `score-reports.test.ts` (5/5), `score-reports-client.test.tsx` (5/5).
- [x] Admin chỉ thấy bản ghi gắn với báo cáo, không duyệt được kho bản ghi của người học — policy RLS `speech_attempt: admin đọc lượt có báo cáo` + helper `SECURITY DEFINER` `speech_attempt_has_score_report` (`19_score_reports.test.sql` kiểm chứng admin thấy 0 dòng với `speech_attempt` không có báo cáo).
- [x] Mỗi báo cáo mất dưới 10 giây để gửi — `ScoreReportPanel` mở inline 1-chạm chọn lý do + nút Gửi ngay tại kết quả câu, tự dừng auto-next (`score-report-panel.test.tsx` 5/5, `repeat-session.test.tsx` 12/12).

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
npm run db:check
npm run check
npm run build
```

Kiểm tra tay:
1. Đăng nhập người học, mở `/lesson/standup-delay-b1/learn` → bước Shadowing → Nghe – nhắc lại → ghi âm & chấm điểm → bấm **Chấm sai?** → chọn lý do → bấm **Gửi báo cáo** (< 10 giây) → thấy lời cảm ơn.
2. Đăng nhập admin, mở menu trái → **Báo chấm sai** (`/admin/score-reports`) → lọc theo âm vị / lý do / trạng thái → mở báo cáo → nghe bản ghi, xem điểm từng từ/âm vị, nhập ghi chú và bấm **Đánh dấu Đã xem**.

### Giao diện

- Đã kiểm tra `/admin/score-reports` và `/lesson/standup-delay-b1/learn` (`ScoreReportPanel`) ở 375 / 768 / 1280 px cùng `/admin/lessons/standup-delay-b1/preview` (ẩn nút khi preview) bằng Playwright Chromium headless: 0 tràn ngang, 0 console error, 0 failed network request, `<audio>` tải bản ghi WAV thật 200/206, dừng `autoCountdownSec` khi mở form và gửi báo cáo < 10 s.
- Đã chỉnh `justify-between` + `tabular-nums` cho hàng 5 ô điểm chi tiết ở khổ 1280 px (thẳng đáy `0 px`) và bỏ dấu `·` lẻ cuối dòng metadata.

### Thay đổi dữ liệu / môi trường

- Migration: có — `db/migrations/20261220090000_score_reports.sql` (cập nhật `src/lib/db/types.ts`, thêm `db/tests/19_score_reports.test.sql`).
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Bản ghi cũ hơn thời hạn lưu trữ (`audio_expires_at <= now()`) hoặc khi người học chọn không lưu sẽ không tạo signed URL (`recordingUrl: null`), UI hiển thị thông báo rõ ràng.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng review độc lập (0 blocker, 0 major; hoãn 1 minor `limit 200` và 1 nit roving `tabIndex` theo YAGNI giai đoạn beta). Xem chi tiết tại [review.md](https://github.com/votuandi/noidi/blob/story/e06-us04-bao-cham-sai/docs/work/E06-US04/review.md).
