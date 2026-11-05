
## Codex · implement · 2026-11-05 08:48

### Các bước đã xong (số bước + file đã đổi)

Đã đánh `[x]` bước **4–8** trong `docs/work/E00-US04/cooking.md`.

- **4:** Xác minh `active-timer.ts` và test có sẵn; không sửa mã.
- **5:** Tạo `sentry-options.ts` + test, `instrumentation.ts`, `instrumentation-client.ts`, `global-error.tsx`.
- **6:** Tạo `ui/button-tones.ts`, `ui/button.tsx`; sửa `button-link.tsx`, `global-error.tsx`; tạo `dev/telemetry/{page.tsx,telemetry-panel.tsx,samples.ts,server-error/route.ts}`.
- **7:** Tạo `scripts/analytics/{dashboard-spec.mjs,posthog-dashboard.mjs}`, `dashboard-spec.test.ts`; sửa `package.json`.
- **8:** Tạo `docs/context/analytics.md`; sửa `architecture.md`, `design-system.md`.

Không cài gói, commit, push hoặc đổi nhánh.

### Lệnh xác minh

- `node scripts/agents/verify.mjs`: **đạt cả lint, types, test, schema, seed, skills, pipeline, build**. Build đạt khi các biến PostHog/Sentry để rỗng.
- Script dashboard thiếu biến: đúng mã thoát **1**, thông báo `Thiếu POSTHOG_PERSONAL_API_KEY hoặc POSTHOG_PROJECT_ID (xem docs/context/analytics.md)`.
- API giả lập: chạy hai lượt → **1 dashboard, 3 insight**; lỗi HTTP được báo, giới hạn body và che khóa.
- Tài liệu analytics: **4.130 byte**, dưới 5 KB.

### Chặn

### Ghi chú cho reviewer

- Chưa xác minh được PostHog/Sentry thật, upload source map và UI trong trình duyệt; cần kiểm ngoài sandbox.
- Node có cảnh báo `MODULE_TYPELESS_PACKAGE_JSON` khi script import `catalog.ts`; script vẫn chạy đạt.
- Ruling: Tạm dùng nút HTML ở bước 5 rồi chuyển sang `Button` ở bước 6 — component được tạo ở bước sau — kiểm tra trung gian chưa bao phủ `Button`, nhưng bản cuối đã kiểm.
- Ruling: Hiển thị status `0` khi fetch lỗi mạng — spec chưa nêu trường hợp này — có thể cần đổi câu thông báo sau review.

## Kiểm tra UI

Route `/dev/telemetry`, không có khóa PostHog/Sentry. Ảnh: `docs/work/E00-US04/screens/dev-telemetry-{375,768,1280}.png`.

| Khổ | Kết quả |
| --- | --- |
| 375 | Đạt. Lưới 1 cột (335px), không cuộn ngang. 11 nút cao 52 px. 9 nút sự kiện/phiên mẫu disabled, 2 nút lỗi bật. |
| 768 | Đạt. Lưới 2 cột (346px x 2), main 768 px. |
| 1280 | Đạt. Lưới 2 cột, main giữ max-w-3xl (768 px), không cuộn ngang. |

Chung: một h1, hai h2 (đúng thứ tự). Chữ tiếng Việt khớp spec. dl hiển thị PostHog/Sentry "Chưa cấu hình", Phiên bản `noidi@0.1.0+6be220b`, Môi trường `local`. Ghi chú "Thêm NEXT_PUBLIC_POSTHOG_KEY vào .env.local để bật." có mặt. `role="status"` có `aria-live="polite"`, rỗng lúc đầu.
- "Gây lỗi server": status "Đã gây lỗi server — xem Sentry"; request `/dev/telemetry/server-error` trả 500 (đúng).
- "Gây lỗi client": status "Đã gây lỗi client — xem Sentry".
- Console: chỉ 2 lỗi có chủ đích (500 và `lỗi client thử từ /dev/telemetry`). Không lỗi/cảnh báo khác.
- Chưa kiểm: thứ tự Tab/focus ring bằng bàn phím, màu computed, global-error.

Số chỗ lệch: nghiêm trọng 0, trung bình 0, nhẹ 0.

## Codex · --review · 2026-11-05 09:06

### Các bước đã xong (số bước + file đã đổi)

Cập nhật phần liên quan bước **3, 5, 6**, gồm 4 file:

- [track.ts](/D:/Workspace/Projects/noi-di/src/lib/analytics/track.ts) và [track.test.ts](/D:/Workspace/Projects/noi-di/src/lib/analytics/track.test.ts).
- [instrumentation-client.ts](/D:/Workspace/Projects/noi-di/src/instrumentation-client.ts).
- [telemetry-panel.tsx](/D:/Workspace/Projects/noi-di/src/app/dev/telemetry/telemetry-panel.tsx).

### Lệnh xác minh

- `node scripts/agents/verify.mjs`: **đạt** lint, types, test, schema, seed, skills, pipeline, build.
- Hai test mới kiểm tra thông báo khởi tạo, hủy đăng ký và xóa listener: **đạt**.
- Mô phỏng bootstrap: thiếu key không tải PostHog; có key khởi tạo bất đồng bộ; lỗi import/init được nuốt: **đạt**.
- `git diff --check`: **đạt**.

### Chặn

### Ghi chú cho reviewer

Tổng gzip từng chunk JS duy nhất được `.next/server/app/index.html` tham chiếu, build với biến PostHog/Sentry rỗng:

| Bản | Byte gzip |
| --- | ---: |
| Trước — `99ede95` | 413.652 |
| Sau sửa | 309.642 |
| Giảm | **104.010 (25,1%)** |

Sentry giữ import tĩnh theo quyết định #1. Số đo này chưa chứng minh mức tăng so với bản chưa có telemetry nằm trong ngân sách 80 KB. Chưa kiểm với tài khoản thật.

### Đã sửa theo review (số phát hiện → thay đổi)

- **#1 →** Tải động PostHog khi có key, bắt lỗi bất đồng bộ; thêm `subscribeAnalytics` và nối với `useSyncExternalStore` để panel cập nhật sau khởi tạo. Chỉ sửa phát hiện #1 theo bộ lọc mức độ và người sửa bạn yêu cầu.
