---
id: E07-US04
verdict: approved
round: 2
reviewer: claude
updated: 2026-12-26
---

# Review · E07-US04 · vòng 2

## Tóm tắt

Duyệt: cả 4 major của vòng 1 đã được sửa, không còn blocker hay major. Còn 4 minor (#8, #10 hoãn; #13, #14 mới).
Trước khi merge cần commit `tests/e2e/e07-us04-privacy.spec.ts` (#13) và thử export > 4,5 MB trên Vercel preview (#3 mới chỉ được kiểm trên máy local).

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Mặc định 30 ngày; "không lưu" chỉ giữ điểm | đạt | `recording-retention/route.test.ts`, `shadowing-step.test.tsx`; `speech-assess/route.ts:802` quyết định lưu theo `retentionDays` |
| 2. Job hằng ngày, được bảo vệ, `system()`, log trên dashboard | đạt | `cleanup.test.ts`, `cleanup-recordings/route.test.ts`, `vercel.json`; gọi thật trên bản build khi thiếu `CRON_SECRET` → 503. Ảnh dashboard vòng 2 có trạng thái "Thành công" |
| 3. Xóa tài khoản xóa `auth.users` và mọi file | đạt | `account.ts` quét kho lần 2 sau khi xóa `auth.users`; `account.test.ts` có ca file xuất hiện giữa hai lần liệt kê; pgTAP 22 kiểm cascade |
| 4. Tải JSON + audio còn lưu | đạt | ZIP dạng luồng: `zip.test.ts`, `export.test.ts`, `export/route.test.ts`. Chưa thử trên Vercel |
| 5. Trang chính sách riêng tư | đạt | `/privacy` trả 200, nêu đủ nhà cung cấp. Câu chữ pháp lý vẫn cần người có chuyên môn duyệt trước beta |

### Trọng tâm bảo mật

| Mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| Cron fail-closed | đạt | Thiếu/ngắn hơn 16 ký tự → 503, sai token → 401, so sánh `timingSafeEqual` |
| IDOR / `userId` từ client | đạt | Route bỏ qua `userId` trong body, có test ở cả 3 route POST; export không nhận tham số |
| CSRF | đạt | POST kiểm Origin; gọi thật với Origin lạ → 403 |
| RLS | đạt | Policy SELECT chỉ admin, không cấp quyền ghi; pgTAP 22 |
| Log cron | đạt | Chỉ ghi số file và mã lỗi (`cleanup.ts`), có test không lộ đường dẫn |
| Export | đạt | Mọi truy vấn lọc `user_id`; `score_report` liệt kê cột, có test |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (chạy lại vòng 2) |
| types | đạt (chạy lại vòng 2) |
| test | đạt (chạy lại vòng 2) |
| schema | đạt (chạy lại vòng 2) |
| build | đạt (chạy lại vòng 2) |
| db / pgTAP | không chạy lại; dựa vào `db-check.log` (ĐẠT) |
| e2e `e07-us04-privacy` | reviewer chỉ đọc, không chạy; báo cáo ghi 2/2 đạt |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/lib/privacy/account.ts:47` | Danh sách file được chụp một lần trước khi xóa. Lượt `speech-assess` chạy ở tab khác có thể `putObject` và insert xong (`speech-assess/route.ts:809`) sau lúc chụp nhưng trước `delete from auth.users`. Dòng DB bị cascade, file còn lại; cron chỉ tìm theo DB nên file giọng nói nằm lại vĩnh viễn. | Sau khi xóa `auth.users`, gọi lại `listObjects("recordings", "<id>/")` và xóa phần còn sót. Lượt insert sau thời điểm này sẽ lỗi khóa ngoại và `speech-assess` tự dọn file. Lỗi ở bước quét sau cần được ghi lại (không kèm `user_id`), không trả "chưa xóa được tài khoản". Thêm test file xuất hiện giữa hai lần liệt kê. | implementer | đã sửa: `sweepLeftoverRecordings` chạy sau khi xóa `auth.users`; insert đến muộn lỗi khóa ngoại và `speech-assess` tự xóa file. Log không có `user_id`, có test |
| 2 | major | `src/app/(app)/settings/data-privacy-card.tsx:34-40,59,107` | `cacheComponents: true` giữ state client khi chuyển trang (`<Activity>`, xem `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md`). Xóa hết bản ghi → vào bài ghi câu mới → quay lại Cài đặt: `deletedAll` vẫn `true`, thẻ báo chưa có bản ghi và khóa nút xóa cho tới khi tải lại trang. `days` cũng cũ nếu vừa chọn thời hạn ở hộp trong bài; bấm Lưu sẽ ghi đè lựa chọn mới. Kết luận từ tài liệu và code, chưa tái hiện bằng trình duyệt. | Bỏ `deletedAll`, dùng số đếm từ props và `router.refresh()` sau khi xóa. Đồng bộ `days` khi `initialRetentionDays` đổi. Đặt lại `confirming`/`confirmText` khi trang bị ẩn. Thêm test tương tác. | implementer | đã sửa: bỏ `deletedAll`, `days` theo props, `router.refresh()` sau khi lưu/xóa và khi thẻ hiện lại, đóng form khi rời trang. Test tương tác chưa commit, xem #13 |
| 3 | major | `src/app/api/account/export/route.ts:12`, `src/lib/privacy/export.ts:82` | ZIP được trả nguyên khối, cho phép tới 50 MB audio. Tài liệu Vercel giới hạn response body của Function ở 4,5 MB. WAV 16 kHz/16 bit mono khoảng 32 KB/giây nên chỉ khoảng 140 giây bản ghi là chạm mức này. Chưa thử trên Vercel. | Trả ZIP qua `ReadableStream`, ghi từng entry và đọc từng file khi tới lượt (giảm luôn RAM), rồi thử file > 4,5 MB trên preview. Nếu stream vẫn bị chặn, tạo ZIP trong kho riêng và trả URL ký ngắn hạn. | implementer | đã sửa: `createZipStream` đọc từng file khi tới lượt, có test. Còn phải thử file > 4,5 MB trên Vercel preview trước khi merge |
| 4 | major | `docs/work/E07-US04/implement-report.md:43-47`, `docs/work/E07-US04/screens/` | Cả 9 ảnh đều rộng 1280 px; ảnh `*-375.png` và `*-768.png` cùng kích thước với bản 1280. Khẳng định "Đạt" ở 375/768 px trong báo cáo và PR không có bằng chứng. Hộp chọn lần đầu ghi âm và các bước xác nhận chưa được chụp. | Chụp lại với viewport thật cho `/settings`, `/admin/dashboard`, `/privacy`, hộp chọn trong bước shadowing, form xóa tài khoản đang mở, dashboard ở trạng thái thành công/lỗi. Sửa báo cáo và PR. | điều phối viên | đã sửa: `file` xác nhận 13 ảnh rộng đúng 375/768/1280 px; có hộp chọn, form xóa tài khoản, dashboard "Thành công". Chưa có ảnh dashboard "Có lỗi" và bước xác nhận xóa bản ghi, không chặn |
| 5 | minor | `src/app/(app)/settings/page.tsx:24` | Bản ghi quá hạn nhưng chưa tới lượt cron không được đếm. Rút từ 90 xuống 7 ngày có thể làm thẻ báo "chưa có bản ghi nào được lưu" và khóa nút xóa, trong khi file còn tới 24 giờ. Query này theo đúng `cooking.md`. | Đếm mọi dòng có `audio_path is not null`. | implementer | đã sửa |
| 6 | minor | `src/app/api/settings/recording-retention/route.ts:43-44` | Tăng thời hạn áp dụng cả cho bản ghi đã hết hạn mà cron chưa xóa, nên bản ghi đáng lẽ phải xóa được gia hạn trở lại. | Thêm điều kiện `audio_expires_at > now()`. | implementer | đã sửa, có test câu SQL |
| 7 | minor | `src/lib/privacy/account.ts:47` | `auth.email_tokens` giữ email sau khi xóa tài khoản; dòng cũ chỉ bị dọn khi có người khác yêu cầu thư đăng nhập (`src/lib/auth/store.ts:73`). Chính sách nói xóa cùng mọi dữ liệu học và bản ghi, không nhắc phần này. | Cho cron hằng ngày xóa token cũ hơn 1 ngày; giới hạn gửi thư theo giờ không bị ảnh hưởng. | implementer | đã sửa: cron xóa token cũ hơn 1 ngày, có test khi bước này lỗi |
| 8 | minor | `src/lib/privacy/cleanup.ts:66` | Job chỉ thấy file có dòng DB. Khi `speech-assess` bỏ bản ghi cũ mà `deleteObject` lỗi, lỗi bị nuốt (`speech-assess/route.ts:861`) và file không bao giờ được dọn. Dòng có `audio_path` nhưng `audio_expires_at` null cũng bị bỏ qua. Phần nuốt lỗi có từ trước story. | Thêm bước đối chiếu kho với DB, có khoảng chờ an toàn cho file vừa ghi; có thể tách việc riêng. | điều phối viên | hoãn: ngoài phạm vi `cooking.md`, cần việc riêng |
| 9 | minor | `src/app/admin/dashboard/page.tsx:144` | Nếu function bị ngắt giữa chừng, dòng nhật ký ở trạng thái `running` mãi và dashboard hiện "Đang chạy" tới lần chạy sau. | Coi `running` quá 10 phút là lỗi khi hiển thị. | implementer | đã sửa: `resolveCleanupStatus`, có test biên 10 phút |
| 10 | minor | `src/app/api/speech-assess/route.ts:456` | Việc chọn thời hạn trước khi lưu chỉ được chặn ở UI. Gọi thẳng API khi `recording_consent_at` null vẫn lưu 30 ngày. Chỉ ảnh hưởng dữ liệu của chính người gọi, và `cooking.md` cấm đổi luồng này. | Quyết định có coi `recording_consent_at is null` là không lưu ở server hay không; ghi lại quyết định. | điều phối viên | hoãn: `cooking.md` cấm đổi luồng này, cần ghi lại quyết định |
| 11 | nit | `src/components/footer.tsx:20` | Link Footer cao 18 px, dưới mức chạm 44 px trong spec 6.1. Các link cũ cũng vậy. | Thêm `inline-flex min-h-11 items-center`. | implementer | đã sửa |
| 12 | nit | `src/app/privacy/page.tsx:26` | "Quay lại" luôn về trang chủ, kể cả khi mở từ Cài đặt hay bài học. | Đổi nhãn thành "Về trang chủ". | implementer | đã sửa |
| 13 | minor | `tests/e2e/e07-us04-privacy.spec.ts` | File chưa được git theo dõi, không có trong `8c119eb`. Đây là test tương tác duy nhất cho #2; `data-privacy-card.test.tsx` chỉ render tĩnh. | Commit file trước khi merge. | điều phối viên | mới, chưa sửa |
| 14 | minor | `src/features/listening/components/step-bar.tsx:16` | Có từ trước story. Trong ảnh `shadow-consent-*`, tab "Shadowing" đang chọn có chữ trắng trên nền gần trắng. Theo code, `hover:bg-white/70` đè `bg-ink` khi con trỏ còn nằm trên tab. | Chỉ gắn `hover:bg-white/70` cho tab không được chọn; tách việc riêng. | điều phối viên | mới, hoãn (ngoài story) |

Mốc diff của vòng này: `2cc34e5..8c119eb` (vòng 1: `257c042..2cc34e5`).

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/privacy` | đạt | đạt | đạt | Xem ảnh; nút "Về trang chủ" |
| `/settings` | đạt | đạt | đạt | Xem ảnh; có 1 bản ghi, nút xóa bật; form xóa tài khoản có ảnh ở 375 |
| `/admin/dashboard` | đạt | đạt | đạt | Xem ảnh; trạng thái "Thành công" |
| Hộp chọn lần đầu ghi âm | đạt | đạt | đạt | Xem ảnh; lỗi tab đang chọn (#14) có từ trước |

Vòng 2 đánh giá bằng ảnh, không mở lại trình duyệt. Kết quả "0 lỗi console" lấy từ `implement-report.md`.
