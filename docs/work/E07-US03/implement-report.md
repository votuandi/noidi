
## E07-US03 · 26/12/2026

Đã hoàn thành và đánh dấu 8/8 bước. Đã thêm migration, pgTAP, đo thời gian nghe và ghi âm, chuỗi ngày theo múi giờ, cài đặt mục tiêu, PWA, cron nhắc qua Push hoặc email, kiểm tra hai kênh cho admin và xuất nhật ký không kèm lỗi nội bộ.

- Đạt cả 7 mục của `node scripts/agents/verify.mjs lint types test schema seed skills pipeline`. JSON cron hợp lệ, PNG đúng kích thước 192 và 512.
- Chưa chạy DB/pgTAP, sinh lại kiểu từ DB và build. Mục 9 giao điều phối viên chạy ngoài sandbox. Chưa thử gửi Push/SMTP thật.
- Ruling: Giữ thao tác ghi lượt nghe nhưng chỉ đối soát với giây thực, bỏ cộng 2 phút khi hoàn thành — tránh cộng trùng với trình phát — nếu sự kiện phát bị mất, số phút sẽ thấp hơn thực tế.
- Ruling: Dùng chung trần 14.400 giây/ngày cho nghe và ghi âm — hai nguồn dùng chung bộ đếm — thời gian ghi âm vượt trần không tăng phút.
- Ruling: Cho phép thiếu ba trường mới trong kiểu tổng quan, luôn tính đủ trong computeProgressSummary — tương thích dữ liệu admin cũ ngoài phạm vi — nơi dùng dữ liệu cũ có thể hiển thị giá trị mặc định.
- Ruling: Giới hạn aria-valuenow ở mục tiêu và giữ phút thực trong nhãn — tránh vượt aria-valuemax — công cụ chỉ đọc giá trị số sẽ báo tối đa 100%.
- Ruling: Khóa giao dịch theo người và ngày trước khi gửi — tránh hai cron cùng gửi trước khi ghi nhật ký — giao dịch giữ kết nối trong lúc chờ dịch vụ gửi.

## Kiểm tra UI

- Kiểm tra thực tế trên build production (`http://localhost:8050`, Postgres + Mailpit local) bằng Playwright Chromium tại 375 / 768 / 1280 px:
  - `/settings` (375, 768, 1280 px): Đạt — không tràn ngang, 0 lỗi console/pageerror; chọn `10 phút`, bật nhắc học, đặt `20:30` và bấm **Lưu cài đặt** lưu thành công.
  - `/progress` (375, 768, 1280 px): Đạt — hiển thị thẻ **Mục tiêu hôm nay** (`0 / 10 phút`, `aria-valuemax="10"`), huy hiệu streak và nhãn ngày nghỉ tuần, 0 lỗi console/pageerror.
  - `/admin/dashboard` (375, 768, 1280 px): Đạt — hiển thị khối **Nhắc học hôm nay** và bấm **Gửi nhắc thử** gửi thành công email nhắc học thật (`Đến giờ luyện tiếng Anh cùng NóiĐi`) tới Mailpit của admin đang đăng nhập.
  - PWA endpoints: `/manifest.webmanifest` (200), `/sw.js` (200), `/icons/icon-192.png` (200).
- Xác minh ngoài sandbox: `npm run db:reset`, `npm run db:types`, `node scripts/agents/verify.mjs db`, `node scripts/agents/verify.mjs build` — toàn bộ ĐẠT.
