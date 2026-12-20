## Báo cáo triển khai · E06-US04 (2026-12-20)

### Các bước đã xong

- [x] **Bước 1 — Migration SQL, cập nhật `types.ts` và test pgTAP**
  - Tạo `db/migrations/20261220090000_score_reports.sql` (thêm 5 cột quản trị, index unique/status/GIN phonemes, `grant update (status, admin_note, reviewed_by, reviewed_at)`, siết policy INSERT của người học, thêm RLS admin cho `score_report` và `speech_attempt` chỉ cho lượt có `score_report`).
  - Cập nhật `src/lib/db/types.ts` bổ sung 5 cột mới cho `score_report`.
  - Tạo `db/tests/19_score_reports.test.sql` (23 assertion pgTAP bao phủ ràng buộc, RLS người học A/B, RLS admin, AC #3 và các biên bảo mật).
- [x] **Bước 2 — Module logic thuần `src/lib/scoring/score-reports.ts`**
  - Tạo `src/lib/scoring/score-reports.ts` (validator tạo/cập nhật báo cáo, `parseStoredWords`, `parseReferenceText`, `extractReportPhonemes`, `isRecordingAvailable`, `filterScoreReports`, `collectAvailablePhonemes`, `SCORE_REPORT_SIGNED_URL_SECONDS = 900`).
  - Tạo `src/lib/scoring/score-reports.test.ts` (13 ca kiểm thử).
- [x] **Bước 3 — API `POST /api/score-reports`**
  - Tạo `src/app/api/score-reports/route.ts` (kiểm `Origin`, `getCurrentUser`, `withUser`, kiểm sở hữu `speech_attempt`, trích âm vị, xử lý trùng `23505` → `409`, `Cache-Control: no-store`).
  - Tạo `src/app/api/score-reports/route.test.ts` (7 ca kiểm thử).
- [x] **Bước 4 — UI người học (`ScoreReportPanel` + gắn vào `RepeatSession`)**
  - Cập nhật `src/content/shadowing.ts` thêm copy `repeat.report`.
  - Tạo `src/features/scoring/components/score-report-panel.tsx` và `src/features/scoring/components/score-report-panel.test.tsx` (5 ca kiểm thử).
  - Cập nhật `src/features/shadowing/components/repeat-session.tsx` gắn `ScoreReportPanel` với `key={lastResult.attemptId}` và `onOpen={controller.clearCountdown}` (chỉ hiện khi có `lastResult.attemptId`), cập nhật `src/features/shadowing/components/repeat-session.test.tsx` (12 ca kiểm thử).
- [x] **Bước 5 — Admin nav, copy, DAL và Server Actions**
  - Cập nhật `src/content/admin.ts` (`scoreReports`, `scoreReportsPage`) và `src/features/admin/nav.ts` (thêm mục **Báo chấm sai** `/admin/score-reports`).
  - Tạo `src/features/admin/score-reports.ts` (`server-only`, luôn dùng `withUser(admin, ...)`, signed URL 900 s qua `createRecordingSignedUrl`, không lộ `audio_path`/`user_id`) và `src/features/admin/score-reports.test.ts` (5 ca kiểm thử).
  - Tạo `src/app/admin/score-reports/actions.ts` và `src/app/admin/score-reports/actions.test.ts` (3 ca kiểm thử).
- [x] **Bước 6 — Trang quản trị `/admin/score-reports` và UI `ScoreReportsClient`**
  - Tạo `src/app/admin/score-reports/page.tsx` (`AdminPage` + `<Suspense>`).
  - Tạo `src/features/admin/components/score-reports-client.tsx` (bộ lọc trạng thái/lý do/âm vị, master-detail, `<audio controls>`, `PronunciationFeedback`, form ghi chú & đánh dấu Đã xem) và `src/features/admin/components/score-reports-client.test.tsx` (5 ca kiểm thử).

### Lệnh xác minh

- `./node_modules/.bin/vitest run src/lib/scoring/score-reports.test.ts` → 13/13 ĐẠT
- `./node_modules/.bin/vitest run src/app/api/score-reports/route.test.ts` → 7/7 ĐẠT
- `./node_modules/.bin/vitest run src/features/scoring/components/score-report-panel.test.tsx src/features/shadowing/components/repeat-session.test.tsx` → 17/17 ĐẠT
- `./node_modules/.bin/vitest run src/features/admin/score-reports.test.ts src/app/admin/score-reports/actions.test.ts` → 8/8 ĐẠT
- `./node_modules/.bin/vitest run src/features/admin/components/score-reports-client.test.tsx` → 5/5 ĐẠT
- `node scripts/agents/verify.mjs` → `lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline` ĐẠT; phát hiện lỗi prerender `Date.now()` trước `requireAdmin()` trong `src/features/admin/score-reports.ts` và đã sửa.
- `node scripts/agents/verify.mjs lint types test build` → `lint`, `types`, `test`, `build` ĐẠT (0 lỗi).
- `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db` → ĐẠT toàn bộ migration + pgTAP (kể cả `19_score_reports.test.sql` 23/23) + DB integration tests.

### Chặn

(Không có)

### Ghi chú cho reviewer

- Ruling: Đổi tham số mặc định `nowMs = Date.now()` trong `src/features/admin/score-reports.ts` thành `nowMs?: number` và gọi `nowMs ?? Date.now()` sau `await requireAdmin("/admin/score-reports")` — Next.js 16.4 Cache Components báo lỗi prerender nếu `Date.now()` chạy trước dynamic data access (`cookies()` trong `requireAdmin`) — Cái giá nếu sai: bằng 0 (hành vi runtime giống hệt, chỉ dời đánh giá thời gian xuống sau bước xác thực).
- Đã chạy xác minh DB ngoài sandbox (`npm run db:reset`, `npm run db:types`, `node scripts/agents/verify.mjs db`) — ĐẠT (dùng helper `SECURITY DEFINER` `public.speech_attempt_has_score_report` để tránh đệ quy RLS giữa `score_report` và `speech_attempt`).

## Kiểm tra UI

- **Môi trường:** `NOIDI_SPEECH_FAKE=1 npm run dev` (`http://localhost:8050`), trình duyệt Chromium headless qua Playwright (`~/.cache/ms-playwright/chromium-1248`). Dữ liệu kiểm thử tạm (tài khoản & phiên người học/admin, lượt chấm và báo cáo mẫu cùng tệp WAV tạm trong `.storage/recordings/`) đã được dọn sạch và dev server đã tắt sau khi kiểm tra.
- **Lỗi runtime:** `0` console error, `0` console warning, `0` page error, `0` failed network request trên tất cả các màn hình kiểm tra.

### Ma trận màn hình × khổ

| Màn hình | 375 px | 768 px | 1280 px | Ảnh chụp |
| --- | --- | --- | --- | --- |
| `/lesson/standup-delay-b1/learn` (Shadowing → Nghe – nhắc lại, `ScoreReportPanel`) | Đạt (0 tràn ngang) | Đạt (0 tràn ngang) | Đạt (0 tràn ngang) | `docs/work/E06-US04/screens/learner-score-report-375.png`, `docs/work/E06-US04/screens/learner-score-report-768.png`, `docs/work/E06-US04/screens/learner-score-report-1280.png` |
| `/admin/lessons/standup-delay-b1/preview` (chế độ xem trước, không có `attemptId`) | — | — | Đạt (ẩn nút **Chấm sai?**) | Kiểm tra trực tiếp DOM (`count = 0`) |
| `/admin/score-reports` (mặc định, có bản ghi WAV — đã xác minh lại sau vòng sửa) | Đạt (0 tràn ngang) | Đạt (0 tràn ngang) | Đạt (0 tràn ngang) | `docs/work/E06-US04/screens/admin-score-reports-375.png`, `docs/work/E06-US04/screens/admin-score-reports-768.png`, `docs/work/E06-US04/screens/admin-score-reports-1280.png` |
| `/admin/score-reports` (báo cáo không có bản ghi) | — | — | Đạt | `docs/work/E06-US04/screens/admin-score-reports-no-recording-1280.png` |
| `/admin/score-reports` (sau khi lưu ghi chú & đánh dấu Đã xem) | Đạt (xem ảnh 375) | Đạt (xem ảnh 768) | Đạt | `docs/work/E06-US04/screens/admin-score-reports-reviewed-1280.png` |

### Các hạng mục đã xác minh

- **Luồng người học (`/lesson/standup-delay-b1/learn`, Shadowing → Nghe – nhắc lại):**
  - Sau khi hoàn thành 1 lượt chấm thật trả về `attemptId`, nút **Chấm sai?** hiển thị ngay cạnh nút **So sánh** dưới `PronunciationFeedback`.
  - Khi đạt điểm chuyển tự động (`autoCountdownSec` đang hiện *"Tự sang câu tiếp sau 2 giây"*), bấm **Chấm sai?** lập tức dừng đếm ngược và giữ nguyên câu hiện tại (chờ 2.5 s không tự chuyển câu).
  - Biểu mẫu inline mở mượt với đủ 3 lựa chọn lý do (`role="radiogroup"`, 3 `role="radio"`), ô ghi chú tùy chọn có đếm ký tự (`37/500`), nút **Gửi báo cáo** và **Hủy**.
  - Chọn lý do, nhập ghi chú và bấm **Gửi báo cáo** hoàn tất nhanh (`< 10 s`), hiển thị thông báo cảm ơn `role="status"` (*"Cảm ơn bạn đã báo cáo! Đội ngũ sẽ nghe lại để cải thiện độ chính xác."*) và khóa nút thành **Đã báo cáo** (`disabled`).
  - Ở chế độ xem trước admin (`/admin/lessons/standup-delay-b1/preview`, `persist=0`, không có `attemptId`), nút **Chấm sai?** không hiển thị (`count = 0`).
- **Trang quản trị (`/admin/score-reports`):**
  - **Menu trái:** Có mục **Báo chấm sai** (`/admin/score-reports`) với icon `Flag`, highlight đúng trạng thái đang chọn.
  - **Bố cục chi tiết (xác minh lại ở 1280 px):** Cả 5 ô **Điểm chi tiết** (`Tổng`, `Chính xác`, `Trôi chảy`, `Đầy đủ`, `Ngữ điệu`) thẳng đáy tuyệt đối (`justify-between`, lệch `0 px`); dòng metadata danh sách (*"Đọc đúng bị chấm sai · 72/100"*) không còn dấu `·` lẻ cuối dòng.
  - **Bản ghi âm thanh (`<audio controls>`):** URL ký ngắn hạn (15 phút) tải thành công (`200`/`206`, `audio/wav`). Báo cáo không có bản ghi hiển thị hộp thông báo *"Người học không lưu bản ghi hoặc bản ghi đã hết hạn lưu trữ."*.
  - **Bộ lọc & cập nhật quản trị:** Lọc theo âm vị, lý do, trạng thái, nút `Xóa bộ lọc`, lưu ghi chú (`role="status"` *"Đã cập nhật báo cáo."*) và chuyển trạng thái **Đánh dấu Đã xem** / **Chuyển về Mới** đều hoạt động chính xác; báo cáo người học vừa gửi xuất hiện ngay trên trang quản trị.
- **A11y & Design tokens:** Không có vùng chạm `< 44 px` trong `main` ở cả 3 khổ 375/768/1280 px cho cả 2 màn hình; viền focus `tangerine` 3 px rõ ràng; đủ `aria-expanded`, `role="radiogroup"`, `role="radio"`, `role="status"`, `<label htmlFor>`, `aria-label` trên `<audio>` và `lang="en"` trên câu tiếng Anh.

### Chỗ lệch theo mức nghiêm trọng

- **Nghiêm trọng:** 0
- **Trung bình:** 0
- **Nhẹ:** 0 (lệch căn đáy 5 ô điểm chi tiết ở `1280 px` và dấu `·` lẻ ở dòng metadata từ vòng trước đã được khắc phục và xác minh lại).
