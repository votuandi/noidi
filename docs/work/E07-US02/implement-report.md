## E07-US02 · 26/12/2026

Đã hoàn thành và đánh dấu [x] cả 6 bước theo thứ tự.

1. SM-2, bộ lọc, hàng đợi và nội dung tiếng Việt đạt 21 test.
2. DAL, dữ liệu cũ và số thẻ đến hạn đạt 2 test.
3. API đánh giá và xóa từ đạt 17 test.
4. Điều hướng và proxy đạt kiểm tra kiểu.
5. Phiên ôn và luyện phát âm đạt kiểm tra kiểu.
6. Trang Sổ từ và phiên ôn đạt 5 test component.

### Ruling

- Ruling: Dùng `profile.speak_level` và gọi `getActiveSpeechThresholds()` song song với truy vấn người học — schema không có `profile.level`, hàm tự truy vấn cấu hình — nếu thiếu mức nói, ngưỡng mặc định có thể chưa phù hợp.
- Ruling: Dùng đường dẫn tương đối trong các module chạy bằng Vitest — Vitest không phân giải alias `@/` — cần cập nhật import khi di chuyển file.
- Ruling: Dùng Vitest và React DOM Server, mô phỏng hook và gọi trực tiếp hàm xử lý nút — thiếu Testing Library và jsdom, sandbox chặn Chromium — chưa xác minh tương tác DOM, bố cục, âm thanh và micro trên trình duyệt thật.

### Xác minh

Chạy chung 6 file của story đạt 45/45 test. Lệnh `node scripts/agents/verify.mjs` trả mã 1, xem [verify.log](./verify.log). Lint, types, schema, seed, skills và pipeline đạt.

- Vitest toàn dự án có 1.087 test đạt, 10 bỏ qua và 4 lỗi ngoài story. Khi chạy trực tiếp, một test ZIP gặp `spawnSync python3 EPERM`, ba test S3 hết thời gian chờ khi khởi tạo máy chủ.
- Build trực tiếp bằng Turbopack bị sandbox chặn mở cổng (`Operation not permitted`). Thử thêm Webpack cũng thất bại vì đầu ra TypeScript `--showConfig` rỗng. Chưa xác minh được bản build.

### Xác minh điều phối viên & Kiểm tra UI

- `node scripts/agents/verify.mjs`: đạt toàn bộ 8/8 mục (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`).
- Playwright E2E (`tests/e2e/e07-us02-vocab-notebook.spec.ts`): 1/1 đạt, 0 lỗi console, 0 lỗi pageerror.
- Kiểm tra UI (375 / 768 / 1280 px):
  - `/vocab` (danh sách sổ từ): đạt trên 375 / 768 / 1280 px; đã sửa `AppNav` thêm `overflow-x-auto` để 4 mục điều hướng không chạm avatar trên 375 px.
  - `/vocab?mode=review` (mặt trước & mặt sau thẻ ôn): mặt trước không lộ chữ/nghĩa, mặt sau đủ từ/IPA/nghĩa/câu tô sáng/4 nút SM-2 + nút đọc to; đã thay `<progress>` mặc định bằng thanh tiến độ `bg-mist` / `bg-azure` đồng bộ design system.
