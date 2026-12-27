---
id: E08-US02
verdict: approved
round: 1
reviewer: claude
updated: 2026-12-27
---

# Review · E08-US02 · vòng 1

## Tóm tắt

Phần code, kiểm thử, cổng kiểm tra và runbook đạt; không có blocker hay major, còn 4 minor và 2 nit nên sửa nhưng không chặn merge. Vấn đề đáng sửa nhất: `/api/health` nuốt lỗi DB mà không ghi log, trong khi README bảo xem nguyên nhân ở log Vercel.

**`approved` chỉ áp dụng cho nội dung PR, không có nghĩa story đã xong.** AC 1, 2 và 4 còn phần làm tay trên Vercel/Neon mà agent không có quyền thực hiện. Không chuyển story sang `done` cho tới khi developer làm xong và điền hai bảng kết quả ở `README.md:233` và `README.md:275`.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. `main` tự triển khai, dịch vụ và biến tách staging | Phần repo đạt; cấu hình Vercel thật không kiểm được | README tiểu mục 1; `src/lib/ops/prod-env.mjs` cùng test; CLI với env trống thoát mã 1, báo đủ 11 biến bắt buộc |
| 2. Sao lưu tự động và đã thử khôi phục | Runbook đạt; **bật PITR và diễn tập trên production còn chờ developer** | Đã chạy các lệnh `pg_dump`, `create role`, `pg_restore` của README với dữ liệu local, vào container Postgres 17 tạm: không lỗi; migration 21/21, bài 2/2, policy RLS 80/80, có role `noidi_app`. Đây không thay cho lần diễn tập trên production |
| 3. Quy trình migration ghi rõ, không tự chạy từ nhánh story | đạt | README tiểu mục 3; diff không đụng CI. Trên DB trống thật, `db:migrate:status` báo 21 chờ áp và không tạo schema `meta`; sau `db:migrate` báo 0 |
| 4. Instant Rollback đã thử thật | Runbook đạt; **lần thử thật còn chờ developer** | README tiểu mục 4; `/api/health` trả `release` để đối chiếu |
| 5. Xem lại gói dịch vụ cho beta | đạt | README tiểu mục 6 đủ 4 dịch vụ, nêu giới hạn Hobby. Giá và hạn mức chưa được đối chiếu với trang nhà cung cấp |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | ĐẠT (riêng 3 file của story: 60/60) |
| build | ĐẠT (báo cáo implement chưa chạy mục này) |
| schema, seed, skills, pipeline | ĐẠT |
| db | **LỖI 1/27 file trên DB local**: `12_listen_pass.test.sql` ca 12 (có 3, cần 2). Không do story: diff không đụng `db/tests` hay `db/migrations`; ca này đếm toàn bảng và DB local đang có sẵn 1 dòng `listen_pass`. Chạy lại file đó trên DB sạch: 13/13 đạt |

Kiểm tra lúc chạy (`next start` từ bản build):

- DB tốt: `200`, `Cache-Control: no-store`.
- DB không kết nối được: `503`, `no-store`, body không có chi tiết lỗi hay chuỗi kết nối.
- Cùng một bản build trả 200 hoặc 503 tùy DB, và route không có trong `prerender-manifest.json`: không bị dựng tĩnh.
- `db:migrate:status` che mật khẩu ở cả phần userinfo lẫn `?password=`, kể cả trong thông báo lỗi kết nối.

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/app/api/health/route.ts:14`, `README.md:196` | `catch` bỏ lỗi hoàn toàn. Chạy thật với DB hỏng, log server không có dòng nào, nên hướng dẫn "xem nguyên nhân trong log của Vercel" không dùng được đúng lúc sự cố. | Ghi log phía server chỉ `error.code` (không ghi `message`, không ghi URL), hoặc sửa README cho đúng. Cooking đang cấm ghi `error.message`, nên log mã lỗi vẫn hợp lệ. | implementer | đã sửa |
| 2 | minor | `src/lib/ops/prod-env.mjs:52`, `README.md:158` | Nhận diện staging chỉ dựa vào chữ `staging` trong host hoặc tên DB. Host Neon thường là `ep-<tên ngẫu nhiên>`, nên dán nhầm URL staging vẫn có thể báo ĐẠT. Code đúng cooking, nhưng dễ gây yên tâm sai. | Ghi rõ giới hạn này trong README và yêu cầu đối chiếu endpoint với Neon Console. | điều phối viên | đã sửa |
| 3 | minor | `README.md:193` | Mẫu ghi `"release":"0.1.0+<sha>"`, giá trị thật là `noidi@0.1.0+<sha>`. Người vận hành đối chiếu chuỗi này khi rollback. | Sửa mẫu trong README; nên sửa cả giá trị giả ở `route.test.ts:12` cho giống thật. | implementer | đã sửa |
| 4 | minor | `db/scripts/lib.mjs:51`, `db/scripts/migrate.mjs:15` | Bỏ qua version có trong DB nhưng không có file ở checkout hiện tại. Chạy từ nhánh cũ hơn DB vẫn in "ĐẠT  DB đã ở migration mới nhất", dễ hiểu nhầm trước khi áp lên production. | Trả thêm `unknown` và in cảnh báo khi khác rỗng, kèm một test. | implementer | đã sửa |
| 5 | nit | `db/scripts/lib.mjs:39` | Phần che `?password=` mới thêm chưa có unit test (chạy tay thì đúng). | Thêm một ca test cho `redact`. | implementer | đã sửa |
| 6 | nit | `README.md:247` | Các lệnh `DATABASE_URL="<prod-url>" ...` để mật khẩu production lại trong lịch sử shell. | Gợi ý đọc URL từ file ngoài repo, như đã làm với `ops:check-env`. | điều phối viên | đã sửa |

Mốc diff của vòng này: `c02380678758b2b2882f0019bd0b619f92f9b074..53e415e4a33688ab05e1b7da854df5b4c7bb12a1`.

**Bảo mật:** không thấy khóa hay `.env` trong diff. Thông báo của `ops:check-env` chỉ nêu tên biến. `ops:check-env` là bước chạy tay, không tự chặn deploy; điều này đúng phạm vi cooking.

**Chưa kiểm:**

- Ruling "Vercel ngừng tự gán tên miền sau rollback": khớp hiểu biết của reviewer nhưng chưa đối chiếu tài liệu. Xác nhận khi thử rollback thật.
- Lệnh `npm run lesson -- publish <slug> --draft` với biến production: chưa chạy, và chưa xác nhận biến ở dòng lệnh thắng `.env.local`. Nên kiểm tra đích đến ở lần đưa bài đầu tiên.

## Việc developer phải làm trước khi đóng story

1. Đặt biến scope Production trên Vercel, chạy `ops:check-env` với cùng bộ giá trị, merge một thay đổi nhỏ và xem `/api/health` production.
2. Bật Neon PITR, khôi phục một lần vào DB tạm, điền bảng ở README tiểu mục 2.
3. Thử Instant Rollback thật, promote lại, điền bảng ở README tiểu mục 4.
4. Đưa một bài từ local lên production và xuất bản trong admin.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Không áp dụng | | | | Story không có thay đổi giao diện |
