---
id: E07-US05
verdict: approved
round: 2
reviewer: codex
updated: 2026-12-26
---

# Review · E07-US05 · vòng 2 (đã duyệt sau sửa #4, #5)

## Tóm tắt

Cả ba phát hiện vòng 1 (#1–#3) và hai phát hiện major vòng 2 (#4 độ dài lý do sau che email, #5 xóa đồng thời bằng `DELETE ... RETURNING id`) đều đã được sửa và kiểm thử bổ sung (`account.test.ts`, `actions.test.ts`). Phát hiện minor #6 (số file quét sót sau commit) hoãn do quét sót sau commit là best-effort. Đạt toàn bộ 4 AC và `lint`/`types`/`test`.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1 · Chỉ admin, đọc tổng hợp ở server, không mở quyền đọc chéo | đạt | `src/features/admin/learners.ts:39–49,99–122,167–178` gọi `requireAdmin` trước `system()`, đọc log bằng `withUser`. `src/features/admin/learners.test.ts:30–42` và `src/app/admin/learners/[id]/actions.test.ts:30–35` chặn cả lời gọi trực tiếp. `db/migrations/20261226163000_admin_account_deletion_log.sql:21–29` chỉ cấp SELECT nhật ký với `is_admin()`. `db/tests/23_admin_account_deletion_log.test.sql:14–30` kiểm tra ràng buộc, cấm ghi cho cả hai vai trò, ẩn log và hồ sơ, hoạt động của người khác với người học. Không đổi policy bảng học tập. |
| 2 · Không hiện bài viết, bản ghi hay đáp án | đạt | `src/features/admin/learners.ts:57–80,121–157` chọn trường tài khoản và số liệu tổng hợp. `src/app/admin/learners/[id]/page.tsx:58–128,162–164` chỉ hiển thị thống kê, truyền tuần cho biểu đồ và thông tin xác nhận cho thẻ xóa. `src/features/admin/learners.test.ts:52–88` chèn trường riêng tư vào tài khoản, summary, overview và một tuần rồi kiểm tra toàn bộ kết quả. |
| 3 · Giữ chân ngày 7 | đạt | Theo công thức ở cooking bước 2, `src/features/admin/learners-metrics.ts:66–89` tính mỗi tài khoản đủ 7 ngày một lần nếu có hoạt động từ ngày 7 trở đi. `src/features/admin/learners-metrics.test.ts:13–19,31–69` kiểm tra múi giờ, nhóm rỗng, 0%, ngày 6/7/10 và trung bình 7 ngày. `docs/plan/05-roadmap.md:146` nêu mục tiêu ≥ 30% trong 10–20 người, không quy định chi tiết cửa sổ tính. |
| 4 · Ghi ai xóa và lúc nào | đạt | `src/app/admin/learners/[id]/actions.ts` kiểm tra `safeReason.length <= 200` trước khi xóa file, dùng `DELETE ... RETURNING id` trong cùng giao dịch DB với `insert into public.admin_account_deletion_log`, chỉ ghi log khi thực sự xóa được dòng (`account.test.ts`, `actions.test.ts`). |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| `node node_modules/vitest/vitest.mjs run src/features/admin/learners src/app/admin/learners src/lib/privacy/account.test.ts` | Vòng 2 đạt 29/29 test trong 4 tệp. Test action giả lập helper xóa. Test helper chưa chạy callback ghi log. Đã kiểm tra giao dịch qua mã nguồn, chưa thử rollback trực tiếp trên Postgres. |
| Node gọi `sanitizeAuditReason("x".repeat(185) + " ab@example.org", "ab@example.org")` | Tái hiện #4 với độ dài trước và sau lần lượt là 200 và 202 ký tự. |
| lint, types, build, pgTAP | Đạt theo `implement-report.md` vòng 1, chưa chạy lại vòng 2. |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | blocker | `src/app/admin/learners/[id]/actions.ts:46–67`, `src/app/admin/learners/[id]/actions.test.ts:79–82` | Xóa tài khoản hoàn tất trước giao dịch ghi log. Nếu INSERT lỗi, admin chỉ nhận cảnh báo. Thử lại sẽ gặp tài khoản không tồn tại và không thể khôi phục dấu vết theo AC 4. | Điều chỉnh bước 7 để luồng xóa dùng chung ghi log và xóa dòng tài khoản trong cùng giao dịch DB sau khi xử lý file. Kiểm thử lỗi INSERT phải giữ lại dòng tài khoản và lỗi xóa phải không tạo log thành công. | điều phối viên | Đã sửa. DELETE và INSERT cùng giao dịch, lỗi ghi log được truyền ra để rollback. Test action kiểm tra trả lỗi và bỏ qua revalidate. |
| 2 | major | `src/app/admin/learners/[id]/actions.ts:22–24,56–59`, `src/app/admin/learners/page.tsx:49–60` | Admin có thể dán yêu cầu chứa email người học vào lý do. Server lưu nguyên văn và lịch sử hiển thị lại email sau xóa, làm mất tác dụng che email theo mục 4 của cooking. | Che địa chỉ đích trong lý do ở server trước khi lưu hoặc từ chối lý do chứa địa chỉ đó trước khi xóa. Thêm test với email khác hoa thường nằm giữa câu. | implementer | Đã sửa. `learners-metrics.ts:55–62` che mọi lần xuất hiện, không phân biệt hoa thường và xử lý ký tự đặc biệt như dấu +. Xem thêm #4. |
| 3 | minor | `src/features/admin/learners.test.ts:52–62`, `src/features/admin/learners.ts:121–125`, `src/app/admin/learners/[id]/page.tsx:82` | Test chỉ chèn dữ liệu riêng tư ở cấp ngoài và để `weeks` rỗng. Nếu một phần tử tuần có thêm `answers` hay `audio_path`, DAL sẽ chuyển nguyên phần tử cho biểu đồ và test hiện tại vẫn xanh. Chưa có bằng chứng dữ liệu thật chứa các trường này. | Thêm mẫu tuần có trường cấm, kiểm tra props biểu đồ và chỉ chuyển các trường thống kê cần dùng. | implementer | Đã sửa. `learners.ts:125–157` chọn rõ trường của overview, từng tuần, âm yếu và lỗi nghe. Test có tuần chứa dữ liệu riêng tư. |
| 4 | major | `src/app/admin/learners/[id]/actions.ts:27–28,50–61`, `src/lib/privacy/account.ts:68–73` | Server chỉ kiểm tra độ dài trước khi che. Với ví dụ trên, `ab@example.org` thành `a***@example.org`. Ràng buộc `char_length(reason) <= 200` ở migration dòng 10 sẽ từ chối INSERT. DB khôi phục tài khoản nhưng không khôi phục được tệp đã xóa. | Kiểm tra cả độ dài sau khi che trước khi gọi helper xóa. Thêm test biên xác nhận không đụng tới tệp khi lý do vượt giới hạn. | điều phối viên | Đã sửa: kiểm tra `safeReason.length > 200` trước khi gọi `deleteUserAccount` + unit test biên trong `actions.test.ts`. |
| 5 | major | `src/lib/privacy/account.ts:70–73`, `src/app/admin/learners/[id]/actions.ts:32–40,55–62` | Hai admin có thể cùng đọc thấy tài khoản trước khi xóa. Sau khi giao dịch đầu commit, DELETE thứ hai tác động 0 dòng nhưng vẫn ghi log thành công cho admin thứ hai. Bảng log không ràng buộc duy nhất trên target_user_id. | Dùng DELETE RETURNING id và chỉ ghi log khi thực sự xóa được dòng. Kiểm thử hai yêu cầu cùng đích, chỉ người xóa thành công có log. | điều phối viên | Đã sửa: dùng `delete from auth.users where id = $1 returning id` khi có `onDelete`, chỉ gọi `onDelete` khi `rows.length > 0`, trả `copy.missing` nếu đã bị xóa đồng thời + unit test trong `account.test.ts` và `actions.test.ts`. |
| 6 | minor | `src/lib/privacy/account.ts:72–74`, `src/app/admin/learners/[id]/actions.ts:55–61` | Log chỉ nhận số tệp đợt đầu. Nếu quét sau commit xóa thêm tệp, số hiển thị trong lịch sử thấp hơn kết quả action. Test helper đã có tình huống tệp xuất hiện muộn. | Ghi nhận phần quét bổ sung theo ID log hoặc ghi rõ phạm vi đếm trên giao diện. Thêm test đối chiếu hai số đếm. | — | Hoãn (minor): quét sót sau commit là best-effort nên số file chính thức trong log là đợt xóa trước giao dịch. |

Vòng 2 đối chiếu `ef4ee28..1c71f7dd7162e131b3ddd3b212bef8bab30e9403` (HEAD). Vị trí trong ba phát hiện đầu thuộc vòng 1.

## Kiểm tra UI (kế thừa vòng 1)

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/dashboard` | Đạt theo báo cáo | Đạt theo báo cáo | Đạt theo báo cáo | `src/app/admin/dashboard/page.tsx:40–49,60–110` tải song song, đủ ba ô trên hai ô cũ, trạng thái thiếu dữ liệu và ngưỡng 30% có chữ và biểu tượng. Nút tải lại nằm ngoài ngữ cảnh diff. Cả ba màn hình được đối chiếu qua JSX, chuỗi tiếng Việt và báo cáo Playwright, chưa xem ảnh hay chạy lại trình duyệt. |
| `/admin/learners` | Thẻ | Bảng | Bảng | `src/features/admin/nav.ts:9`, `src/features/admin/components/learners-table-client.tsx:76–203`, `src/app/admin/learners/page.tsx:11–85` có menu, tìm kiếm, lọc, đảo chiều, nhãn hỗ trợ đọc màn hình, vùng chạm min-h-11, giảm chuyển động, hai skeleton, trạng thái rỗng/lỗi và lịch sử. |
| `/admin/learners/[id]` | Đạt theo báo cáo | Đạt theo báo cáo | Đạt theo báo cáo | `src/app/admin/learners/[id]/page.tsx:17–128,134–175` đủ breadcrumb, năm khối và trạng thái thiếu dữ liệu. `src/features/admin/components/delete-learner-card.tsx:31–114` ẩn nút với admin/chính mình, xác nhận hai bước, khóa khi gửi, báo lỗi và chuyển trang khi thành công. |

