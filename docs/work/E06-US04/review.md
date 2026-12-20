---
id: E06-US04
verdict: approved
round: 2
reviewer: antigravity-reviewer
updated: 2026-12-20
---

# Review · E06-US04 · vòng 2

## Tóm tắt

Vòng 2 xác nhận cả **2 phát hiện `major`** ở vòng 1 đã được xử lý triệt để (`ScoreReportsClient` chống race condition bằng `detailRequestIdRef` + `selectedIdRef`, và luồng người học `ScoreReportPanel` đã được kiểm chứng Playwright đầy đủ ở 375/768/1280 px cùng ảnh chụp xác nhận), đồng thời 5/6 `minor` và 3/4 `nit` đã sửa gọn, không phát sinh lỗi mới. Hai mục nhỏ không chặn phát hành (`#6` giới hạn 200 dòng và `#11` roving `tabIndex`) được hoãn theo YAGNI cho giai đoạn beta. Toàn bộ AC và Trọng tâm review đều **đạt** — đủ điều kiện `approved`.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Lưu `score_report` liên kết với lần chấm và bản ghi (nếu người học cho phép lưu) | đạt | `db/migrations/20261220090000_score_reports.sql:3-41`, `src/app/api/score-reports/route.ts:54-95`, `src/app/api/score-reports/route.test.ts:76-152`, `db/tests/19_score_reports.test.sql:58-92` |
| Trang quản trị liệt kê báo cáo, nghe được bản ghi qua URL ký ngắn hạn tạo ở server (`createRecordingSignedUrl`, ≤ 1 giờ), lọc theo âm vị | đạt | `src/features/admin/score-reports.ts:170-232` (TTL `SCORE_REPORT_SIGNED_URL_SECONDS = 900`, kẹp thêm theo `audio_expires_at`), `src/features/admin/score-reports.test.ts:107-191`, `src/features/admin/components/score-reports-client.tsx:205-292,501-530`, `src/features/admin/components/score-reports-client.test.tsx:101-147`, ảnh `admin-score-reports-{375,768,1280}.png` |
| Admin chỉ thấy bản ghi gắn với báo cáo, không duyệt được kho bản ghi của người học | đạt | `db/migrations/20261220090000_score_reports.sql:54-78`, `db/tests/19_score_reports.test.sql:163-199` (23/23 pgTAP), `src/features/admin/score-reports.test.ts:132-136,155` (không lộ `audio_path`, `user_id` dạng field) |
| Mỗi báo cáo mất dưới 10 giây để gửi | đạt | `src/features/scoring/components/score-report-panel.tsx:122-264`, kiểm tra Playwright thực tế ở 375/768/1280 px trên `/lesson/standup-delay-b1/learn` (`implement-report.md` mục `Kiểm tra UI`, ảnh `learner-score-report-{375,768,1280}.png` và báo cáo xuất hiện trên `admin-score-reports-1280.png`) |

### Đối chiếu Trọng tâm review (`plan.md` mục 8)

