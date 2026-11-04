---
id: E00-US03
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-04
---

# Review · E00-US03 · vòng 2

## Tóm tắt

Vòng 2 chỉ đọc diff `fc84c31..HEAD` (commit `d8fcbbb fix(E00-US03): address review round 1` và `471c2d7` ghi PR). Phát hiện major #1 đã sửa theo phương án A (người dùng chọn). Bucket `recordings` chỉ còn policy `insert` cho `authenticated`, nên người dùng không tự tải và không tự ký URL được. URL ký ≤ 1 giờ và việc xóa chỉ làm ở server bằng khóa secret, có pgTAP chứng minh. Các minor và nit còn lại đã sửa hoặc đã ghi chú. Không còn blocker hay major → **approved**.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1 · Mọi bảng trong Mô hình dữ liệu có migration và RLS | đạt | Như vòng 1; bổ sung `02_user_data.test.sql:177-182` (nhánh `with check` của policy update: A không chuyển dòng sang B ở `profile`, `vocab_item`) |
| 2 · `lessons` công khai; `recordings` riêng tư, `user_id/`, chỉ qua URL ký ≤ 1 giờ | đạt | `20261103120100_rls_and_storage.sql:70-85` (chỉ còn policy `insert`, comment giải thích lý do); `03_storage.test.sql:16-23` ("A không đọc trực tiếp được bản ghi nào, kể cả của mình", "A không xóa được bản ghi của B", "A không tự xóa bản ghi (xóa ở server)"); `src/lib/supabase/recordings.ts:29-34` (JSDoc: chỉ gọi ở server với khóa secret, `userId` lấy từ phiên). Điều phối viên đã kiểm qua Storage API thật: người dùng upload được; người dùng sign/download/remove đều lỗi; server ký 1 giờ thì fetch trả 200; server remove được. Quyết định ghi ở `plan.md` #13 và `docs/context/architecture.md:51` |
| 3 · Lệnh seed tạo 2 bài mẫu đầy đủ | đạt | Như vòng 1; IPA đổi sang giọng Mỹ, `seed-sql.mjs --check` vẫn ĐẠT |
| 4 · Kiểu TS sinh từ DB, CI báo lệch | đạt | Như vòng 1; CI lần push trước xanh cả `web`, `pipeline`, `db` (theo điều phối viên); `db-types --check` vẫn ĐẠT sau khi đổi check `audio_path` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | ĐẠT |
| seed | ĐẠT |
| db (pgTAP + kiểu DB) | ĐẠT (sau `db reset` với migration mới) |
| build, schema, pipeline | ĐẠT (điều phối viên chạy `verify.mjs` đầy đủ; vòng này không đổi file liên quan) |

## Phát hiện vòng 1 — trạng thái

| # | Mức | Vị trí | Trạng thái | Ghi chú |
| --- | --- | --- | --- | --- |
| 1 | major | `rls_and_storage.sql` policy select/delete `recordings` | đã sửa | Phương án A: bỏ policy `select`/`delete`, giữ `insert`; test 03 khẳng định chủ nhân cũng không đọc/xóa trực tiếp; JSDoc và tài liệu cập nhật |
| 2 | minor | `02_user_data.test.sql` thiếu test `with check` của update | đã sửa | `throws_ok` cho `profile`, `vocab_item`; thêm test `audio_path` có thư mục con → `23514`; `plan(55)` |
| 3 | minor | `03_storage.test.sql` thiếu test chủ nhân tự xóa | không còn áp dụng | Theo phương án A chủ nhân không được xóa; test mới kiểm điều ngược lại (dòng 23) |
| 4 | minor | IPA kiểu Anh trong bài `en-US` | đã sửa | 25 giá trị đổi sang IPA Mỹ (`ˈjestərdeɪ`, `ˈfloʊ`, `ˈæsk`, `ˈpoʊst`, `ˈtuːzdeɪ`, `ˈʃer`, `ər`…); `ɑː` có dấu dài là quy ước từ điển Mỹ phổ biến, chấp nhận; `seed.sql` sinh lại |
| 5 | minor | Người dùng tự ghi điểm | ghi chú, hoãn | `architecture.md:52`: story chấm điểm chuyển ghi điểm sang server/service role |
| 6 | nit | Comment sai tên migration | đã sửa | `core_schema.sql:4` |
| 7 | nit | `lib.mjs` chỉ đọc `SUPABASE_URL` | đã sửa | Dùng `NEXT_PUBLIC_SUPABASE_URL` khi thiếu `SUPABASE_URL` (`lib.mjs:62`) |
| 8 | nit | `db-types.mjs` nuốt lỗi CLI | đã sửa | Nối 5 dòng cuối stderr (`db-types.mjs:12-14`) |
| 9 | nit | Check `audio_path` lỏng | đã sửa | Regex `^<user_id>/[A-Za-z0-9_-][A-Za-z0-9._-]*\.wav$` khớp `recordingPath()` (không nhận tên bắt đầu bằng `.`, thư mục con, thiếu đuôi); `user_id::text` chỉ gồm hex và `-` nên ghép vào regex an toàn |
| 10 | nit | Bước 6 chưa tick | đã sửa | `cooking.md:293` |

## Phát hiện mới (vòng 2)

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa |
| --- | --- | --- | --- | --- | --- |
| 11 | nit | `src/lib/supabase/recordings.ts:29-34` | Không có policy `select`/`update` thì upload `recordings` với `upsert: true` từ trình duyệt sẽ bị từ chối (upsert cần select + update). Story ghi âm (E03) dễ vấp chỗ này. | Thêm vào JSDoc hoặc `architecture.md` một câu: "upload bản ghi không dùng `upsert`; mỗi lượt một tên file mới". Có thể làm ở story ghi âm. | điều phối viên |

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| — | — | — | — | Story không có giao diện. |

> Điều phối viên: nit #11 đã sửa — thêm chú thích ở `recordingPath()` (không dùng `upsert`, mỗi lượt ghi một tên file mới).
