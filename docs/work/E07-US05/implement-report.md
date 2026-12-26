# E07-US05 · Báo cáo triển khai · 2026-12-26

## Phạm vi và kiểm tra từng bước

1. Tạo migration đúng mục 4 và 14 kiểm tra pgTAP về bảng, ràng buộc, RLS và quyền ghi. `node scripts/agents/verify.mjs lint` đạt.
2. Tính chỉ số theo ngày Việt Nam, lọc, sắp xếp và che email. `learners-metrics.test.ts` đạt 5/5.
3. Thêm DAL kiểm tra admin trước truy vấn, dùng `system()` cho chỉ số và tiến độ, `withUser` cho nhật ký. `learners.test.ts` đạt 5/5.
4. Dùng lại `adminCopy.learners`, thêm nội dung tiếng Việt và mục menu. Đã thu hẹp kiểu summary theo các trường tổng hợp mà trang dùng và chạy lại 10 test bước 2–3. `verify.mjs types` đạt.
5. Thêm ba ô chỉ số trên dashboard, tải song song với hai chỉ số sẵn có. `verify.mjs types` đạt.
6. Thêm danh sách dạng thẻ/bảng, bộ lọc, tìm kiếm, sắp xếp và lịch sử xóa. `nav.test.ts` đạt 7/7.
7. Xác thực admin, kiểm tra tài khoản đích và email, gọi `deleteUserAccount`, ghi nhật ký và làm mới hai trang. `actions.test.ts` đạt 11/11.
8. Thêm trang chi tiết, biểu đồ 8 tuần, thống kê tổng hợp và thẻ xác nhận xóa hai bước.

## Quyết định

Ruling: Làm tròn phút trung bình đến phút gần nhất và trả 0 khi chưa có hoạt động — mục 6 chưa quy định số chữ số thập phân — có thể mất phần lẻ dưới một phút.

Ruling: Truyền ngày Việt Nam từ ứng dụng vào SQL và giới hạn cửa sổ từ hôm nay trừ 6 đến hôm nay — dùng chung mốc options.now cho kiểm thử, danh sách và chi tiết — lệch đồng hồ ứng dụng và DB có thể làm khác kết quả quanh nửa đêm.

Ruling: Chuẩn hóa email bằng cách bỏ khoảng trắng hai đầu và chuyển về chữ thường — tránh lỗi khi nhập lại, áp dụng giống nhau ở client và server — không phân biệt địa chỉ chỉ khác chữ hoa và chữ thường.

Ruling: Báo riêng trường hợp tài khoản đã xóa nhưng ghi nhật ký thất bại và vẫn làm mới hai trang — bước 7 dùng hai giao dịch riêng nên không thể hoàn tác lần xóa nếu ghi log lỗi — có thể thiếu bản ghi kiểm toán và cần đối soát thủ công.

## Giới hạn xác minh

**chưa xác minh được DB**. `docker info` bị từ chối truy cập `/var/run/docker.sock`. Chưa chạy `npm run db:reset`, `npm run db:types`, `npm run db:check` hay `node scripts/agents/verify.mjs db`. Chưa áp dụng migration, chạy pgTAP, tái tạo kiểu DB hoặc kiểm tra giao diện với dữ liệu thật. Lệnh dành cho điều phối viên theo mục 9 trên DB phát triển ngoài sandbox:

```sh
npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db
```

## Xác minh cuối

- `node scripts/agents/verify.mjs lint types test` trả mã 1. Lint và types đạt, test chưa đạt.
- Chạy trực tiếp `node node_modules/vitest/vitest.mjs run` cho kết quả 1.039 đạt, 10 bỏ qua, 4 lỗi ngoài phạm vi story. Một test ZIP không gọi được Python, ba test S3 hết thời gian khi khởi tạo máy chủ. Kiểm tra độc lập bằng Node xác nhận `spawnSync python3 EPERM` và `listen EPERM 127.0.0.1` trong sandbox.
- Chạy lại cùng lúc bốn file test metrics, DAL, nav và action đạt 28/28. `git diff --check` đạt.
- Đã đánh dấu bước 1–7. Bước 8 đã triển khai, giữ ô trống vì điều kiện toàn bộ test đạt chưa thỏa. Cần chạy lại `node scripts/agents/verify.mjs lint types test` trong môi trường cho phép Node gọi Python và mở máy chủ localhost trước khi đánh dấu bước 8.
- Không commit, không push, không sửa các thay đổi có sẵn ngoài phạm vi story.

## Xác minh của điều phối viên

- `node scripts/agents/verify.mjs` (sandbox): `lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline` đều **ĐẠT**.
- `node scripts/agents/verify.mjs build` (ngoài sandbox cho Google Fonts): **ĐẠT**.
- `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db`: migration `20261226163000_admin_account_deletion_log.sql`, `src/lib/db/types.ts`, và toàn bộ pgTAP (`23_admin_account_deletion_log.test.sql`) đều **ĐẠT**.
- `node scripts/agents/verify.mjs types` sau `db:types`: **ĐẠT**.

## Kiểm tra UI

Kiểm tra thực tế trên bản production build (`next start`) với dữ liệu seed (admin + 2 người học mẫu) bằng Playwright tại 3 kích thước `375 px`, `768 px`, `1280 px` (ảnh lưu tại `docs/work/E07-US05/screens/`, không commit):

- `/admin/dashboard` (375 / 768 / 1280 px): **Đạt** — hiện đủ 3 ô chỉ số beta (Người học 7 ngày, Giữ chân ngày 7 kèm nhãn Đạt mục tiêu + icon, Phút học trung bình), menu trái có mục **Người học**, 0 lỗi console, không tràn ngang.
- `/admin/learners` (375 / 768 / 1280 px): **Đạt** — 375 px hiển thị dạng thẻ gọn, 768/1280 px hiển thị bảng đầy đủ, chip lọc "Tất cả" / "Chưa học 3 ngày", tìm theo email, sắp xếp và mục Lịch sử xóa tài khoản rõ ràng, 0 lỗi console, không tràn ngang.
- `/admin/learners/[id]` (375 / 768 / 1280 px): **Đạt** — hiển thị thông tin cơ bản, ghi chú quyền riêng tư, 4 thẻ tổng quan tuần, biểu đồ 8 tuần (`WeeklyCharts`), top âm yếu & lỗi nghe (không lộ bài viết/bản ghi/đáp án), và thẻ Xóa tài khoản, 0 lỗi console, không tràn ngang.
