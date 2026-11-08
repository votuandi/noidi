---
id: E05-US01
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-08
---

# Review · E05-US01 · vòng 2

## Kết luận sau vòng 2

Reviewer vòng 2 nêu điều kiện duyệt: sửa #8 rồi chạy lại lint, types, test và e2e e05-us01. Điều phối viên đã sửa (commit sau `3924931`) và chạy đủ: lint, types, test, build đạt; e2e e05-us01 6/6 trên prod build 8071. Không còn blocker/major → **approved** (theo giới hạn 2 vòng của playbook, không mở vòng 3).

## Vòng 2 (mốc diff `6725ecc..HEAD`)

lint, types, test đạt (reviewer chạy). Phát hiện #1–#5 sửa đúng hướng, #6–#7 hoãn chấp nhận được. Có **1 major mới (#8)** do chính bản sửa #5 gây ra: ảnh chụp thiết bị cuối lượt lấy sau khi đã dừng mọi track; trên Safari/iOS tên thiết bị bị ẩn lúc không thu âm nên `deviceChanged` luôn true và phép kiểm luôn ra `stale`, không bao giờ `done` trên nền tảng story yêu cầu thử.

## Tóm tắt vòng 1

## Tóm tắt

Hàm thuần, hook Web Audio và UI làm đúng spec. Dọn track/AudioContext và chống race theo `runId` đều chặt, lint/types/test đạt, e2e 6/6 (điều phối viên chạy). Còn **1 major**: sau Ruling so thiết bị theo `label`, khi trình duyệt ẩn tên thiết bị (Safari/iOS sau khi tải lại hoặc chuyển trang, Chrome cấp quyền "chỉ lần này") thì kết quả cũ được giữ, và từ đó `devicechange` **không bao giờ** đánh dấu kết quả là cũ nữa. Người dùng tháo tai nghe vẫn thấy "Tốt", các chế độ shadow vẫn mở, trái AC 4. Sửa nhỏ, điều phối viên tự làm được. Các rủi ro Web Audio trên iOS cần đo trên iPhone thật trước khi đóng story.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Tính SNR; dưới ngưỡng thì cảnh báo, vẫn cho học tiếp | đạt | `mic-check.ts:30-37` (`snr < minSnrDb` → `noisy`); `modeAvailability` không khóa khi `noisy` (`mic-check.ts:38-40`); unit "summarizes all labels and the SNR boundary" (biên 14/15), "locks only simultaneous modes for speakers" |
| Bíp thu lại qua micro → "Đang dùng loa" + khóa shadow đồng thời; Nghe – nhắc lại vẫn dùng | đạt (logic), chưa kiểm được trên thiết bị thật | `use-mic-check.ts:192-223` (luồng thứ hai tắt AEC/NS/AGC, đo bin 1 kHz ±1); `detectLoopback` `mic-check.ts:26-29`; `shadowing-step.tsx:45-55`; e2e "đang dùng loa thì khóa shadow đồng thời…" (nhãn bơm qua sessionStorage). Nhãn thật trên laptop/iPhone chưa đo (xem #2) |
| Từ chối quyền → hướng dẫn bật lại cho Chrome và Safari | đạt | `mic-check-panel.tsx:33`, `content/shadowing.ts:77-82`; e2e "từ chối quyền thì hiện hướng dẫn Chrome và Safari" |
| Kết quả lưu trong phiên; đổi thiết bị thì kiểm tra lại | **đạt một phần** | Lưu phiên: `use-mic-check.ts:227-228`, khôi phục `:100-113`; e2e ca 1 (reload không gọi `getUserMedia`), ca 2 (`devicechange` → stale). Hở khi tên thiết bị bị ẩn, xem #1 |
| Xin micro với `echoCancellation`, `noiseSuppression` bật | đạt | `mic-check.ts:9`; unit "maps errors and enables voice processing"; e2e ca 1 kiểm `__gum[0].audio` |
| Kỳ vọng: xong trong 15 giây | đạt | Tổng ≈ 2 + 4 + 0,3 + 1,45 s cộng thời gian cấp quyền; e2e ca 1 `< 15_000` ms |
| Admin xem trước có bước kiểm tra | đạt | `preview/page.tsx` (diff); e2e "admin xem trước có bước kiểm tra micro" |

Trọng tâm review (plan mục 8):

- Unmount giữa chừng: `cleanup()` dừng track, đóng ctx, xóa timer và gọi `wake` để thoát vòng chờ (`use-mic-check.ts:16-25, 61-67`). Stream về muộn sau unmount bị dừng ở `acquire` (`:91`). E2E ca 1 kiểm mọi track `ended`. Đạt.
- AudioContext trong cử chỉ: tạo và `resume()` đồng bộ trong `start()` trước mọi `await` (`:83-85`). Đạt; trên iOS còn rủi ro, xem #2.
- sessionStorage lỗi: mọi truy cập nằm trong try/catch; `parseCheck` không ném lỗi và có unit cho các ca hỏng. Đạt.
- Không có micro / không có `mediaDevices`: `micErrorKind` + e2e `NotFoundError`; mount → `unavailable` (`:37`). Đạt.
- Audio bài đang phát: `querySelectorAll("audio").forEach(pause)` (`:82`); player nhận `onPause` nên cập nhật UI. Đạt, còn khe hở nhỏ ở #4.

Không sửa `src/features/player/**` và `src/content/player.ts`: đúng (diff chỉ có 2 trang, mỗi trang thêm import và một phần tử).

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT (reviewer chạy) |
| types | ĐẠT (reviewer chạy) |
| test | ĐẠT (reviewer chạy) |
| build | Reviewer không chạy (prod server đang dùng `.next`); điều phối viên ghi đạt trong implement-report |
| e2e `e05-us01` | Reviewer không chạy lại; điều phối viên ghi 6/6 trên prod build 8071 |

## Phát hiện

Số dòng `use-mic-check.ts` tính trong file (dòng 1 = `"use client"`).

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/shadowing/mic-check.ts:48`, `use-mic-check.ts:50-58` | `sameDevices` trả `true` khi `current.labels === ""`. Lúc khôi phục, hướng này là chấp nhận được (Ruling đã nêu cái giá). Nhưng `changed()` dùng cùng hàm nên trong suốt lần tải trang đó, **mọi** `devicechange` đều bị bỏ qua. Tình huống thực: iPhone/Safari kiểm với AirPods → "Tốt" → mở bài khác hoặc tải lại (sessionStorage còn trong tab, quyền Safari mặc định không lưu nên tên thiết bị bị ẩn) → tháo AirPods → vẫn "Tốt", chế độ shadow vẫn mở. Chrome với quyền "Chỉ lần này" cũng gặp. Như vậy AC "đổi thiết bị thì kiểm tra lại" không giữ trên nền tảng story yêu cầu thử (iPhone), và Ruling chưa ghi đúng cái giá này (Ruling chỉ nói "tải lại khi đã đổi tai nghe"). | Trong `changed()`: không so được (`current.labels === ""`) thì coi là đã đổi → `invalidate()`. Có sự kiện `devicechange` mà không xác minh được thì an toàn hơn khi bắt kiểm lại. Tách hàm thuần, ví dụ `deviceChanged(stored, current)` = `current.labels === "" \|\| stored.labels !== current.labels`, kèm unit test; giữ `sameDevices` nới lỏng cho lúc khôi phục. Ghi thêm vào Ruling: nếu trình duyệt không phát `devicechange` cho trang chưa có quyền thì vẫn còn hở; khi đó E05-US02 nên kiểm lại nhanh trước khi mở chế độ shadow. | điều phối viên | đã đóng — `use-mic-check.ts:56` dùng `deviceChanged`; unit test 3 ca (`mic-check.test.ts`). `sameDevices` chỉ còn lúc khôi phục |
| 2 | minor | `use-mic-check.ts:128-160, 189` | Tai nghe chỉ được suy ra từ việc "không nghe thấy bíp", và không có gì xác nhận bíp đã thực sự phát và luồng thu đang sống. Hai trường hợp sẽ ra "Tốt" sai trên loa: (a) iOS chuyển phiên âm thanh sang PlayAndRecord khi `getUserMedia` chạy, nên AudioContext đã tạo trước đó có thể chuyển sang `suspended`/`interrupted` (`ctx.currentTime` đứng yên, oscillator không phát); (b) trình duyệt bỏ qua `echoCancellation: false` (cần xác minh trên iOS Safari), AEC khử mất bíp. | Ngay trước khi lập lịch bíp: `if (ctx.state !== "running") await ctx.resume().catch(() => {})`; vẫn không `running` thì `phase "error"`, không kết luận "Tốt". Đọc `stream.getAudioTracks()[0].getSettings().echoCancellation` của luồng 2; nếu là `true` thì phép thử loa không tin được → báo lỗi hoặc ghi chú, không gắn "Tốt". Bắt buộc thử trên iPhone thật (laptop loa / tai nghe / iPhone loa) trước khi đóng story; ghi kết quả vào implement-report. | điều phối viên | đã đóng — kiểm `ctx.state` đúng (`:145-147`). Đồng ý phản biện về `getSettings().echoCancellation` (cần nhãn mới); giữ là việc đo trên iPhone thật, ghi vào implement-report khi có kết quả |
| 3 | minor | `mic-check-panel.tsx:18-34` | A11y: bấm "Kiểm tra micro" thì nút bị gỡ khỏi DOM, focus rơi về `body`. Lúc đó phím Space/S/R của player (`lesson-player.tsx` lắng nghe ở `window`, nhận phím khi focus ở nền trang) có thể phát lại audio bài ngay giữa phép đo bíp. Kết quả ở pha `done` không nằm trong live region, trình đọc màn hình không đọc nhãn "Tốt"/"Đang dùng loa". Các `<p role="status">` được chèn mới mỗi lần đổi pha, nên một số trình đọc màn hình không thông báo. | Giữ một vùng `role="status" aria-live="polite"` cố định trong panel, đổi nội dung theo pha (gồm cả nhãn kết quả). Khi `phase` đổi, chuyển focus tới tiêu đề panel (`tabIndex={-1}`); như vậy cũng tránh focus ở nền trang trong lúc đo. | điều phối viên | đã đóng — `mic-check-panel.tsx` vùng status cố định, focus h3; e2e `complete()` kiểm focus |
| 4 | minor | `use-mic-check.ts:82` | Audio bài chỉ bị tạm dừng một lần lúc bắt đầu. Trong 7 giây đo, người dùng vẫn bấm Play (hoặc phím tắt, xem #3) được, và tiếng bài lọt vào pha bíp/giọng. | Trước khi lập lịch bíp, tạm dừng `<audio>` thêm một lần nữa (1 dòng), hoặc lắng nghe `play` trên `document` (capture) trong lúc đo để dừng lại. | điều phối viên | đã đóng — `use-mic-check.ts:102` |
| 5 | minor | `use-mic-check.ts:50-53, 223-227` | `devicechange` xảy ra trong lúc đang kiểm tra bị bỏ qua (`running`), rồi snapshot lấy **sau** khi đo xong. Cắm tai nghe giữa chừng sẽ lưu kết quả đo bằng loa kèm danh sách thiết bị mới, và kết quả đó không bao giờ bị đánh dấu là cũ. | Thêm cờ ref `changedDuringRun`: `changed()` khi đang chạy thì bật cờ; cuối lượt có cờ → `phase "stale"`, không lưu. | điều phối viên | đã sửa nhưng gây hồi quy, xem #8 (đồng ý bỏ cờ vì lý do Safari) |
| 6 | nit | `mic-check.ts:26-29` | Đếm `loopbackMinFrames = 2` khung trên toàn cửa sổ, nên một tiếng gõ hoặc ho có năng lượng quanh 1 kHz cũng gây "Đang dùng loa" (lỗi theo hướng an toàn). | Khi hiệu chỉnh ngưỡng: yêu cầu khung vượt ngưỡng nằm trong ít nhất 2 xung khác nhau. | implementer (story sau) | hoãn — chấp nhận |
| 7 | nit | `mic-check.ts:8, 55`; `mic-check-panel.tsx:21-34`; `shadowing-step.tsx:18` | Dòng 200–370 ký tự (cùng phong cách với player nhưng khó review), `parseCheck` dồn mọi điều kiện vào một biểu thức. | Tách điều kiện của `parseCheck` thành vài dòng; tách nhánh pha trong panel thành hàm con. Không bắt buộc. | implementer | hoãn — chấp nhận |
| 8 | major | `use-mic-check.ts:166-171` (snapshot cuối), `mic-check.ts:50` | Bản sửa #5: `devices` cuối lượt lấy sau khi dừng mọi track và `ctx.close()`. Safari/iOS (quyền không lưu) ẩn nhãn khi không có luồng thu, nên `devices.labels === ""` → `deviceChanged(before, devices)` luôn true → mọi lượt kiểm kết thúc ở `stale`, không bao giờ `done`, không lưu. Chrome "chỉ lần này" ít bị, nhưng iPhone là nền tảng spec yêu cầu thử. Nếu `before` cũng rỗng thì cũng luôn `stale`. Chưa xác minh trên thiết bị thật (e2e dùng micro giả nên không bắt được). | Lấy `const devices = deviceSnapshot(await enumerateDevices())` **trước** khi dừng luồng 2 (ngay sau `measure` cửa sổ bíp) để nhãn còn hiện; chỉ so khi cả hai có nhãn: `before.labels !== "" && devices.labels !== "" && deviceChanged(before, devices)`; ngược lại lưu như thường. Thêm test: `enumerateDevices` trả nhãn rỗng lúc cuối vẫn ra `done`. | điều phối viên | mới → đã sửa (điều phối viên, sau vòng 2) — liệt kê thiết bị trước khi dừng luồng 2; hàm thuần `changedDuringCheck` chỉ kết luận đổi khi cả hai lần đều có tên, kèm unit test; lint/types/test/build đạt, e2e e05-us01 6/6 |

Đánh giá Ruling so theo `label` thay vì `deviceId`: **đồng ý về hướng**. `deviceId` đổi theo hồ sơ hoặc lần tải ở Safari, nên so theo id làm hỏng "lưu trong phiên". `label` ổn định, và Chrome có các mục "Default - …" nên đổi thiết bị mặc định vẫn bị bắt. Bỏ `counts` cũng hợp lý: chưa có quyền thì cả Chrome lẫn Safari chỉ trả một thiết bị mỗi loại, đếm số lượng không giúp gì. Lỗ hổng duy nhất là hàm nới lỏng bị dùng cả trong `devicechange` (#1). Ngoài ra tên thiết bị (có thể chứa tên chủ máy, ví dụ "AirPods của …") được lưu trong `sessionStorage`. Dữ liệu chỉ nằm trong máy, không gửi đi, chấp nhận được.

Đã kiểm, không có vấn đề: không nối nguồn micro tới `destination`; oscillator có ramp 10 ms và `disconnect` khi `onended`; bin `round(1000·2048/sampleRate)` ±1 phủ đúng búp chính; cửa sổ đuôi 500 ms đủ cho độ trễ Bluetooth 200–300 ms; dừng luồng 1 trước khi mở luồng 2; mọi màu/khoảng cách dùng token (`bg-bad/10`, `border-ink/10`, `size-*`), không có hex/px; icon `aria-hidden`; nhãn có chữ; `motion` tôn trọng `useReducedMotion`; `"use client"` chỉ ở hook/component, hai trang vẫn là server component.

Mốc diff vòng 1: `1379e24..6725ecc`; vòng 2: `6725ecc..HEAD`.

## Kiểm tra UI

Reviewer không mở lại Playwright MCP (trang cần đăng nhập). Dựa vào bảng của điều phối viên trong implement-report (prod build 8071, micro giả):

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Chưa kiểm tra | đạt | đạt | đạt | |
| Đang kiểm tra | đạt | đạt | đạt | Focus bị mất, xem #3 |
| Kết quả | đạt | đạt | đạt | Micro giả → "Đang dùng loa", 3 chế độ khóa |
| Từ chối quyền | đạt | — | — | |
