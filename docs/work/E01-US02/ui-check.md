# Kiểm tra UI E01-US02 (tab Audio)

Công cụ: Playwright MCP không khởi động được (thiếu Chrome tại /opt/google/chrome), nên chạy script Playwright (Chromium đóng gói của repo) với cùng quy trình: đăng nhập bằng mã 6 số, cấp admin, chụp, đọc DOM/computed style, thu console. Admin đã revoke sau khi xong. Không sửa code ứng dụng.

Ảnh: `docs/work/E01-US02/screens/audio-<slug>-<375|768|1280>.png` (full page).

## Bảng trang x khổ

| Trang | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| /admin/lessons/e2e-us02-ui/audio (có audio, 2 cảnh báo, chưa duyệt) | Đạt: một cột, không cuộn ngang (scrollWidth 375), nút Nghe thử rộng đủ dòng, thứ tự khối đúng wireframe | Đạt: không cuộn ngang | Đạt: hàng giọng + Nghe thử cùng dòng, ô nghỉ/tốc độ 2 cột, báo cáo lưới 2 cột |
| /admin/lessons/standup-update-a2/audio (khóa) | Đạt: "Duyệt kịch bản trước khi tạo audio." + "Mở tab Kịch bản", badge "Chưa có audio" | Đạt | Đạt |

Đã đối chiếu chữ: toàn bộ chuỗi trong spec khớp (Tạo audio, Nhà cung cấp TTS, Priya · en-IN · Ấn Độ, Nghe thử, Nghỉ giữa lượt nói (ms), Tốc độ đọc, 0% (mặc định), Tạo lại audio, Nghe audio, Báo cáo audio, "— ngoài khung" màu warn, Kiểm tra khi nghe + 3 mục, Lý do chấp nhận cảnh báo, Duyệt audio, Lời thoại và thời điểm `0:05,4`, Lịch sử lượt chạy với dòng "Giả lập (test) · A: …, B: … · nghỉ 400 ms · tốc độ 0% (mặc định) · 44,2 giây · 236 từ/phút · 2 cảnh báo"). Số dùng dấu phẩy, dấu trừ U+2212. Computed style: h2 và dd Bricolage 24px/700 màu ink (rgb 10,34,89), dt 14px ink-soft, nút Tạo lại audio xanh, Duyệt audio cam.

## A11y
- Nút nghe thử có tên accessible: "Nghe thử giọng của Priya", "Nghe thử giọng của Alex" (xác nhận sau sửa button.tsx chuyển tiếp aria-label).
- Không có button/link/select/input không tên. Focus nhìn thấy (outline solid 3px) trên các điều khiển Tab đi qua; thứ tự Tab: điều hướng, tab bar, nhà cung cấp, giọng...
- Vùng chạm: mọi nút/select/input >= 44 px. Chỉ ô checkbox 20 px, nhưng `label` bọc có `min-h-11` nên vùng bấm đạt.
- Ảnh 375 có biểu tượng tròn "N" đè lên khối Alex (nút dev của Next.js), không phải lỗi ứng dụng.

## Console / mạng
- Không có console error/warning.
- Request `audio/file/audio.m4a?v=...` báo `net::ERR_ABORTED` 3-4 lần: do `preload="metadata"` huỷ range request khi điều hướng/đổi trang, không phải lỗi. Không có HTTP >= 400.

## Phát hiện

| Mức | Phát hiện | Vị trí | Đề xuất |
| --- | --- | --- | --- |
| Minor | Cảnh báo từ pipeline dùng dấu chấm: "Thời lượng 44.2 giây ngoài khoảng 60–120 giây của B1" trong khi dòng số liệu hiển thị "44,2". Không nhất quán dấu thập phân. | message cảnh báo sinh ở pipeline (chuỗi "ngoài khoảng"), hiển thị ở `src/features/admin/components/audio-report.tsx` | Format số trong chuỗi cảnh báo bằng dấu phẩy ở nơi sinh, hoặc ghi nhận là chấp nhận được vì là chuỗi lưu trong report.json |
| Minor | Ô "Lý do" ở 1280 hẹp hơn các ô khác (khoảng 670 px, không full-width cột) vì `label` là inline-flow bên trong form giới hạn; ở 375 thì full. | `src/features/admin/components/audio-approve-panel.tsx:30` | Cho label `block`/`flex flex-col` hoặc để như hiện tại nếu cố ý |
| Minor | Tên lựa chọn tốc độ dùng U+2212 ("−20%") còn spec ví dụ ghi `-10%` (hyphen). Phù hợp quy ước dấu trừ chung của spec, chỉ ghi nhận. | `src/features/admin/components/audio-run-panel.tsx` (rateOption) | Không cần sửa |

Số chỗ lệch: Critical 0, Major 0, Minor 3.

Chưa kiểm (không tái tạo được an toàn): trạng thái đang tạo, lỗi lượt chạy, audio cũ, đã duyệt, cờ tắt, hộp xác nhận "Tạo lại" (tránh chạy lại trên bài thật).
