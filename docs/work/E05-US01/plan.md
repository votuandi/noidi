---
id: E05-US01
status: approved
updated: 2026-11-08
---

# Plan · E05-US01 · Kiểm tra micro và tai nghe

## 1. Hiểu story

Trước khi shadow, người học bấm một nút để app tự kiểm tra trong khoảng 10 giây: đo tiếng ồn nền (ngồi im 2 giây), đo âm lượng giọng (đọc một câu mẫu), rồi phát vài tiếng bíp ngắn và nghe xem micro có thu lại không (đang dùng loa hay tai nghe). Kết quả hiện thành nhãn Tốt / Ồn / Nhỏ quá / Đang dùng loa kèm cách khắc phục. Đang dùng loa thì khóa các chế độ shadow nói đồng thời, chế độ Nghe – nhắc lại vẫn mở. Từ chối quyền micro thì thấy hướng dẫn bật lại cho Chrome và Safari. Kết quả nhớ trong phiên trình duyệt (sessionStorage), đổi thiết bị âm thanh thì phải kiểm tra lại. Sau story: có component `ShadowingStep` (khung bước Shadowing + kiểm tra micro) dùng chung cho trang học và trang xem trước của admin; các chế độ shadow thật làm ở E05-US02..04.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | Trang học: tiêu đề + `LearnerPlayer` | Thêm khối bước Shadowing bên dưới player |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | Xem trước như người học: `LessonPlayer` | Thêm cùng khối bước Shadowing |
| `src/features/player/` | Trình phát (E03-US04) | Không sửa (E03-US03 đang làm song song ở đây) |
| `src/content/player.ts` | Chuỗi trình phát | Không sửa; chuỗi mới để ở `src/content/shadowing.ts` |
| `src/components/ui/button.tsx`, `src/features/admin/components/state-notice.tsx` | Nút, thông báo | Dùng lại |
| — | Chưa có thanh bước (E03-US02), chưa có `src/features/shadowing/`, chưa có code micro nào | Tạo mới |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Đặt "bước Shadowing" ở đâu khi chưa có thanh bước (E03-US02)? | Khối `ShadowingStep` (heading "Shadowing") đặt dưới player ở trang học và trang xem trước admin; E03-US02 sẽ chuyển nó vào thanh bước | Agent tự chọn (xem mục cuối) |
| 2 | Chế độ shadow chưa có — "khóa chế độ shadow" thể hiện thế nào? | Khối hiện danh sách 4 chế độ (Nghe – nhắc lại, Shadow có chữ, Shadow không chữ, Shadow cả đoạn) với trạng thái "Sắp có"; khi đang dùng loa, 3 chế độ shadow đồng thời hiện "Khóa: cần tai nghe". Logic khóa là hàm thuần `modeAvailability(result)` để E05-US02..04 dùng lại | Agent tự chọn |
| 3 | Thử tiếng bíp trên luồng có `echoCancellation` bật thì AEC sẽ xóa tiếng bíp → không phát hiện được loa | Đo ồn + giọng trên luồng có `echoCancellation`, `noiseSuppression`, `autoGainControl` bật (đúng AC, giống luồng ghi thật); riêng phép thử bíp mở luồng thứ hai có 3 cờ đó **tắt**, mở tuần tự (dừng luồng trước rồi mới mở luồng sau, vì iOS Safari tắt tiếng track cũ khi mở track mới) | Agent tự chọn, suy ra từ cách AEC hoạt động |
| 4 | Câu mẫu để đọc lấy từ bài hay cố định? | Câu cố định trong `src/content/shadowing.ts` ("Could you send me the updated report by Friday?") — không phụ thuộc dữ liệu bài, chạy được cả khi bài chưa có câu shadowing | Agent tự chọn |
| 5 | Ngưỡng SNR, âm lượng, phát hiện bíp? | Hằng số trong `mic-check.ts`: SNR tối thiểu 15 dB; giọng nhỏ khi mức giọng < −40 dBFS; bíp 3 xung 1 kHz… (chi tiết ở cooking). Chỉ chỉnh được bằng code, ghi chú cần thử trên máy thật | Agent tự chọn |
| 6 | "Lưu trong phiên" là gì? | `sessionStorage` của tab (mất khi đóng tab), không lưu DB. Kèm dấu vân tay thiết bị âm thanh; khác dấu → coi như chưa kiểm tra | Suy ra từ AC |
| 7 | "Đổi thiết bị âm thanh thì kiểm tra lại" — tự chạy lại hay yêu cầu bấm? | Sự kiện `devicechange` → xóa kết quả, hiện "Thiết bị âm thanh vừa thay đổi" + nút **Kiểm tra lại**. Không tự chạy vì `AudioContext` trên iOS cần cử chỉ người dùng | Agent tự chọn |
| 8 | Có ghi sự kiện analytics/DB không? | Không (story không yêu cầu, không có dữ liệu cần giữ) | Suy ra |

