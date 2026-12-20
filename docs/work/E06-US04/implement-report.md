## Báo cáo triển khai · E06-US04 (2026-12-20)

### Các bước đã xong

- [x] **Bước 1 — Migration SQL, cập nhật `types.ts` và test pgTAP**
  - Tạo `db/migrations/20261220090000_score_reports.sql` (thêm 5 cột quản trị, index unique/status/GIN phonemes, `grant update (status, admin_note, reviewed_by, reviewed_at)`, siết policy INSERT của người học, thêm RLS admin cho `score_report` và `speech_attempt` chỉ cho lượt có `score_report`).
  - Cập nhật `src/lib/db/types.ts` bổ sung 5 cột mới cho `score_report`.
  - Tạo `db/tests/18_score_reports.test.sql` (20 assertion pgTAP bao phủ ràng buộc, RLS người học A/B, RLS admin và AC #3).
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

### Chặn

(Không có)

### Ghi chú cho reviewer

- Ruling: Đổi tham số mặc định `nowMs = Date.now()` trong `src/features/admin/score-reports.ts` thành `nowMs?: number` và gọi `nowMs ?? Date.now()` sau `await requireAdmin("/admin/score-reports")` — Next.js 16.4 Cache Components báo lỗi prerender nếu `Date.now()` chạy trước dynamic data access (`cookies()` trong `requireAdmin`) — Cái giá nếu sai: bằng 0 (hành vi runtime giống hệt, chỉ dời đánh giá thời gian xuống sau bước xác thực).
- Điều phối viên cần chạy bước xác minh DB ngoài sandbox: `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db`.

## Kiểm tra UI

- **Môi trường:** `NOIDI_SPEECH_FAKE=1 npm run dev` (`http://localhost:8050`), trình duyệt Chromium headless qua Playwright (lưu ý: `noidi_playwright` MCP báo thiếu `/opt/google/chrome/chrome` trên máy nên dùng trực tiếp `playwright` Chromium đã cài sẵn ở `~/.cache/ms-playwright/chromium-1248`). Dữ liệu kiểm thử tạm (1 admin session, 2 báo cáo mẫu gồm 1 bản ghi WAV thật trong `.storage/recordings/<userId>/sample.wav` và 1 báo cáo không có bản ghi) đã được dọn sạch và dev server đã tắt sau khi kiểm tra.
- **Lỗi runtime:** `0` console error, `0` console warning, `0` page error, `0` failed network request.

### Ma trận màn hình × khổ

| Màn hình | 375 px | 768 px | 1280 px | Ảnh chụp |
| --- | --- | --- | --- | --- |
| `/admin/score-reports` (mặc định, có bản ghi WAV) | Đạt (0 tràn ngang) | Đạt (0 tràn ngang) | Đạt (0 tràn ngang) | `docs/work/E06-US04/screens/admin-score-reports-375.png`, `docs/work/E06-US04/screens/admin-score-reports-768.png`, `docs/work/E06-US04/screens/admin-score-reports-1280.png` |
| `/admin/score-reports` (báo cáo không có bản ghi) | — | — | Đạt | `docs/work/E06-US04/screens/admin-score-reports-no-recording-1280.png` |
| `/admin/score-reports` (sau khi lưu ghi chú & đánh dấu Đã xem) | Đạt (xem ảnh 375) | Đạt (xem ảnh 768) | Đạt | `docs/work/E06-US04/screens/admin-score-reports-reviewed-1280.png` |

### Các hạng mục đã xác minh

- **Menu trái:** Có mục **Báo chấm sai** (`/admin/score-reports`) với icon `Flag`, highlight đúng trạng thái đang chọn.
- **Bản ghi âm thanh (`<audio controls>`):** URL ký `/media/recordings/<userId>/sample.wav?expires=...&sig=...` tải thành công (`200` và `206 Partial Content`, `content-type: audio/wav`, `readyState = 4`, `duration = 1.2s`). Báo cáo không có bản ghi hiển thị hộp thông báo *"Người học không lưu bản ghi hoặc bản ghi đã hết hạn lưu trữ."*.
- **Bộ lọc:** Lọc theo âm vị (`/θ/` → còn 1 báo cáo), kết hợp lý do (`wrong_not_caught` → hiện `StateNotice` rỗng + nút `Xóa bộ lọc`), bấm `Xóa bộ lọc` (khôi phục 2 báo cáo), lọc trạng thái (`Đã xem (0)` → rỗng, `Tất cả (2)` → 2 báo cáo) đều hoạt động chính xác.
- **Chi tiết & `PronunciationFeedback`:** Hiển thị đầy đủ câu tham chiếu (`lang="en"`), bài học + CEFR, lý do & ghi chú người học, 5 ô điểm thành phần, chip từ màu đúng token (`good`/`warn`/`bad`), bấm chip từ mở thẻ chi tiết từ.
- **Cập nhật quản trị:** Nhập ghi chú admin → bấm **Lưu ghi chú** hiện thông báo `role="status"` *"Đã cập nhật báo cáo."*; bấm **Đánh dấu Đã xem** cập nhật ngay badge thành **Đã xem**, đổi nút thành **Chuyển về Mới**, cập nhật số đếm bộ lọc (`Mới (1)`, `Đã xem (1)`).
- **A11y & Design tokens:** Không có vùng chạm `< 44 px` trong `main`; đủ `<label htmlFor>` cho 2 `<select>`, `role="group"` `aria-label="Lọc theo trạng thái"`, `aria-label="Bản ghi của người học"` trên `<audio>`, `lang="en"` trên câu tiếng Anh; màu và bo góc khớp `design-system.md`.

### Chỗ lệch theo mức nghiêm trọng

- **Nghiêm trọng:** 0
- **Trung bình:** 0
- **Nhẹ:** 1 — Ở khổ `1280 px`, trong hàng 5 ô **Điểm chi tiết**, nhãn *"Chính xác"* xuống 2 dòng còn 4 nhãn kia 1 dòng nên số điểm `68` nằm thấp hơn nhẹ so với 4 ô còn lại (có thể thêm `justify-between` nếu muốn căn đáy đều, không ảnh hưởng chức năng).
