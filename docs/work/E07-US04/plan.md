---
id: E07-US04
status: approved
updated: 2026-12-26
---

# Plan · E07-US04 · Quyền riêng tư bản ghi và xóa dữ liệu

## 1. Hiểu story

Người học cần toàn quyền kiểm soát bản ghi giọng nói và dữ liệu cá nhân của mình: ngay lần đầu ghi âm được chọn thời hạn lưu bản ghi (7, 30, 90 ngày hoặc không lưu — mặc định 30 ngày), và bất cứ lúc nào trong **Cài đặt → Dữ liệu** có thể đổi thời hạn, xóa toàn bộ bản ghi, tải về toàn bộ dữ liệu (JSON + các file audio còn lưu), hoặc xóa vĩnh viễn tài khoản cùng mọi dữ liệu và file liên quan. Hệ thống có job chạy hằng ngày tự động xóa các bản ghi quá hạn và báo cáo trạng thái (lần chạy gần nhất, số file đã xóa, lỗi nếu có) trên dashboard admin, đồng thời cung cấp trang chính sách riêng tư `/privacy` minh bạch về dữ liệu gửi cho dịch vụ chấm phát âm, LLM và đối chiếu Nghị định 13/2023/NĐ-CP của Việt Nam.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261219213000_speech_recordings_retention.sql` | Đã có `profile.recording_retention_days` (default 30, check `0, 7, 30, 90`) và `speech_attempt.audio_expires_at` + partial index `speech_attempt_audio_expires_idx` | Nền tảng lưu hạn bản ghi đã có; cần thêm `profile.recording_consent_at` (nhận biết lần đầu ghi âm) và bảng `recording_cleanup_run` (log job xóa hằng ngày) |
| `db/migrations/20261107150000_baseline.sql` (+ các migration sau) | Mọi bảng dữ liệu người dùng đều có `references auth.users(id) on delete cascade`; các cột audit admin có `on delete set null` | Xóa dòng `auth.users` tự cascade sạch mọi bảng người học và phiên đăng nhập |
| `src/app/api/speech-assess/route.ts` | Đã đọc `profile.recording_retention_days`; khi `= 0` không gọi `putObject` và lưu `audio_path = null, audio_expires_at = null` | Đáp ứng sẵn luồng "không lưu" ở server; cần giữ nguyên và kiểm chứng thêm |
| `src/lib/storage/objects.ts`, `src/lib/storage/s3.mjs` | Có `putObject`, `deleteObject`, `objectResponse`, `signObjectUrl`; chưa có `readObjectBytes` và `listObjects` | Cần thêm `readObjectBytes` (để xuất file audio vào gói tải về) và `listObjects` (để dọn sạch mọi file trong `recordings/<user_id>/` kể cả file mồ côi khi xóa bản ghi / xóa tài khoản) |
| `src/app/(app)/settings/page.tsx`, `actions.ts` | Đang có thẻ Tài khoản (email + đăng xuất) và `ShadowSettingsCard` | Thêm mục **Dữ liệu & quyền riêng tư** (`DataPrivacyCard`): đổi thời hạn lưu, xóa toàn bộ bản ghi, tải dữ liệu, xóa tài khoản, link `/privacy` |
| `src/features/shadowing/components/shadowing-step.tsx` | Bước Shadowing (kiểm tra micro + 4 chế độ) | Thêm bước chọn quyền riêng tư bản ghi khi `recordingConsentAt === null` (lần đầu ghi âm của người học) |
| `src/features/player/data.ts`, `src/app/(app)/lesson/[slug]/learn/page.tsx`, `src/features/listening/components/lesson-flow.tsx` | Tải `profile` và truyền xuống `ShadowingStep` | Truyền thêm `recordingRetentionDays` và `recordingConsentAt` (boolean `needsRecordingConsent`) xuống `ShadowingStep` |
| `src/app/admin/dashboard/page.tsx`, `src/features/admin/data.ts`, `src/content/admin.ts` | Dashboard admin đã có các thẻ thống kê hệ thống, người học, chấm phát âm | Thêm thẻ **Job xóa bản ghi** (lần chạy gần nhất, số file đã xóa, trạng thái/lỗi) |
| `src/components/footer.tsx`, `src/proxy.ts` | Footer trang landing chưa có link `/privacy`; `proxy.ts` chỉ bảo vệ các route app/admin | Thêm trang công khai `src/app/privacy/page.tsx` và gắn link từ footer, `/settings`, và hộp thoại lần đầu ghi âm |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Định dạng gói tải về dữ liệu (JSON + audio) là gì? | Xuất file `.zip` (`GET /api/account/export`) chứa `data.json` và thư mục `recordings/<tên-file>.wav` bằng bộ tạo ZIP chuẩn STORE + CRC32 thuần Node (~80 dòng, không thêm thư viện ngoài). | Tự quyết (theo chỉ thị tự động của người dùng) |
| 2 | Cách nhận biết "lần đầu ghi âm" để hỏi thời hạn lưu bản ghi? | Thêm cột `profile.recording_consent_at timestamptz` (mặc định `null`). Khi `null` và đang ở chế độ `learner`, `ShadowingStep` hiện thẻ/hộp chọn trước khi bắt đầu phiên ghi âm đầu tiên; xác nhận sẽ lưu `recording_retention_days` và đặt `recording_consent_at = now()`. | Tự quyết |
| 3 | Khi người học đổi thời hạn lưu bản ghi trong Cài đặt, bản ghi cũ xử lý thế nào? | Khi chọn `7`, `30` hoặc `90` ngày: cập nhật `audio_expires_at = created_at + N ngày` cho các bản ghi hiện có để không bản ghi nào sống quá thời hạn mới. Khi chọn `0` (Không lưu): áp dụng ngay cho bản ghi mới, đồng thời ghi rõ nút **Xóa toàn bộ bản ghi** ngay bên dưới nếu muốn xóa các bản ghi đã lưu trước đó (tránh xóa nhầm ngoài ý muốn). | Tự quyết |
| 4 | Bảo vệ route Vercel Cron xóa bản ghi quá hạn thế nào? | `GET /api/cron/cleanup-recordings` kiểm tra header `Authorization: Bearer <CRON_SECRET>` bằng `timingSafeEqual`; fail-closed (trả `503` nếu thiếu `CRON_SECRET`, `401` nếu sai/thiếu header). Lịch trong `vercel.json`: `0 19 * * *` (02:00 giờ Việt Nam hằng ngày). | Tự quyết |
| 5 | Xác nhận xóa tài khoản cần mức an toàn nào? | Yêu cầu mở bước xác nhận hai lớp trên giao diện (nhập đúng cụm `XOA TAI KHOAN` hoặc `XÓA TÀI KHOẢN`, không phân biệt hoa thường/dấu) trước khi bật nút xóa vĩnh viễn; server kiểm tra phiên + Origin + xóa file kho `recordings/<user_id>/` + xóa `auth.users` bằng `system()` + xóa cookie phiên. | Tự quyết |

## 4. Phạm vi

**Trong phạm vi:**

- Migration DB: thêm `profile.recording_consent_at`, bảng `public.recording_cleanup_run` (bật RLS, chỉ admin SELECT, cron ghi qua `system()`), pgTAP test và sinh lại `src/lib/db/types.ts`.
- Mở rộng kho lưu trữ `src/lib/storage/`: thêm `readObjectBytes` và `listObjects` cho cả driver `local` và `s3` (S3 ListObjectsV2).
- Hộp chọn quyền riêng tư lần đầu ghi âm trong `ShadowingStep` (`7`, `30`, `90` ngày hoặc `Không lưu`), lưu qua `POST /api/settings/recording-retention`.
- Mục **Dữ liệu & quyền riêng tư** tại `/settings`: đổi thời hạn lưu, xem số lượng bản ghi đang lưu, xóa toàn bộ bản ghi, tải về dữ liệu (`.zip` gồm JSON + file `.wav`), xóa tài khoản vĩnh viễn.
- Route cron `GET /api/cron/cleanup-recordings` + `vercel.json` + cập nhật `.env.example` (`CRON_SECRET`).
- Ô trạng thái **Job xóa bản ghi** trên `/admin/dashboard` (lần chạy gần nhất, số file đã xóa, lỗi nếu có).
- Trang chính sách riêng tư `/privacy` (công khai, tiếng Việt, nêu rõ nhà cung cấp chấm phát âm & LLM xử lý gì và đối chiếu Nghị định 13/2023/NĐ-CP) + link từ Footer, `/settings` và hộp thoại lần đầu ghi âm.
- Unit test, pgTAP test, và kiểm tra UI 375/768/1280 px.

**Ngoài phạm vi:**

- Gửi email xác nhận sau khi xóa tài khoản hoặc hàng đợi xóa trễ (soft-delete 30 ngày) — story yêu cầu xóa ngay khi xác nhận.
- Chức năng admin xem/tải bản ghi người học (cấm theo AC, trừ `E06-US04` đã có riêng).
- Nén deflate/gzip cho file `.wav` trong ZIP (WAV không nén nhiều, STORE nhanh, ít RAM và chuẩn mọi hệ điều hành).

**Anti-goal:** Để sót file audio trong kho `recordings/<user_id>/` sau khi xóa tài khoản/xóa bản ghi, hoặc để cổng cron mở khi thiếu `CRON_SECRET`, hoặc để admin đọc được bản ghi/đường dẫn file cá nhân từ bảng log job xóa.

## 5. Giải pháp

1. **Dữ liệu & Storage:** Thêm migration `20261226130000_recording_privacy_cleanup.sql` bổ sung `profile.recording_consent_at` và bảng `recording_cleanup_run` (chỉ lưu số liệu tổng hợp, không có `user_id` hay `audio_path`). Bổ sung `readObjectBytes` và `listObjects` vào `src/lib/storage/objects.ts` và `src/lib/storage/s3.mjs` (ListObjectsV2 hỗ trợ `ContinuationToken`) để mọi thao tác xuất dữ liệu và dọn sạch kho hoạt động đồng nhất trên cả `local` và `s3`.
2. **Luồng người học:**
   - Trong `getLearnLesson`, lấy thêm `recording_retention_days` và `recording_consent_at` từ `profile`. `ShadowingStep` hiện thẻ chọn quyền riêng tư khi lần đầu ghi âm (`mode === "learner"` và `needsRecordingConsent`).
   - Tại `/settings`, thêm `DataPrivacyCard` gồm 4 khối rõ ràng: Thời hạn lưu bản ghi (4 mức 0/7/30/90 ngày), Xóa toàn bộ bản ghi (kèm xác nhận), Tải về dữ liệu (link/nút gọi `GET /api/account/export`), và Vùng nguy hiểm — Xóa tài khoản (xác nhận nhập chuỗi + `POST /api/account/delete`).
   - Bộ đóng gói ZIP thuần Node (`src/lib/privacy/zip.ts`) tạo file `.zip` chuẩn PKZIP STORE + CRC32 không cần thư viện ngoài.
3. **Cron & Dashboard Admin:**
   - `GET /api/cron/cleanup-recordings` xác thực `CRON_SECRET` fail-closed, chạy trong `system()`, quét các dòng `speech_attempt` có `audio_path is not null and audio_expires_at <= now()` theo từng lô, xóa file qua `deleteObject`, cập nhật `audio_path = null, audio_expires_at = null` cho các dòng xóa thành công, và ghi kết quả vào `recording_cleanup_run`.
   - `getAdminRecordingCleanupStatus()` trong `src/features/admin/data.ts` đọc bản ghi mới nhất từ `recording_cleanup_run` qua `withUser` (RLS `is_admin()`) và hiển thị trên `/admin/dashboard`.
4. **Trang `/privacy`:** Server component tĩnh/cache được, trình bày rõ ràng theo design system NóiĐi.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Thêm thư viện `jszip` / `archiver` | Không cần thiết vì ZIP STORE + CRC32 thuần Node chỉ ~80 dòng, không tăng bundle và không thêm phụ thuộc mới |
| Chỉ xóa file ghi trong `speech_attempt.audio_path` khi xóa tài khoản | Có thể bỏ sót file mồ côi nếu lần ghi trước bị lỗi giữa chừng; dùng `listObjects("recordings", userId + "/")` kết hợp danh sách DB đảm bảo xóa sạch 100% |
| Cho cron chạy bằng `withUser` | Cron không có phiên người dùng và cần dọn bản ghi của mọi user quá hạn; AC chỉ rõ chạy bằng `system()` |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - `public.profile`: thêm cột `recording_consent_at timestamptz null`.
  - `public.recording_cleanup_run`: `id uuid pk`, `started_at timestamptz`, `finished_at timestamptz`, `status text ('running'|'ok'|'error')`, `deleted_files int`, `cleared_rows int`, `error_message text`. RLS: chỉ `noidi_app` với `public.is_admin()` được SELECT; cấm INSERT/UPDATE/DELETE từ `noidi_app`.
- **API / server:**
  - `POST /api/settings/recording-retention`: kiểm Origin + phiên; nhận `{ retentionDays: 0 | 7 | 30 | 90 }`; cập nhật `profile` (`recording_retention_days`, `recording_consent_at = coalesce(recording_consent_at, now())`); nếu `retentionDays > 0`, cập nhật `audio_expires_at` của các bản ghi đang lưu để không vượt quá hạn mới.
  - `POST /api/account/recordings/delete`: kiểm Origin + phiên; xóa toàn bộ file `recordings/<user_id>/` (qua `listObjects` + DB) và đặt `audio_path = null, audio_expires_at = null` trên `speech_attempt`.
  - `GET /api/account/export`: kiểm phiên; đọc toàn bộ dữ liệu người học qua `withUser` + đọc file audio còn lưu qua `readObjectBytes`; trả `application/zip` với `Cache-Control: private, no-store`.
  - `POST /api/account/delete`: kiểm Origin + phiên + `confirm` hợp lệ; xóa toàn bộ file `recordings/<user_id>/`, sau đó `system()` chạy `delete from auth.users where id = $1`, xóa cookie phiên `noidi_session`.
  - `GET /api/cron/cleanup-recordings`: kiểm `Authorization: Bearer <CRON_SECRET>` (fail-closed); chạy `cleanupExpiredRecordings()` qua `system()`, ghi log `recording_cleanup_run`.
- **UI:**
  - `ShadowingStep`: thẻ chọn quyền riêng tư lần đầu ghi âm (radio 4 lựa chọn, mặc định 30 ngày, nút Xác nhận, link `/privacy`).
  - `/settings`: thẻ **Dữ liệu & quyền riêng tư** (chọn thời hạn, số bản ghi hiện có, nút Xóa toàn bộ bản ghi có xác nhận, nút Tải về dữ liệu `.zip`, khối Xóa tài khoản có ô nhập xác nhận).
  - `/admin/dashboard`: khối **Job xóa bản ghi** (lần chạy gần nhất, số file đã xóa, trạng thái / lỗi nếu có).
  - `/privacy`: trang chính sách riêng tư đầy đủ, dễ đọc, có link quay lại và nút mở Cài đặt dữ liệu.
- **Dịch vụ ngoài, biến môi trường:**
  - Thêm `CRON_SECRET` vào `.env.example` (chỉ server đọc, ≥ 16 ký tự).
  - Không thêm dịch vụ trả phí mới; dùng Vercel Cron có sẵn và driver storage `local`/`s3`.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Mặc định 30 ngày; chọn "không lưu" thì audio chỉ dùng để chấm, chỉ giữ điểm số | `profile.recording_retention_days` mặc định 30; hộp chọn lần đầu ghi âm + `/settings` cho đổi 0/7/30/90; `/api/speech-assess` không gọi `putObject` khi `= 0` | unit (`recording-retention`, `speech-assess`), pgTAP (`17_speech_recordings_retention`, `22_recording_privacy_cleanup`), UI Playwright |
| Job hằng ngày xóa bản ghi quá hạn (route được bảo vệ, Vercel Cron, `system()`); có log số file đã xóa, hiện trên dashboard admin | `GET /api/cron/cleanup-recordings` bảo vệ bằng `CRON_SECRET`, `vercel.json` cron hằng ngày, ghi `recording_cleanup_run`, hiện trên `/admin/dashboard` | unit (`cleanup-recordings` route + logic), pgTAP RLS `recording_cleanup_run`, UI admin dashboard |
| Xóa tài khoản xóa hồ sơ, bản ghi, điểm số, sổ từ ngay khi xác nhận: xóa `auth.users` + xóa mọi file `recordings/<user_id>/` qua `deleteObject` | `POST /api/account/delete` liệt kê và xóa mọi object `recordings/<user_id>/` qua `deleteObject`, rồi `system()` xóa `auth.users` (cascade mọi bảng + phiên), xóa cookie | unit (`account/delete` route), pgTAP kiểm tra cascade khi xóa `auth.users` |
| Tải về dữ liệu dạng JSON + file audio còn lưu | `GET /api/account/export` đóng gói `.zip` gồm `data.json` và `recordings/*.wav` | unit (`zip.test.ts`, `account/export` route) |
| Trang chính sách riêng tư ngắn nêu nhà cung cấp chấm phát âm & LLM xử lý gì; đối chiếu quy định BVDLCN Việt Nam | `src/app/privacy/page.tsx` + link ở Footer, `/settings`, hộp chọn lần đầu ghi âm | unit/render test + kiểm tra UI 375/768/1280 px |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client gọi thẳng `GET /api/cron/cleanup-recordings` không có token, sai token, hoặc thiếu `CRON_SECRET` trên server | Thiếu `CRON_SECRET` → trả `503` (fail-closed); sai/thiếu header → trả `401`, không chạy job | Unit test `src/app/api/cron/cleanup-recordings/route.test.ts` |
| Client dùng phiên user A gọi `POST /api/account/delete`, `POST /api/account/recordings/delete`, `GET /api/account/export`, hoặc `POST /api/settings/recording-retention` kèm `userId` của user B trong body/query | Server hoàn toàn bỏ qua `userId` từ client, chỉ dùng `user.id` từ phiên xác thực và `withUser(user)`; không bao giờ đọc/xóa dữ liệu hay file của user B | Unit test các route + pgTAP RLS |
| Người học không phải admin đọc bảng `recording_cleanup_run` qua `withUser` | RLS chặn: không thấy dòng nào và bị từ chối INSERT/UPDATE/DELETE | pgTAP `db/tests/22_recording_privacy_cleanup.test.sql` |
| Một file trong kho storage bị lỗi khi xóa trong job cron | Job ghi nhận lỗi trong `recording_cleanup_run`, KHÔNG xóa `audio_path` của dòng bị lỗi để lần chạy sau thử lại, nhưng vẫn tiếp tục xóa các file khác | Unit test `cleanup-recordings` |
| Xuất dữ liệu khi người học có dòng `speech_attempt.audio_path` nhưng file trên storage đã bị xóa/mất | Xuất `.zip` vẫn thành công với `data.json` đầy đủ và ghi chú file nào còn/thiếu, không trả 500 | Unit test `account/export` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Xóa tài khoản thất bại giữa chừng sau khi đã xóa file hoặc trước khi xóa DB | Xóa file storage trước khi xóa `auth.users` (nếu xóa file lỗi thì báo lỗi để người dùng thử lại, chưa mất tài khoản); `deleteObject` idempotent khi file không còn |
| Người dùng có nhiều file WAV làm export `.zip` tốn RAM | Giới hạn tối đa 50 file WAV / 50 MB audio trong một lần xuất (thực tế mỗi câu chỉ giữ tối đa 2 file first/best nên rất nhỏ), kèm ghi chú trong manifest nếu vượt |
| Driver S3 `listObjects` có phân trang > 1000 object | Hỗ trợ vòng lặp `ContinuationToken` trong `s3ListObjects` |

## 10. Chia bước lớn

1. **DB & Types:** Migration `20261226130000_recording_privacy_cleanup.sql`, pgTAP `db/tests/22_recording_privacy_cleanup.test.sql`, chạy `npm run db:reset && npm run db:types && npm run db:test`.
2. **Storage & Privacy Core:** Thêm `readObjectBytes` + `listObjects` (`objects.ts`, `s3.mjs`), bộ đóng gói ZIP thuần Node (`src/lib/privacy/zip.ts`), logic xóa/xuất dữ liệu và dọn bản ghi quá hạn (`src/lib/privacy/`).
3. **API Routes & Cron:** `POST /api/settings/recording-retention`, `POST /api/account/recordings/delete`, `GET /api/account/export`, `POST /api/account/delete`, `GET /api/cron/cleanup-recordings`, `vercel.json`, `.env.example`.
4. **UI Người học & Chính sách riêng tư:** Trang `/privacy` + link ở Footer; `DataPrivacyCard` ở `/settings`; thẻ chọn quyền riêng tư lần đầu ghi âm trong `ShadowingStep` + nối dữ liệu từ `getLearnLesson`.
5. **UI Admin Dashboard:** `getAdminRecordingCleanupStatus()` trong `src/features/admin/data.ts` + thẻ **Job xóa bản ghi** trên `/admin/dashboard`.
6. **Xác minh & UI check:** Chạy `verify.mjs` (lint, types, test, schema, build, db) + kiểm tra UI Playwright 375/768/1280 px.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính cho cả người học và admin
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa (`CRON_SECRET`)
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