### Quyết định tự chọn — chưa được người dùng duyệt

Người dùng ủy quyền trước cho agent chạy hết playbook không hỏi lại. Các quyết định sau là lựa chọn khuyến nghị của agent; cần người dùng xem lại:

1. **Vị trí bước Shadowing** (câu 1): khối dưới player trên cùng trang học, không tạo route mới. Lý do: chưa có thanh bước; ít file, admin và người học dùng chung một component; E03-US02 chuyển vào thanh bước sau. Phương án khác: route `/lesson/[slug]/shadowing` riêng.
2. **Hiển thị khóa chế độ** (câu 2): danh sách 4 chế độ "Sắp có" + trạng thái khóa khi dùng loa. Lý do: AC khóa chế độ kiểm được ngay mà không phải làm trước E05-US02.
3. **Hai luồng micro** (câu 3): luồng thử bíp tắt AEC/NS/AGC. Lý do: với AEC bật, bíp bị khử nên gần như không bao giờ phát hiện được loa. Luồng dùng để đo giọng (và sau này để ghi) vẫn bật `echoCancellation`, `noiseSuppression` theo AC.
4. **Câu mẫu cố định** (câu 4).
5. **Ngưỡng** (câu 5): giá trị khởi điểm, chưa hiệu chỉnh bằng thiết bị thật — cần người dùng thử trên laptop + iPhone.
6. **Không tự chạy lại khi đổi thiết bị** (câu 7): chỉ báo và yêu cầu bấm.
7. **Kết quả "Ồn"/"Nhỏ quá" chỉ cảnh báo**, vẫn cho học tiếp (đúng AC); không chặn chế độ nào.
8. **Cổng duyệt plan/cooking**: agent tự duyệt theo ủy quyền.

## 4. Phạm vi

**Trong phạm vi:**

- `src/features/shadowing/mic-check.ts` (hàm thuần: đo mức, SNR, phân loại, phát hiện bíp, dấu vân tay thiết bị, đọc/ghi kết quả phiên, khóa chế độ) + unit test.
- `src/features/shadowing/use-mic-check.ts` (hook client chạy quy trình Web Audio) và component `mic-check.tsx`, `shadowing-step.tsx`.
- Xin quyền kèm giải thích; hướng dẫn bật lại cho Chrome và Safari (desktop + iPhone); thông báo không có micro / trình duyệt không hỗ trợ.
- Gắn vào trang học và trang xem trước admin.
- E2E Playwright với micro giả của Chrome; chặn quyền bằng init script.

**Ngoài phạm vi:**

- Các chế độ shadow thật, ghi âm WAV, chấm điểm (E05-US02..05, E06).
- Thanh bước bài học (E03-US02).
- Lưu kết quả kiểm tra vào DB, analytics.
- Thử trên iPhone thật qua link staging (staging là E08-US01, chưa có) → việc còn lại cho người dùng.

**Anti-goal:** người học dùng loa ngoài vẫn được vào shadow đồng thời mà không bị báo, hoặc người đeo tai nghe bị báo nhầm "Đang dùng loa" và bị khóa oan.

## 5. Giải pháp

Hook `useMicCheck` điều khiển máy trạng thái `idle → requesting → noise (2 s) → voice (≤ 4 s) → beep (~1.5 s) → done | denied | unavailable | error`. Mỗi pha đọc `AnalyserNode` theo khung (requestAnimationFrame hoặc setInterval 50 ms); số liệu thô đưa vào hàm thuần để tính: mức ồn nền (trung vị RMS dBFS), mức giọng (trung bình 30 % khung to nhất), SNR = giọng − ồn; phát hiện bíp bằng năng lượng bin FFT tại tần số bíp so với lúc im lặng ngay trước bíp. Kết quả gồm cờ `speaker`, `noisy`, `quiet` và nhãn chính theo ưu tiên Đang dùng loa > Nhỏ quá > Ồn > Tốt; giao diện hiện mọi cờ kèm cách khắc phục.

