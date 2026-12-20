---
id: E06-US04
status: approved
updated: 2026-12-20
---

# Plan · E06-US04 · Báo chấm sai

## 1. Hiểu story

Cho phép người học báo cáo ngay tại kết quả chấm phát âm khi thấy máy chấm lệch (chọn 1 trong 3 lý do + ghi chú tùy chọn, gửi dưới 10 giây), đồng thời cung cấp trang quản trị **Báo chấm sai** (`/admin/score-reports`) để admin xem danh sách báo cáo, lọc theo âm vị / lý do / trạng thái, mở chi tiết từng câu với điểm theo từ & âm vị, nghe lại bản ghi qua URL ký ngắn hạn (≤ 1 giờ, chỉ với bản ghi gắn với báo cáo mà người học cho phép lưu), ghi chú nội bộ và đánh dấu "Đã xem".

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | Bảng `score_report (id, attempt_id, user_id, reason, note, created_at)` với RLS chủ nhân SELECT/INSERT; `speech_attempt` chỉ có RLS chủ nhân | Cần migration mở rộng `score_report` (`status`, `admin_note`, `reviewed_by`, `reviewed_at`, `phonemes`), thêm RLS admin đọc/cập nhật `score_report`, và RLS admin **chỉ** đọc `speech_attempt` có `score_report` gắn kèm |
| `src/lib/storage/recordings.ts` | `createRecordingSignedUrl(userId, path, expiresInSeconds)` kiểm `isOwnRecordingPath` và ký HMAC ≤ 1 giờ | Dùng trực tiếp ở server để tạo URL nghe bản ghi (15 phút = 900 giây ≤ 1 giờ) cho admin khi mở chi tiết một báo cáo |
| `src/app/api/speech-assess/route.ts` | Lưu `speech_attempt` (`words`, `raw.referenceText`, `audio_path`, `audio_expires_at`) và trả `attemptId` khi `persist=1` | Cung cấp `attemptId` gắn với kết quả chấm hiện tại để người học gửi báo cáo |
| `src/features/scoring/components/pronunciation-feedback.tsx` | Hiển thị điểm tổng, chip từ 3 màu + bỏ sót/thừa, thẻ chi tiết từ (IPA, âm vị, nghe từ gốc/của mình), lỗi ưu tiên | Tái sử dụng ở trang chi tiết `/admin/score-reports` để xem kết quả chấm theo từ/âm vị và nghe từng từ của người học |
| `src/features/shadowing/components/repeat-session.tsx` | Hiển thị `PronunciationFeedback` ở pha `result`, truyền `lastResult` (có `attemptId` khi học thật, không có khi admin preview) | Gắn nút **Chấm sai?** và form gửi nhanh ngay dưới kết quả khi `lastResult.attemptId` tồn tại; tự dừng đếm ngược tự chuyển câu khi mở form |
| `src/features/admin/nav.ts`, `src/content/admin.ts` | Khai báo menu trái admin và toàn bộ chuỗi UI admin | Thêm mục **Báo chấm sai** (`/admin/score-reports`) và bộ copy tiếng Việt |
| `src/app/admin/error-rules/page.tsx`, `actions.ts` | Mẫu trang quản trị master-detail dùng `AdminPage`, `Suspense`, DAL `server-only`, Server Actions gọi `requireAdmin` | Làm chuẩn kiến trúc và UI cho `/admin/score-reports` |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Có cho phép một người học gửi nhiều báo cáo cho cùng một `attempt_id` không? | Không — thêm `unique (attempt_id, user_id)` để tránh gửi trùng/spam; API trả `409` kèm thông báo tiếng Việt thân thiện, UI khóa nút sau khi gửi thành công. | Khuyến nghị mặc định (chế độ tự chạy theo yêu cầu người dùng) |
| 2 | Cách trích xuất và lọc **âm vị liên quan** của báo cáo? | Server tự trích xuất mảng `phonemes text[]` từ `speech_attempt.words` lúc tạo báo cáo (ưu tiên các âm vị có điểm thấp hơn ngưỡng `good`, fallback toàn bộ âm vị xuất hiện trong câu, chuẩn hóa & khử trùng) và lưu cột `phonemes` kèm GIN index. Không tin dữ liệu `phonemes` từ client. | Khuyến nghị mặc định |
| 3 | Thời hạn URL ký bản ghi cho admin và thời điểm cấp? | Cấp **chỉ khi mở chi tiết** một báo cáo qua Server Action `getScoreReportDetailAction` (và khi render chi tiết mặc định đầu tiên ở server), thời hạn **900 giây (15 phút ≤ 1 giờ)** qua `createRecordingSignedUrl(attempt.user_id, attempt.audio_path, 900)`. Không lộ `audio_path` thô ra client và không cấp hàng loạt cho cả danh sách. | Khuyến nghị mặc định |
| 4 | Ràng buộc cột `reason` ở DB để không làm vỡ test pgTAP cũ (`02_user_data.test.sql` chèn `'Sai điểm'`)? | DB kiểm `char_length(btrim(reason)) between 1 and 80` và `note is null or char_length(note) <= 500`; tầng API bắt buộc đúng 3 mã chuẩn `correct_marked_wrong`, `wrong_not_caught`, `other`. | Suy ra từ `db/tests/02_user_data.test.sql` |