| # | Tình huống | Kết quả | Bằng chứng |
| --- | --- | --- | --- |
| 1 | Client giả mạo `attemptId` người khác hoặc `status`, `adminNote`, `userId` | đạt | `src/app/api/score-reports/route.ts:54-79`, `src/app/api/score-reports/route.test.ts:76-152`, `db/migrations/20261220090000_score_reports.sql:29-41`, `db/tests/19_score_reports.test.sql:79-121,186-189` |
| 2 | Admin truy vấn `speech_attempt` khi có lượt chấm chưa bị báo cáo | đạt | `db/migrations/20261220090000_score_reports.sql:54-78`, `db/tests/19_score_reports.test.sql:163-199` (lượt có báo cáo trả `1`, lượt riêng trả `0`, không UPDATE được `speech_attempt`, non-admin gọi helper trả `false`) |
| 3 | Non-admin gọi `getScoreReportDetailAction` / `updateScoreReportAction` | đạt | `src/app/admin/score-reports/actions.ts:27,46`, `src/app/admin/score-reports/actions.test.ts:77-88` |
| 4 | Bản ghi hết hạn (`audio_expires_at <= now()`) hoặc `audio_path is null` | đạt | `src/lib/scoring/score-reports.ts:271-287`, `src/features/admin/score-reports.ts:203-228`, `src/features/admin/score-reports.test.ts:158-191`, `src/features/admin/components/score-reports-client.test.tsx:121-135` |
| 5 | Bấm **Chấm sai?** khi `autoCountdownSec` đang đếm ngược | đạt | `src/features/shadowing/components/repeat-session.tsx:1029-1035` (`onOpen={controller.clearCountdown}`), xác minh trực tiếp bằng Playwright trên `/lesson/standup-delay-b1/learn` (dừng đếm ngược và giữ nguyên câu sau 2.5 s) trong `implement-report.md` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| `node scripts/agents/verify.mjs lint types test` (chạy trực tiếp trong phiên review vòng 2) | ĐẠT (`lint`, `types`, `test` đều 0 lỗi) |
| `build` | đã ghi ĐẠT trong `implement-report.md` |
| `db` (`npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db`) | đã ghi ĐẠT trong `implement-report.md` (`19_score_reports.test.sql` 23/23 pgTAP) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/admin/components/score-reports-client.tsx:113-204` | Race condition khi đổi mục nhanh hoặc khi vừa lưu vừa đổi mục ở `handleSelectReport` / `handleSave`. | Thêm `detailRequestIdRef` cho `handleSelectReport` và `selectedIdRef` + `savedId` cho `handleSave`. | implementer | đã sửa (`2fd73f8`) |
| 2 | major | `src/features/shadowing/components/repeat-session.test.tsx`, `src/features/scoring/components/score-report-panel.test.tsx`, `docs/work/E06-US04/implement-report.md` | Thiếu kiểm chứng UI và luồng tương tác của người học (**Chấm sai?**) ở 375/768/1280 px cho AC #4 và Trọng tâm review #5. | Chạy kiểm tra Playwright ở 375/768/1280 px trên `/lesson/standup-delay-b1/learn` (kể cả dừng đếm ngược, gửi `< 10 s`, ẩn ở preview), chụp ảnh và cập nhật `implement-report.md`. | implementer | đã sửa (`2fd73f8`, đã xem ảnh `learner-score-report-{375,768,1280}.png`) |
| 3 | minor | `src/features/scoring/components/score-report-panel.tsx:232`, `src/features/admin/components/score-reports-client.tsx:266,288,554` | 4 control `<select>` / `<textarea>` dùng `focus:outline-none`, ghi đè viền focus toàn cục màu `tangerine`. | Bỏ `focus:outline-none` trên 4 element này. | implementer | đã sửa (`2fd73f8`, vòng focus `tangerine` hiển thị rõ trên ảnh) |
| 4 | minor | `src/features/admin/score-reports.ts:206-225` | `getAdminScoreReportDetail` luôn ký 900 s kể cả khi `audio_expires_at` sắp hết hạn. | Giới hạn TTL theo thời gian lưu trữ còn lại của `audio_expires_at` + bổ sung unit test. | implementer | đã sửa (`2fd73f8`, thêm test `score-reports.test.ts:177-191`) |
| 5 | minor | `src/features/admin/components/score-reports-client.tsx:501-530` | `<audio controls>` và `<PronunciationFeedback>` cùng tải metadata cho URL `no-store`; thiếu `key={detail.id}` trên `PronunciationFeedback`. | Đặt `preload="none"` ở `<audio controls>` và `key={detail.id}` trên `PronunciationFeedback`. | implementer | đã sửa (`2fd73f8`) |
| 6 | minor | `src/features/admin/score-reports.ts:178-179` | `listAdminScoreReports()` hard-code `limit 200` không có phân trang hay cờ báo cắt bớt. | Thêm phân trang hoặc trả cờ `truncated` để UI cảnh báo khi vượt 200 báo cáo. | implementer | hoãn (YAGNI cho giai đoạn beta) |
| 7 | minor | `src/app/api/score-reports/route.ts:59-74` | Trích `phonemes` luôn dùng `thresholds.default.good` thay vì ngưỡng CEFR của bài học. | `left join public.lesson` lấy `cefr` và dùng `resolveThresholdsForLevel`. | implementer | đã sửa (`2fd73f8`) |
| 8 | minor | `docs/work/E06-US04/cooking.md`, `docs/work/E06-US04/implement-report.md`, `docs/work/E06-US04/screens/admin-score-reports-1280.png` | Hồ sơ chưa đồng bộ tên `19_score_reports.test.sql`, trạng thái DB, và ảnh 1280 px cũ còn lệch đáy 5 ô điểm. | Đồng bộ tên file, trạng thái xác minh DB và chụp lại ảnh 1280 px. | điều phối viên | đã sửa (`2fd73f8`, ảnh 1280 px mới xác nhận 5 ô điểm thẳng đáy `0 px`) |
| 9 | nit | `src/features/admin/components/score-reports-client.tsx:406-415` | Dấu `·` nằm lẻ cuối dòng metadata khi tên bài học dài xuống dòng. | Bỏ `·`, tách bằng `gap-x-3 gap-y-1` và `whitespace-nowrap` cho ngày giờ. | implementer | đã sửa (`2fd73f8`, đã xác nhận trên ảnh `admin-score-reports-1280.png`) |
| 10 | nit | `src/features/admin/score-reports.ts:263-264` | Sửa `admin_note` trên báo cáo đã `reviewed` ghi đè `reviewed_by` / `reviewed_at`. | Dùng `coalesce(reviewed_by, $4)` / `coalesce(reviewed_at, $5)` khi giữ trạng thái `reviewed`. | implementer | đã sửa (`2fd73f8`) |
| 11 | nit | `src/features/scoring/components/score-report-panel.tsx:124-151,184-221` | `role="radiogroup"` chưa hỗ trợ phím mũi tên/roving `tabIndex` và chuyển focus sang `role="status"` khi gửi xong. | Cân nhắc bổ sung điều hướng bàn phím nâng cao cho nhóm radio. | implementer | hoãn (YAGNI cho giai đoạn beta) |
| 12 | nit | `db/tests/19_score_reports.test.sql:2,175-199` | Bổ sung 3 assertion biên bảo mật (non-admin gọi helper, admin không UPDATE `speech_attempt`, admin không UPDATE `score_report.reason`). | Thêm 3 test pgTAP (`plan(23)`). | implementer | đã sửa (`2fd73f8`) |

Mốc diff của vòng này: `0858643..2fd73f8`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/score-reports` | Đạt (0 tràn ngang) | Đạt (0 tràn ngang) | Đạt (0 tràn ngang, 5 ô điểm thẳng đáy `0 px`) | Đã xem lại `admin-score-reports-1280.png`: 5 ô điểm chi tiết căn đáy đều, không còn dấu `·` lẻ cuối dòng metadata, báo cáo mới gửi từ người học hiển thị đầy đủ lý do + ghi chú + player `<audio>`. |
| `/lesson/[slug]/learn` · `ScoreReportPanel` | Đạt (0 tràn ngang) | Đạt (0 tràn ngang) | Đạt (0 tràn ngang) | Đã xem `learner-score-report-{375,768,1280}.png`: nút **Chấm sai?** đặt cạnh **So sánh**, form inline gọn, viền focus `tangerine` rõ trên ô ghi chú, đủ 3 lựa chọn lý do và đếm ký tự `37/500`. |