Kết quả ghi `sessionStorage` cùng dấu vân tay thiết bị (deviceId đầu vào/đầu ra; nếu trình duyệt trả id rỗng thì so số lượng theo loại). Khi mở lại trang trong cùng tab và dấu khớp → hiện kết quả cũ, có nút **Kiểm tra lại**. `devicechange` → xóa kết quả.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Thử bíp trên luồng AEC bật | AEC khử tiếng bíp do chính trang phát → phát hiện loa không tin cậy |
| Dựa vào `enumerateDevices` (tên thiết bị chứa "headphone") | Tên không chuẩn, Safari không liệt kê đầu ra, tai nghe Bluetooth có thể vẫn dùng loa |
| Lưu kết quả vào DB/`localStorage` | AC nói lưu trong phiên; thiết bị đổi thường xuyên giữa các phiên |
| Thư viện đo âm thanh ngoài | Web Audio đủ dùng; không thêm phụ thuộc |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** không có bảng mới. `sessionStorage["noidi:mic-check:v1"]` = `{ result, devices, checkedAt }`.
- **API / server:** không có.
- **UI:** khối "Shadowing": (1) giới thiệu + lý do cần micro + nút **Kiểm tra micro**; (2) đang kiểm tra: bước hiện tại (Giữ im lặng… / Đọc câu sau… / Đang phát tiếng bíp…), thanh mức âm, tiến độ 3 bước; (3) kết quả: nhãn chính có icon, danh sách cờ + cách khắc phục, chỉ số SNR, nút **Kiểm tra lại**; (4) bị từ chối: hướng dẫn Chrome / Safari macOS / Safari iPhone + **Thử lại**; (5) không có micro / không hỗ trợ; (6) danh sách chế độ với trạng thái khóa.
- **Dịch vụ ngoài, biến môi trường:** không có.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Tính SNR; dưới ngưỡng thì cảnh báo, vẫn cho học tiếp | `summarize()` tính `snrDb`; `snrDb < 15` → cờ `noisy`, nhãn "Ồn" + cách khắc phục; không chặn chế độ nào | unit (`classify`, `snrDb`); e2e: kết quả có dòng SNR, chế độ Nghe – nhắc lại không khóa |
| Phát hiện bíp thu lại → "Đang dùng loa", khóa shadow đồng thời; Nghe – nhắc lại vẫn dùng | `detectLoopback()` + `modeAvailability()` | unit (phổ có/không có bíp; availability); e2e: giả lập kết quả loa qua sessionStorage → thấy nhãn + 3 chế độ khóa, Nghe – nhắc lại không khóa |
| Từ chối quyền → hướng dẫn Chrome và Safari | Bắt `NotAllowedError`/`SecurityError` → khối hướng dẫn 3 nền tảng | e2e: init script cho `getUserMedia` reject `NotAllowedError` → thấy "Chrome" và "Safari" |
| Kết quả lưu trong phiên; đổi thiết bị thì kiểm tra lại | sessionStorage + dấu thiết bị + `devicechange` | unit (`sameDevices`, `readStored` hỏng/khác phiên bản); e2e: chạy kiểm tra, tải lại → kết quả còn; phát `devicechange` → thấy "vừa thay đổi" |
| Xin micro với `echoCancellation`, `noiseSuppression` bật | Hằng `VOICE_CONSTRAINTS` | unit (hằng); e2e: init script ghi lại constraints của lần gọi đầu |
| Kỳ vọng: xong trong 15 giây | Tổng thời lượng pha ≤ 2 + 4 + 2 s + khởi động | e2e: đo từ bấm đến kết quả < 15 s với micro giả |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Rời trang / unmount giữa chừng | Dừng mọi track micro, đóng `AudioContext`, hủy timer; đèn micro tắt | unit hook khó → review code + e2e: sau kết quả, `getTracks().every(readyState==="ended")` qua stub ghi track |
| `AudioContext` bị suspended (iOS, chưa có cử chỉ) | Tạo/resume context ngay trong handler bấm nút | review code |
| sessionStorage lỗi (Safari private, JSON hỏng) | Bỏ qua, coi như chưa kiểm tra, không crash | unit `readStored` |
| Không có micro / trình duyệt không có `mediaDevices` (http không an toàn) | Thông báo riêng, không treo ở "đang kiểm tra" | unit phân loại lỗi; e2e stub `NotFoundError` |
| Audio bài đang phát khi thử bíp | Tạm dừng mọi `<audio>` trên trang trước khi kiểm tra để không báo loa nhầm | review code |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Ngưỡng chưa hiệu chỉnh → báo nhầm | Hằng số tập trung một chỗ; người dùng thử laptop + iPhone; ghi việc còn lại |
| Tai nghe Bluetooth trễ 200–300 ms | Cửa sổ nghe kéo dài 500 ms sau xung cuối |
| Micro giả Chrome tự phát tiếng bíp → e2e không xác định nhãn | E2E không khẳng định nhãn cụ thể từ micro giả; khẳng định "có một trong 4 nhãn"; nhãn cụ thể kiểm bằng unit + sessionStorage giả |
| Merge chạm E03-US03 | Không sửa `src/features/player/` và `src/content/player.ts`; chỉ thêm 1 dòng ở 2 trang |

## 10. Chia bước lớn

1. Hàm thuần + unit test (`mic-check.ts`).
2. Hook Web Audio + component kết quả/hướng dẫn + chuỗi `src/content/shadowing.ts`.
3. Gắn vào trang học, trang xem trước.
4. E2E `tests/e2e/e05-us01-mic-check.spec.ts`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không cần
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