## 4. Phạm vi

**Trong phạm vi:**

- Migration SQL mở rộng `public.score_report`, siết policy INSERT của người học, thêm policy SELECT/UPDATE cho admin trên `score_report`, và thêm policy SELECT trên `speech_attempt` cho admin **chỉ khi có `score_report` gắn với `attempt_id` đó**; cập nhật `src/lib/db/types.ts` và viết test pgTAP.
- Module logic thuần `src/lib/scoring/score-reports.ts` (kiểu dữ liệu, nhãn lý do/trạng thái, validate input, trích xuất âm vị từ `WordScore[]`, lọc danh sách) kèm unit test.
- API `POST /api/score-reports` (kiểm Origin + phiên + sở hữu `attempt_id` qua RLS + trích âm vị từ DB + chặn gửi trùng) kèm unit test.
- Component `ScoreReportPanel` (`src/features/scoring/components/score-report-panel.tsx`) gắn vào `RepeatSession` ngay tại kết quả câu: bấm **Chấm sai?** → chọn 1 trong 3 lý do → ghi chú tùy chọn → Gửi → lời cảm ơn (< 10 giây, tự dừng auto-next).
- Menu trái admin thêm **Báo chấm sai** (`/admin/score-reports`).
- DAL `src/features/admin/score-reports.ts` (`server-only`, `requireAdmin`), Server Actions `src/app/admin/score-reports/actions.ts`, và trang `/admin/score-reports` với danh sách, bộ lọc (âm vị, lý do, trạng thái), chi tiết (câu tham chiếu, điểm từ/âm vị qua `PronunciationFeedback`, nghe bản ghi bằng URL ký ≤ 1 giờ, ghi chú admin, đánh dấu "Đã xem").

**Ngoài phạm vi:**

