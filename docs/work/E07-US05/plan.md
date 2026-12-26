---
id: E07-US05
status: approved
updated: 2026-12-26
---

# Plan · E07-US05 · Admin: người học và chỉ số beta

## 1. Hiểu story

Admin chạy bản beta 10–20 người cần theo dõi danh sách người học, nhận diện ai đã bỏ dở từ 3 ngày trở lên, xem tóm tắt tiến độ của từng người (không lộ bài viết, bản ghi giọng hay đáp án chi tiết), theo dõi các chỉ số beta trên dashboard (người học 7 ngày, giữ chân ngày 7, phút học trung bình), và hỗ trợ xóa tài khoản hộ người dùng thử khi họ yêu cầu có ghi nhận nhật ký ai xóa, lúc nào.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/features/admin/nav.ts` | Khai báo menu trái Admin CMS (`adminNav`) | Thêm mục **Người học** (`/admin/learners`, icon `Users`) |
| `src/app/admin/dashboard/page.tsx` | Dashboard admin gồm các section Suspense (Hệ thống, Người học, Chấm phát âm, Job xóa bản ghi, Sản xuất, Giám sát) | Bổ sung 3 ô chỉ số beta vào mục Người học: Số người học 7 ngày, Giữ chân ngày 7, Phút học trung bình |
| `src/features/admin/data.ts` | DAL admin đọc dữ liệu hệ thống | Tham khảo mẫu trả kết quả `{ kind: "ok" \| "error" }`; tách DAL người học sang `src/features/admin/learners.ts` |
| `src/features/progress/data.ts` | Hàm `fetchProgressSummaryWithDb(db, userId, options)` được thiết kế sẵn cho cả `/progress` (`withUser`) và E07-US05 (`system`) | Dùng lại trực tiếp để tính `ProgressSummary` cho trang chi tiết `/admin/learners/[id]` |
| `src/features/progress/components/weekly-charts.tsx` | Biểu đồ 8 tuần (phút học, điểm nghe, điểm phát âm, lỗi nghe) | Dùng lại trên trang chi tiết người học để thống nhất trực quan với `/progress` |
| `src/lib/privacy/account.ts` | `deleteUserAccount(user)` xóa toàn bộ file `recordings/<user_id>/` rồi xóa `auth.users` (cascade mọi bảng người dùng) và quét file sót | Dùng lại đúng luồng xóa tài khoản của E07-US04 khi admin xóa hộ |
| `src/content/admin.ts` | Tập trung chuỗi tiếng Việt cho Admin CMS và `formatAdminDate` | Thêm copy cho `/admin/learners`, `/admin/learners/[id]` và chỉ số beta trên dashboard |
| `db/migrations/` | 17 migration PostgreSQL 17, RLS cho `noidi_app` | Thêm 1 migration tạo bảng `public.admin_account_deletion_log` (RLS chỉ admin SELECT, chỉ `system()` INSERT) |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Định nghĩa chính xác "Giữ chân ngày 7" trên DB | Rolling Day-7 retention theo múi giờ `Asia/Ho_Chi_Minh`: mẫu số là số tài khoản có ngày đăng ký cách hôm nay ≥ 7 ngày; tử số là số tài khoản trong nhóm đó có ít nhất 1 ngày hoạt động học (`minutes > 0` hoặc `lessons_done > 0` hoặc `sentences_shadowed > 0`) từ ngày thứ 7 sau ngày đăng ký trở đi (`activity_date >= signup_date + 7`). Khi mẫu số = 0 hiển thị "Chưa đủ dữ liệu". Hiển thị kèm tỷ lệ tử/mẫu và mục tiêu `≥ 30%` theo `05-roadmap.md`. | Tự quyết (suy ra từ `05-roadmap.md` mục Chỉ số theo dõi + đặc thù beta 10–20 người) |
| 2 | Định nghĩa bộ lọc "Chưa học 3 ngày" | Tài khoản chưa có ngày hoạt động học nào (`lastActiveDate === null`) HOẶC ngày hoạt động gần nhất cách hôm nay ≥ 3 ngày theo giờ VN (`daysSinceLastActive >= 3`). Hoạt động gần nhất lấy từ ngày mới nhất có hoạt động trong `daily_activity` (hoặc `lesson_progress.updated_at` nếu có). | Tự quyết |
| 3 | Xác nhận hai bước và bảo vệ khi admin xóa tài khoản | Bước 1: bấm **Xóa tài khoản** mở khung cảnh báo. Bước 2: admin gõ chính xác email của tài khoản cần xóa (không phân biệt hoa/thường, bỏ khoảng trắng đầu cuối) + lý do tùy chọn, rồi bấm **Xác nhận xóa vĩnh viễn**. Chặn cứng ở server: không cho admin tự xóa chính mình và không cho xóa tài khoản đang có quyền admin (`public.admin_user`). | Tự quyết (an toàn hơn cho thao tác trên danh sách nhiều người) |
| 4 | Lưu gì trong log xóa tài khoản để vừa đủ audit vừa tôn trọng quyền riêng tư | Bảng `public.admin_account_deletion_log` lưu `target_user_id` (UUID, không FK cascade), `target_email_masked` (ví dụ `a***@example.com`), `actor_id` (UUID, `references auth.users(id) on delete set null`), `actor_email` (email admin tại thời điểm xóa), `reason` (tùy chọn, ≤ 200 ký tự), `deleted_files` (số file bản ghi đã xóa), `deleted_at` (timestamptz). Chỉ `system()` ghi sau khi `deleteUserAccount` thành công; RLS chỉ cho `is_admin()` SELECT. | Tự quyết (tuân thủ E07-US04 không giữ PII nguyên văn sau xóa + đủ AC "ai xóa, lúc nào") |
| 5 | Phạm vi dữ liệu trên trang chi tiết `/admin/learners/[id]` | Chỉ hiện thông tin cơ bản (email, ngày tham gia, trình độ, mục tiêu ngày, lần học gần nhất) + `ProgressSummary` (tổng quan tuần, biểu đồ 8 tuần, top âm yếu chỉ gồm IPA/số lần/điểm TB/xu hướng, top lỗi nghe chỉ gồm nhóm lỗi/số lỗi/tỷ lệ/xu hướng). Tuyệt đối không truy vấn hoặc trả về `summary_attempt.text`, `speech_attempt.audio_path`, `test_attempt.answers`, hay nội dung câu/bản ghi. | Suy ra từ AC của E07-US05 |

## 4. Phạm vi

**Trong phạm vi:**

- Thêm mục **Người học** (`/admin/learners`) vào menu trái admin (`src/features/admin/nav.ts`).
- Thêm migration `public.admin_account_deletion_log` + RLS + pgTAP test + chạy `npm run db:types`.
- Module logic thuần `src/features/admin/learners-metrics.ts` (tính giữ chân ngày 7, lọc chưa học 3 ngày, sắp xếp danh sách, ẩn danh email cho log xóa) + unit test đầy đủ.
- DAL server-only `src/features/admin/learners.ts` gọi `requireAdmin` rồi dùng `system()` (không thêm policy đọc dữ liệu người khác cho `noidi_app`):
  - `getAdminBetaMetrics()` cho dashboard admin (người học 7 ngày, giữ chân ngày 7, phút học trung bình 7 ngày).
  - `listAdminLearners()` danh sách tài khoản kèm ngày tham gia, trình độ, lần học gần nhất, phút học 7 ngày, số bài xong, trạng thái admin.
  - `getAdminLearnerDetail(userId)` thông tin tài khoản + `fetchProgressSummaryWithDb(db, userId)`.
  - `listAdminAccountDeletionLogs()` lịch sử xóa tài khoản gần đây (tối đa 20 dòng).
- Trang `/admin/learners`: bảng người học có sắp xếp, lọc "Tất cả" / "Chưa học 3 ngày", tìm theo email, và bảng lịch sử xóa tài khoản gần đây.
- Trang `/admin/learners/[id]`: tóm tắt tiến độ dùng lại `WeeklyCharts` + thẻ tổng quan + top âm yếu & lỗi nghe (không lộ bài viết/bản ghi/đáp án) + khu vực xóa tài khoản xác nhận hai bước.
- Server action `deleteLearnerAccountAction` tại `src/app/admin/learners/[id]/actions.ts`: `requireAdmin` → validate UUID & email xác nhận → chặn tự xóa/xóa admin → gọi `deleteUserAccount` → ghi `admin_account_deletion_log` → `revalidatePath`.
- Cập nhật `/admin/dashboard`: thêm 3 ô chỉ số beta (Người học 7 ngày, Giữ chân ngày 7, Phút học trung bình) trong mục Người học.

**Ngoài phạm vi:**

- Gửi email nhắc học tự động hoặc nhắn tin tới người học từ admin.
- Xuất CSV/Excel danh sách người học.
- Chỉnh sửa trình độ, mục tiêu hay quyền admin từ giao diện `/admin/learners` (cấp quyền admin vẫn qua script `db/scripts/admin-role.mjs`).
- Đọc dữ liệu giữ chân trực tiếp từ PostHog API (tính trực tiếp từ DB `auth.users` + `daily_activity` để chính xác và không phụ thuộc ad-blocker).

**Anti-goal:** Để lộ nội dung bài viết tóm tắt, bản ghi giọng nói, đáp án chi tiết của người học trong payload/HTML trang admin, hoặc mở rộng RLS cho `noidi_app` đọc được dữ liệu người khác.

## 5. Giải pháp

1. **Tách lớp logic thuần và lớp DB `system()`:** Toàn bộ công thức tính chỉ số beta (người học 7 ngày, giữ chân ngày 7, phút học trung bình), phân loại "chưa học 3 ngày", sắp xếp danh sách và che email log xóa được viết trong `src/features/admin/learners-metrics.ts` (không phụ thuộc DB) để kiểm thử đơn vị chặt chẽ mọi ca biên.
2. **Bảo mật nghiêm ngặt ở DAL:** Mọi hàm trong `src/features/admin/learners.ts` và server action trong `src/app/admin/learners/[id]/actions.ts` bắt buộc gọi `await requireAdmin(...)` đầu tiên. Sau khi xác nhận admin, mới gọi `system()` để tổng hợp số liệu từ `auth.users`, `profile`, `daily_activity`, `lesson_progress`, `admin_user` và gọi `fetchProgressSummaryWithDb(db, userId)`. Không tạo thêm bất kỳ policy SELECT nào cho `noidi_app` trên các bảng dữ liệu người học.
3. **Tái sử dụng đúng luồng E07-US01 và E07-US04:** Trang `/admin/learners/[id]` dùng `fetchProgressSummaryWithDb` + `WeeklyCharts` của E07-US01 (bỏ hoàn toàn phần câu luyện âm, ghi âm và liên kết bài học của người học). Xóa tài khoản gọi `deleteUserAccount({ id: targetUserId })` của E07-US04 rồi ghi log vào `public.admin_account_deletion_log` trong `system()`.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Thêm RLS policy `or public.is_admin()` vào `profile`, `daily_activity`, `lesson_progress`, `speech_attempt` | Vi phạm trực tiếp AC ("không thêm policy đọc dữ liệu người khác cho `noidi_app`") và mở rộng bề mặt rủi ro dữ liệu riêng tư |
| Dùng hàm SQL `SECURITY DEFINER` cho toàn bộ trang `/admin/learners/[id]` | Không tái sử dụng được `fetchProgressSummaryWithDb` (TypeScript) của E07-US01, dẫn đến lệch số liệu giữa `/progress` và `/admin/learners/[id]` |
| Tái sử dụng nguyên component `ProgressDashboard` của `/progress` | `ProgressDashboard` có nút luyện tập, câu chứa âm yếu từ bài học và link `/library` dành cho người học, không phù hợp góc nhìn admin chỉ xem tóm tắt |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Migration mới `db/migrations/20261226163000_admin_account_deletion_log.sql`:
    - Bảng `public.admin_account_deletion_log(id uuid pk, target_user_id uuid not null, target_email_masked text not null, actor_id uuid references auth.users(id) on delete set null, actor_email text not null, reason text, deleted_files integer not null default 0 check (deleted_files >= 0), deleted_at timestamptz not null default now())`.
    - Index `admin_account_deletion_log_deleted_at_idx` trên `(deleted_at desc)`.
    - `alter table public.admin_account_deletion_log enable row level security;`
    - `grant select on public.admin_account_deletion_log to noidi_app;` (không grant insert/update/delete).
    - Policy `admin_account_deletion_log_select_admin` cho `noidi_app` với `using (public.is_admin())`.
- **API / server:**
  - `src/features/admin/learners.ts`: `getAdminBetaMetrics()`, `listAdminLearners()`, `getAdminLearnerDetail(userId)`, `listAdminAccountDeletionLogs()`.
  - `src/app/admin/learners/[id]/actions.ts`: `deleteLearnerAccountAction({ userId, confirmEmail, reason })`.
- **UI:**
  - `/admin/dashboard`: mục **Người học** hiển thị thêm 3 ô: **Người học 7 ngày**, **Giữ chân ngày 7** (tỷ lệ % + tử/mẫu + mục tiêu ≥ 30%), **Phút học trung bình (7 ngày)** cùng các ô lượt nghe & di chuyển hiện có.
  - `/admin/learners`: thanh bộ lọc ("Tất cả", "Chưa học 3 ngày"), ô tìm email, menu chọn sắp xếp, bảng danh sách (responsive: bảng ở màn lớn, thẻ gọn ở mobile 375 px), và mục **Lịch sử xóa tài khoản** ở dưới.
  - `/admin/learners/[id]`: thông tin cơ bản + thẻ tổng quan tuần + `WeeklyCharts` + danh sách top âm yếu & top lỗi nghe (chỉ số liệu gộp, kèm ghi chú quyền riêng tư) + thẻ **Xóa tài khoản** (xác nhận 2 bước: mở khung → nhập email → xóa).
- **Dịch vụ ngoài, biến môi trường:** Không thêm dịch vụ ngoài hay biến môi trường mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Chỉ admin; dữ liệu tổng hợp đọc ở server bằng `system()` sau `requireAdmin`, không thêm policy đọc dữ liệu người khác cho `noidi_app` | Mọi hàm DAL & action gọi `requireAdmin` trước khi vào `system()`; migration không thêm policy đọc dữ liệu người khác cho `noidi_app` | Unit test (`learners.test.ts`, `actions.test.ts`) kiểm tra non-admin bị chặn trước khi chạm `system()`; pgTAP test kiểm tra `noidi_app` thường không đọc/ghi được `admin_account_deletion_log` và không đọc được dữ liệu người khác |
| Không hiện nội dung tóm tắt, bản ghi giọng, hay đáp án của người học | `getAdminLearnerDetail` chỉ trả `ProgressSummary` + metadata cơ bản, tuyệt đối không trả `summary_attempt.text`, `audio_path`, `answers` | Unit test kiểm tra shape object trả về từ `getAdminLearnerDetail` không chứa trường nhạy cảm; kiểm tra UI Playwright trên `/admin/learners/[id]` |
| Giữ chân ngày 7 tính theo định nghĩa `05-roadmap.md` | `computeBetaMetrics` tính rolling Day-7 retention (cohort đăng ký ≥ 7 ngày, quay lại học từ ngày thứ 7 trở đi), kèm mục tiêu ≥ 30% trên dashboard | Unit test `learners-metrics.test.ts` phủ các ca: cohort = 0, học trước ngày 7 (không tính), học đúng ngày 7, học ngày 10, nhiều người |
| Xóa tài khoản từ admin ghi lại ai xóa, lúc nào | `deleteLearnerAccountAction` gọi `deleteUserAccount` (E07-US04) rồi ghi `admin_account_deletion_log` (`actor_id`, `actor_email`, `deleted_at`, `target_user_id`, `target_email_masked`, `deleted_files`) | Unit test `actions.test.ts` + DB test / pgTAP kiểm tra bảng log và hành vi sau xóa |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Người dùng thường (không phải admin) gọi thẳng `/admin/learners`, `/admin/learners/[id]` hoặc gọi server action `deleteLearnerAccountAction` bằng phiên hợp lệ | `requireAdmin` chặn ngay ở bước đầu, không thực thi `system()` hay xóa dữ liệu | Unit test `actions.test.ts` và `learners.test.ts` mock `requireAdmin` ném redirect/error và xác nhận `system` không được gọi |
| Admin gửi `userId` không hợp lệ, tự xóa chính mình, hoặc cố xóa một admin khác | Server action từ chối ngay trước khi gọi `deleteUserAccount`, trả lỗi rõ tiếng Việt | Unit test `actions.test.ts` cho 3 ca: invalid UUID, self-delete, target-is-admin |
| Admin nhập sai email xác nhận khi xóa tài khoản | Server action từ chối (không chỉ chặn ở client), không xóa file hay dòng DB | Unit test `actions.test.ts` gửi `confirmEmail` sai |
| `deleteUserAccount` lỗi giữa chừng khi xóa file bản ghi | Không xóa `auth.users`, không ghi log xóa giả, trả thông báo lỗi thân thiện để thử lại | Unit test `actions.test.ts` mock `deleteUserAccount` reject → xác nhận không insert `admin_account_deletion_log` |
| Dữ liệu chi tiết nhạy cảm (`summary_attempt.text`, `audio_path`, `test_attempt.answers`) vô tình lọt vào props RSC của `/admin/learners/[id]` | Chỉ truyền `ProgressSummary` thuần từ `fetchProgressSummaryWithDb`; không truy vấn `summary_attempt` hay `audio_path` | Unit test kiểm tra hàm DAL và kiểm tra payload không có các trường cấm |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Lệch múi giờ giữa ngày đăng ký (`timestamptz`) và `daily_activity.date` (`date`) khi tính giữ chân ngày 7 và "chưa học 3 ngày" | Chuẩn hóa toàn bộ mốc ngày về múi giờ `Asia/Ho_Chi_Minh` trong truy vấn SQL (`at time zone 'Asia/Ho_Chi_Minh'`) và hàm thuần `learners-metrics.ts` |
| Tài khoản chưa có dòng trong `profile` (vừa đăng nhập chưa qua onboarding) | Dùng `LEFT JOIN public.profile` từ `auth.users`, hiển thị "Chưa chọn" cho trình độ |
| Ghi audit log lỗi sau khi `auth.users` đã bị xóa | Ghi log trong `system()` ngay sau `deleteUserAccount`; nếu ghi log lỗi vẫn không làm hỏng trạng thái xóa nhưng log lỗi server rõ ràng để xử lý |

## 10. Chia bước lớn

1. Thêm migration `public.admin_account_deletion_log` + pgTAP test + cập nhật `src/lib/db/types.ts`.
2. Viết hàm thuần `src/features/admin/learners-metrics.ts` + unit test `learners-metrics.test.ts`.
3. Viết DAL server-only `src/features/admin/learners.ts` + unit test `learners.test.ts` + cập nhật copy `src/content/admin.ts` và menu `src/features/admin/nav.ts`.
4. Cập nhật `/admin/dashboard` thêm 3 ô chỉ số beta.
5. Xây dựng trang `/admin/learners` (danh sách, lọc, sắp xếp, lịch sử xóa) và `/admin/learners/[id]` (tóm tắt tiến độ + xóa tài khoản xác nhận 2 bước + server action + unit test).
6. Chạy kiểm tra (`verify.mjs`, `db:check`, kiểm tra UI 375/768/1280 px).

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không cần thêm mới
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
