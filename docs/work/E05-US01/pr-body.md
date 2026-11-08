## E05-US01 · Kiểm tra micro và tai nghe

Story: [E05-US01](https://github.com/votuandi/noidi/blob/story/e05-us01-kiem-tra-micro-va-tai-nghe/docs/plan/stories/E05-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e05-us01-kiem-tra-micro-va-tai-nghe/docs/work/E05-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e05-us01-kiem-tra-micro-va-tai-nghe/docs/work/E05-US01/cooking.md)

### Tóm tắt

Thêm khối **Shadowing** (`ShadowingStep`) dưới player ở trang học và trang xem trước admin. Bấm **Kiểm tra micro** → khoảng 8–9 giây: đo ồn nền 2 s, đo giọng khi đọc câu mẫu 4 s (luồng có `echoCancellation`/`noiseSuppression`), rồi phát 3 tiếng bíp 1 kHz trên luồng thứ hai đã tắt AEC để biết micro có thu lại tiếng loa không. Kết quả Tốt / Ồn / Nhỏ quá / Đang dùng loa kèm cách khắc phục, lưu `sessionStorage`; đổi thiết bị âm thanh thì yêu cầu kiểm tra lại. Đang dùng loa thì 3 chế độ shadow nói đồng thời bị khóa (chế độ thật làm ở E05-US02..04, hiện ghi "Sắp có").

**Quyết định agent tự chọn (chưa được duyệt)** — xem mục "Quyết định tự chọn" trong plan: vị trí khối (dưới player, chưa có thanh bước), hai luồng micro (luồng thử bíp tắt AEC), câu mẫu cố định, ngưỡng (SNR 15 dB, giọng −40 dBFS, bíp +15 dB), không tự chạy lại khi đổi thiết bị, so thiết bị theo tên.

### Tiêu chí chấp nhận

- [x] Tính SNR; dưới ngưỡng thì cảnh báo, vẫn học tiếp — unit `summarize`/ngưỡng 14–15 dB; "Ồn" không khóa chế độ nào
- [x] Bíp thu lại → "Đang dùng loa", khóa shadow đồng thời; Nghe – nhắc lại vẫn mở — unit `detectLoopback`, `modeAvailability`; e2e ca 3
- [x] Từ chối quyền → hướng dẫn bật lại cho Chrome và Safari (Mac, iPhone) — e2e ca 4
- [x] Kết quả lưu trong phiên; đổi thiết bị thì kiểm tra lại — unit `sameDevices`/`parseCheck`; e2e ca 1 (tải lại), ca 2 (`devicechange`)
- [x] Xin micro với `echoCancellation`, `noiseSuppression` — e2e ca 1 ghi constraints
- [x] Kỳ vọng "xong trong 15 giây" — e2e ca 1 đo < 15 s

### Cách kiểm thử

```bash
npm run dev
# Đăng nhập → /lesson/standup-delay-b1/learn → khối Shadowing → Kiểm tra micro
# Laptop bật loa ngoài → "Đang dùng loa"; cắm tai nghe → "Tốt"; chặn quyền micro → hướng dẫn bật lại
```

E2E: `tests/e2e/e05-us01-mic-check.spec.ts` (micro giả của Chrome), 6/6 đạt trên prod build. Hồi quy `e03-us04-player.spec.ts` 3/3 đạt.

### Giao diện

Khối Shadowing kiểm ở 375/768/1280 px (chưa kiểm tra, đang kiểm tra, kết quả, từ chối quyền): không cuộn ngang, nút ≥ 44 px, không lỗi console.

### Thay đổi dữ liệu / môi trường

- Migration: không
- Biến môi trường mới: không
- Thư viện mới: không

### Rủi ro và việc còn lại

- **Ngưỡng chưa hiệu chỉnh bằng thiết bị thật** — cần thử laptop (loa/tai nghe có dây/Bluetooth) và iPhone thật. Thử qua link staging chưa làm được (staging là E08-US01).
- Micro giả của Chrome tự phát bíp nên e2e không khẳng định nhãn cụ thể từ micro; nhãn "Đang dùng loa" kiểm bằng unit + kết quả lưu trong phiên.
- Khi chưa có quyền micro được lưu, trình duyệt ẩn tên thiết bị: tải lại trang sau khi đổi tai nghe vẫn hiện kết quả cũ (đổi trong lúc trang mở thì luôn bắt kiểm lại).
- Chưa xác minh trình duyệt có thật sự tắt `echoCancellation` cho luồng thử bíp (iOS Safari): nếu không, loa có thể bị nhận nhầm là tai nghe — kiểm trên iPhone thật; cần thì thêm trạng thái "không xác định" ở story sau.

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**approved** sau 2 vòng (`story-reviewer`): vòng 1 có 1 major (bỏ qua `devicechange` khi trình duyệt ẩn tên thiết bị) + 4 minor (AudioContext bị treo trước bíp, focus/live region, audio bài phát lại giữa lúc đo, đổi thiết bị giữa lượt) — đã sửa; vòng 2 có 1 major do bản sửa gây ra (Safari ẩn tên sau khi dừng micro → luôn `stale`) — đã sửa. Hoãn: 2 nit (ngưỡng bíp theo xung, tách dòng dài). Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e05-us01-kiem-tra-micro-va-tai-nghe/docs/work/E05-US01/review.md).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