- Không tự động tính lại điểm hoặc tự sửa ngưỡng/luật từ báo cáo.
- Không gửi email/thông báo đẩy cho admin hoặc người học khi có báo cáo mới.
- Không thêm nút xuất CSV hay báo cáo thống kê hàng tháng tự động.
- Không thêm trang duyệt kho bản ghi người học (trái ngược AC #3).

**Anti-goal:** Để admin có thể liệt kê hoặc ký URL cho các `speech_attempt` / bản ghi không gắn với `score_report`, hoặc làm form báo cáo rườm rà khiến người học mất hơn 10 giây / bị mất kết quả đang xem.

## 5. Giải pháp

1. **Bảo vệ quyền riêng tư bản ghi ngay từ tầng PostgreSQL RLS:** thay vì dùng `system()` để admin đọc `speech_attempt` (dễ hở nếu quên điều kiện lọc), ta thêm policy RLS trên `public.speech_attempt` cho `noidi_app`: `is_admin() and exists (select 1 from public.score_report r where r.attempt_id = speech_attempt.id)`. Mọi truy vấn admin đều chạy trong `withUser(admin, ...)`. Ngay cả khi có lỗi code ở ứng dụng, Postgres vẫn chặn admin đọc mọi bản ghi không gắn báo cáo.
2. **Ký URL ngắn hạn qua đúng hàm chuẩn `createRecordingSignedUrl`:** khi mở chi tiết một báo cáo có `audio_path` khác `null` và `audio_expires_at` chưa quá hạn, server gọi `createRecordingSignedUrl(row.user_id, row.audio_path, 900)`. Không bao giờ trả `audio_path` hay `user_id` ra client.
3. **Trải nghiệm báo cáo dưới 10 giây:** đặt nút **Chấm sai?** ngay hàng hành động của kết quả câu trong `RepeatSession` (khi `lastResult.attemptId` có mặt). Bấm mở form gọn tại chỗ (3 pill lý do chọn 1 chạm + ô ghi chú tùy chọn + nút Gửi), tự gọi `clearCountdown()` để không bị tự chuyển câu khi đang điền.
4. **Trang quản trị đồng bộ design system:** tái sử dụng `AdminPage`, bố cục master-detail giống `/admin/error-rules`, và tái sử dụng `PronunciationFeedback` để hiển thị trực quan từ/âm vị + cho phép bấm vào từng từ nghe lại đúng đoạn âm thanh của người học.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Dùng `system()` cho admin đọc `score_report` + `speech_attempt` | Bỏ qua RLS, tăng rủi ro lộ bản ghi không có báo cáo; vi phạm quy ước dự án ưu tiên `withUser(user, fn)` |
| Tạo signed URL sẵn cho tất cả báo cáo trong danh sách | Lãng phí ký HMAC và mở rộng diện tiếp xúc URL khi admin chưa mở báo cáo |
| Mở modal toàn màn hình hoặc chuyển sang trang riêng để báo cáo | Tăng thao tác, làm mất ngữ cảnh câu vừa chấm, dễ vượt ngưỡng < 10 giây |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Migration `db/migrations/20261220090000_score_reports.sql`:
    - Mở rộng `public.score_report`: thêm `status text not null default 'new' check (status in ('new', 'reviewed'))`, `admin_note text check (admin_note is null or char_length(admin_note) <= 1000)`, `reviewed_by uuid references auth.users (id) on delete set null`, `reviewed_at timestamptz`, `phonemes text[] not null default '{}'`, ràng buộc `char_length(btrim(reason)) between 1 and 80`, `note is null or char_length(note) <= 500`.
    - Index: `unique (attempt_id, user_id)` (`score_report_attempt_user_uidx`), `score_report_status_created_idx (status, created_at desc)`, `score_report_phonemes_gin_idx using gin (phonemes)`.
    - RLS & GRANT:
      - `grant update (status, admin_note, reviewed_by, reviewed_at) on public.score_report to noidi_app;`
      - Cập nhật policy `"score_report: chủ nhân thêm"` chặn đặt `status != 'new'` hoặc `admin_note/reviewed_by/reviewed_at is not null`.
      - Thêm policy `"score_report: admin đọc"` (`for select to noidi_app using ((select public.is_admin()))`) và `"score_report: admin cập nhật"` (`for update to noidi_app using ((select public.is_admin())) with check ((select public.is_admin()))`).
      - Thêm policy `"speech_attempt: admin đọc lượt có báo cáo"` trên `public.speech_attempt`.
- **API / server:**
  - `POST /api/score-reports`: kiểm Origin, phiên đăng nhập, validate `{ attemptId, reason, note }`, kiểm tra sở hữu `attemptId` qua `withUser`, trích `phonemes` từ `speech_attempt.words`, chèn `score_report`, trả `201` (hoặc `409` nếu đã báo cáo, `404` nếu `attemptId` không thuộc user).
  - DAL `src/features/admin/score-reports.ts`: `listAdminScoreReports()`, `getAdminScoreReportDetail(id)`, `updateAdminScoreReport(id, input)`.
  - Server Actions `src/app/admin/score-reports/actions.ts`: `getScoreReportDetailAction(id)`, `updateScoreReportAction(input)` — đều gọi `requireAdmin("/admin/score-reports")` đầu hàm.
- **UI:**
  - Người học (`RepeatSession` → `ScoreReportPanel`): nút **Chấm sai?** → form inline chọn 1 trong 3 lý do (`Tôi đọc đúng nhưng bị chấm sai`, `Tôi đọc sai mà không bị bắt`, `Khác`), ghi chú tùy chọn, nút **Gửi báo cáo** → trạng thái **Đã gửi báo cáo — cảm ơn bạn!**.
  - Admin (`/admin/score-reports`): thêm mục menu trái **Báo chấm sai**; thanh lọc theo **Trạng thái** (`Tất cả`, `Mới`, `Đã xem`), **Lý do**, **Âm vị IPA**; danh sách báo cáo bên trái; chi tiết bên phải có câu tham chiếu, trình phát `<audio controls>` (nếu có bản ghi chưa hết hạn), `PronunciationFeedback` theo từ & âm vị, ghi chú của admin và nút **Đánh dấu Đã xem** / **Lưu ghi chú**.
- **Dịch vụ ngoài, biến môi trường:** Không cần dịch vụ ngoài hay biến môi trường mới (tái sử dụng `AUTH_SECRET` cho `createRecordingSignedUrl` và kho `recordings` sẵn có).

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Lưu `score_report` liên kết với lần chấm và bản ghi (nếu người học cho phép lưu) | `POST /api/score-reports` xác thực `attemptId` thuộc user và lưu `score_report` liên kết `attempt_id → speech_attempt.id` (nơi giữ `audio_path`/`audio_expires_at` nếu người học cho phép lưu) | Unit test `src/app/api/score-reports/route.test.ts` + pgTAP `db/tests/18_score_reports.test.sql` |
| Trang quản trị liệt kê báo cáo, nghe được bản ghi qua URL ký ngắn hạn tạo ở server (`createRecordingSignedUrl`, ≤ 1 giờ), lọc theo âm vị | `/admin/score-reports` liệt kê báo cáo, lọc theo âm vị/lý do/trạng thái; chi tiết gọi `createRecordingSignedUrl(userId, audioPath, 900)` ở server và phát qua `<audio controls>` + `PronunciationFeedback` | Unit test `src/lib/scoring/score-reports.test.ts`, `src/features/admin/score-reports.test.ts`, `src/features/admin/components/score-reports-client.test.tsx` + Playwright UI check |
| Admin chỉ thấy bản ghi gắn với báo cáo, không duyệt được kho bản ghi của người học | Policy RLS `speech_attempt: admin đọc lượt có báo cáo` chỉ cho admin đọc `speech_attempt` có `exists (score_report)`; không có API/UI liệt kê kho bản ghi; `createRecordingSignedUrl` chỉ gọi cho `audio_path` của `score_report` hợp lệ | pgTAP `db/tests/18_score_reports.test.sql` (kiểm admin không thấy `speech_attempt` chưa báo cáo) + unit test DAL |
| Mỗi báo cáo mất dưới 10 giây để gửi | Nút **Chấm sai?** mở form 1-chạm chọn lý do + nút Gửi ngay tại kết quả câu (tối đa 3 click, không chuyển trang) | Unit test `src/features/scoring/components/score-report-panel.test.tsx` + kiểm tra trực tiếp bằng Playwright |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/score-reports` với `attemptId` của người khác hoặc tự gửi `status: "reviewed"`, `adminNote`, `userId` giả | RLS + kiểm tra sở hữu từ chối (`404`); server bỏ qua mọi trường không nằm trong whitelist (`attemptId`, `reason`, `note`) và luôn chèn với `user.id`, `status='new'` | Unit test `route.test.ts` + pgTAP `18_score_reports.test.sql` |
| Admin truy vấn `public.speech_attempt` trong `withUser(admin, ...)` khi có nhiều lượt chấm chưa bị báo cáo | RLS chỉ trả đúng các `speech_attempt` đã có dòng trong `score_report`; mọi lượt chấm khác trả 0 dòng | pgTAP `18_score_reports.test.sql` |
| Người học không phải admin gọi Server Action `getScoreReportDetailAction` hoặc `updateScoreReportAction` | `requireAdmin` chặn ngay ở đầu hàm, không đọc/cập nhật dữ liệu hay ký URL | Unit test `src/app/admin/score-reports/actions.test.ts` |
| Bản ghi của `speech_attempt` đã hết hạn (`audio_expires_at <= now()`) hoặc `audio_path is null` | Server không tạo signed URL (`recordingUrl: null`), UI hiện thông báo rõ ràng thay vì lỗi broken audio | Unit test `src/features/admin/score-reports.test.ts` + component test |
| Người học bấm **Chấm sai?** khi chế độ tự chuyển câu (`autoCountdownSec`) đang chạy | Form tự dừng đếm ngược để người học không bị mất kết quả đang báo cáo | Unit test `repeat-session.test.tsx` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Sửa ràng buộc bảng `score_report` làm vỡ test pgTAP cũ `02_user_data.test.sql` | Giữ ràng buộc `reason` tương thích (`char_length(btrim(reason)) between 1 and 80`), validate 3 mã enum chặt ở tầng API; chạy đầy đủ `npm run db:check` |
| `speech_attempt.words` có thể `null` hoặc thiếu `phonemes` ở các dữ liệu cũ/giả lập | Hàm `extractReportPhonemes` xử lý phòng thủ (`unknown` → thu hẹp an toàn), trả `[]` nếu không có dữ liệu hợp lệ |

## 10. Chia bước lớn

1. Migration SQL + cập nhật `src/lib/db/types.ts` + test pgTAP `db/tests/18_score_reports.test.sql`.
2. Module logic thuần `src/lib/scoring/score-reports.ts` + unit test.
3. API `POST /api/score-reports` + unit test.
4. UI người học: `ScoreReportPanel` + gắn vào `RepeatSession` + copy + unit test.
5. Admin DAL + Server Actions + menu trái + trang `/admin/score-reports` + unit test.
6. Chạy `verify.mjs`, `db:check`, kiểm tra UI bằng Playwright ở 375 / 768 / 1280 px, tạo PR và review.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không cần mới
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
