---
id: E01-US05
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-06
---

# Review · E01-US05 · vòng 2

## Tóm tắt

Bản sửa vòng 1 bịt được lỗ hổng #1. Người học giờ chỉ tự tạo được `lesson_progress` cho bài published (policy insert dùng `lesson_is_published`), và trigger `lesson_progress_keep_keys` không cho đổi `user_id`/`lesson_id` của dòng đã có. Vì vậy cách duy nhất để có progress cho bài archived là đã học bài đó khi nó còn published, đúng với AC4 và AC5. Có thêm pgTAP cho cả hai hướng tấn công và cho trường hợp người đang học dở vẫn cập nhật được tiến độ. Vòng này không phát sinh blocker hay major; chỉ thêm hai nit về hàm security definer và trigger, cả hai không cần sửa.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Chỉ admin xem và đổi trạng thái; kiểm ở server | đạt | Như vòng 1; thêm pgTAP "người học không sửa thẳng bảng lesson" (`07:47`) |
| 2. Xuất bản chỉ khi đủ checklist, nguồn, giấy phép; NC bị chặn | đạt | Như vòng 1; thêm pgTAP "bài published không đổi sang giấy phép NC" (23514, `07:73-74`) |
| 3. Checklist theo phiên bản | đạt | Như vòng 1 |
| 4. Gỡ bài; người đang học dở vẫn mở bản cũ | đạt | pgTAP "người đang học dở vẫn cập nhật tiến độ bài archived" (`07:37`). Policy chỉ còn mở cho người có progress được tạo khi bài còn published. Thư viện chưa có (E02-US02) |
| 5. Người học không đọc được bài draft/archived qua API | đạt | `migration:82-114`; pgTAP `07:38` (đổi `lesson_id` → 42501), `07:42-43` (insert progress cho bài archived/draft → 42501), `07:44-45` (C vẫn đếm 0) |
| 6. Dashboard cập nhật ngay | đạt (theo code) | Như vòng 1; e2e chưa chạy được ở vòng này (theo yêu cầu, không chạy e2e) |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (`node scripts/agents/verify.mjs`) |
| types | đạt |
| test | đạt |
| build | đạt (schema, seed, skills, pipeline cũng đạt) |
| pgTAP | điều phối viên báo đạt (`supabase db reset` + `supabase test db`, 07 có 36 ca); reviewer không chạy lại |
| e2e | không chạy (theo yêu cầu vòng 2) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | blocker | `migration:76-87` + policy insert/update `lesson_progress` | Người học tự tạo hoặc sửa `lesson_progress` để đọc bài archived | Chặn insert cho bài không published, chặn đổi `lesson_id` | điều phối viên | đã sửa. Policy insert mới (`migration:95-98`) thay hẳn policy cũ cùng tên. Không còn policy insert permissive nào khác, nên không vượt được bằng cách OR với policy khác. Policy update cũ vẫn chỉ kiểm `user_id`, nhưng trigger `before update` chặn đổi khóa (kiểm bằng `is distinct from`, nên đổi sang null cũng bị chặn). Không có RPC security definer nào ghi `lesson_progress`. Xóa rồi chèn lại cho bài archived thì bị chặn (người học tự làm mất quyền của mình, chấp nhận được). Upsert sau này: với `ON CONFLICT DO UPDATE`, Postgres chỉ áp `WITH CHECK` của insert cho dòng thực sự được chèn, nên người đang học dở upsert tiến độ bài archived vẫn chạy |
| 2 | minor | `supabase/tests/07_lesson_review_publish.test.sql` | Thiếu ca RPC và ca sửa thẳng bảng | Thêm 6–8 ca | điều phối viên | đã sửa. Có đủ: sửa thẳng `lesson` (`07:39,47`), 2 ca `invalid_transition`, `invalid_items`, 23514 trên bài published, bỏ tick vẫn published, `archive_lesson` thành công. Ca "ghi lịch sử khi archive" chưa có `results_eq` riêng (nit, không chặn) |
| 3 | minor | `tests/e2e/e01-us05-review-publish.spec.ts` | E2E không chạy lại được | Bỏ tick 6 mục ở cuối | điều phối viên | đã sửa (`spec:68-72`). Bước này nằm trong luồng chính chứ không nằm trong `finally`, nên test fail giữa chừng vẫn để lại trạng thái bẩn. Chấp nhận được |
| 4 | minor | `src/features/admin/components/review-form.tsx:18` | Form reset khi action lỗi | Giữ giá trị khi gặp 23514 | implementer | hoãn, đồng ý với phản biện. Server action đã chặn giấy phép/nguồn ngoài danh sách, nên 23514 chỉ xảy ra khi đặt giấy phép NC cho bài đang published, rất hiếm, và lỗi này cũng bảo tải lại trang. Cần ghi vào backlog của story sửa nội dung |
| 5 | nit | `system/[slug]/page.tsx:21` | Tiêu đề trang lỗi chung chung | | điều phối viên | đã sửa (dùng `slug`) |
| 6 | nit | `lesson-group-tabs.tsx:15` | Chip lọc thiếu hover | | điều phối viên | đã sửa (`hover:border-ink/40 hover:bg-mist`) |
| 7 | nit | `migration:27-28` | `is_commercial_license` mở cho anon | | điều phối viên | đã sửa. CHECK constraint vẫn chạy với mọi role: Postgres không kiểm quyền `execute` cho hàm gọi trong CHECK theo role của người ghi, và mọi lần ghi `lesson` đều qua RPC/service role, nên không vỡ |
| 8 | nit | `migration:82-93` (`lesson_is_published`) | Hàm security definer lộ qua PostgREST (`/rpc/lesson_is_published`) cho `authenticated`. Người học dò được một uuid có phải bài published hay không. Hàm trả `false` giống nhau cho draft, archived và uuid không tồn tại, nên không lộ bài đó có tồn tại hay đang ở trạng thái nào. Bài published thì người học vốn đọc được. Không đáng ngại | Không cần sửa. Nếu muốn gọn bề mặt API thì để hàm trong schema không expose (ví dụ `private`) ở một story hạ tầng sau | điều phối viên | mới, không chặn |
| 9 | nit | `migration:100-114` (`lesson_progress_keep_keys`) | Trigger áp cho mọi role, kể cả `service_role` và chủ sở hữu. Hiện không có luồng hợp lệ nào cần đổi `user_id`/`lesson_id` (xóa user thì cascade, là delete chứ không phải update). Nếu sau này có việc gộp tài khoản hay chuyển progress sang bài mới, sẽ phải xóa rồi chèn lại, hoặc `alter table … disable trigger` trong migration | Không cần sửa bây giờ. Ghi chú để story gộp tài khoản (nếu có) biết | điều phối viên | mới, không chặn |

Đã kiểm, không có vấn đề:

- `lesson_is_published`: `security definer`, `set search_path = ''`, tên bảng ghi đủ schema, `revoke` khỏi `public, anon`. Hàm chỉ đọc và chỉ trả boolean, không có tham số nào để chèn SQL.
- Hàm security definer tránh được đệ quy RLS 42P17 giữa `lesson` và `lesson_progress` (điều phối viên báo `db reset` đạt).
- Trigger không phải security definer và cũng không cần (chỉ so sánh `new`/`old`).
- Mã lỗi 42501 khớp với các ca `throws_ok` trong pgTAP.

Mốc diff của vòng này: `47bfbf0..438ba95`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/lessons?group=system` | không kiểm được | không kiểm được | không kiểm được | Playwright MCP không kết nối (CONNECT_TIMEOUT). Diff vòng 2 chỉ thêm lớp hover cho chip |
| `/admin/lessons/system/[slug]` | không kiểm được | không kiểm được | không kiểm được | Diff vòng 2 chỉ đổi tiêu đề trang lỗi |
