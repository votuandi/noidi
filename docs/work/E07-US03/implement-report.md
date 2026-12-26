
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

## Sửa sau review vòng 1

- B1, B2 — Cron mỗi 5 phút, giữ ngày của giờ hẹn khi qua nửa đêm. Ghi và commit dòng `pending` trước khi gửi, không giữ giao dịch trong lúc gọi Push/SMTP. Chỉ chuyển sang email khi Push chắc chắn chưa gửi. Mất phản hồi thì giữ `pending` để chặn gửi lại.
- B3, M3 — Mỗi endpoint có một chủ. Kiểm tra đúng thiết bị trước khi cho tắt, đăng ký mới khi đổi tài khoản. Giữ 10 thiết bị mới nhất, gửi tối đa 3 Push đồng thời, đọc từng lô 200 người.
- B4, M1, M2 — API chỉ nhận audio, khóa theo người dùng, giới hạn giây bằng đồng hồ DB, tách thời gian qua nửa đêm và thống nhất lịch sử chuỗi 400 ngày. Ruling: Trừ dung sai đã dùng vào lần kế tiếp — tránh cộng thêm 5 giây mỗi lần gửi lặp — mốc last_activity_at có thể đi trước đồng hồ DB tối đa 5 giây.
- m1 — RPC dùng lại múi giờ Việt Nam cho cả phép lọc khi múi giờ đầu vào sai.
- Đạt cả 7 mục của `node scripts/agents/verify.mjs lint types test schema seed skills pipeline`. Trên bản sao schema Postgres tạm, 21/21 pgTAP và 19/19 test API/Push đã đạt, gồm 5 yêu cầu audio đồng thời và đổi tài khoản admin A → B. Đã dọn DB tạm. Chưa thử Push/SMTP thật trong vòng này.
- Lưu ý triển khai — Migration được sửa tại chỗ theo yêu cầu. DB đã áp bản cũ cần cập nhật schema trước khi chạy mã mới. DB local hiện tại được giữ nguyên.

## Sửa sau review vòng 2

- B4, M1 — Trình phát gửi `endedAtMs`. API giới hạn mốc kết thúc trong 60 giây gần nhất, bỏ dung sai 5 giây và chỉ cộng phần sau mốc đã ghi. Test xác nhận gói gửi lại cộng 0 giây, hai tab cộng tổng 20 giây, năm gói đồng thời cộng đúng 120 giây. Gói qua nửa đêm trễ 10 giây đưa ngày 25 lên 600 giây và ghi 5 giây cho ngày 26.
- B5 — Xét mục tiêu theo `target_date`, giữ chỗ duy nhất theo cả ngày hẹn và ngày gửi `local_date`. Đổi lịch 23:59 sang 00:05 sau lượt gửi lúc 00:00 chỉ phát sinh một lần gửi.
- M4 — Lỗi DNS hoặc từ chối kết nối cho phép gửi email dự phòng. Timeout sau kết nối TCP giữ `pending` để tránh gửi trùng.
- Đạt 7/7 mục của `node scripts/agents/verify.mjs lint types test schema seed skills pipeline`, 23/23 pgTAP và 40/40 test liên quan khi bật kiểm thử DB. Đã dọn DB tạm. Push/SMTP dùng mô phỏng. DB đã áp migration cũ cần cập nhật schema trước triển khai.
- Giới hạn của một mốc cuối duy nhất — gói đến sai thứ tự có thể mất phần phát chưa ghi trước mốc mới nhất.
