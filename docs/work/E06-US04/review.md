---
id: E06-US04
verdict: changes-requested
round: 1
reviewer: antigravity-reviewer
updated: 2026-12-20
---

# Review · E06-US04 · vòng 1

## Tóm tắt

Phần nền tảng bảo mật và dữ liệu được thiết kế rất chắc: migration SQL thêm `grant update` theo cột, siết policy INSERT của người học, dùng helper `SECURITY DEFINER` `public.speech_attempt_has_score_report` (có kiểm `is_admin()` bên trong để tránh oracle và đệ quy RLS), mọi truy vấn admin đều đi qua `withUser(admin, ...)`, signed URL tạo qua `createRecordingSignedUrl` với TTL 900 s (≤ 1 giờ) và không trả `audio_path`/`user_id` thành field JSON. Tuy nhiên vẫn còn **2 phát hiện mức `major`** cần sửa trước khi duyệt: race condition khi chuyển báo cáo nhanh/đang lưu ở `ScoreReportsClient`, và thiếu kiểm chứng Playwright + test wiring thực tế cho luồng người học `ScoreReportPanel` trong `RepeatSession` (AC #4, Trọng tâm review #5). Kèm theo 6 `minor` và 4 `nit`.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Lưu `score_report` liên kết với lần chấm và bản ghi (nếu người học cho phép lưu) | đạt | `db/migrations/20261220090000_score_reports.sql:3-41`, `src/app/api/score-reports/route.ts:54-95`, `src/app/api/score-reports/route.test.ts:76-152`, `db/tests/19_score_reports.test.sql:58-92` |
| Trang quản trị liệt kê báo cáo, nghe được bản ghi qua URL ký ngắn hạn tạo ở server (`createRecordingSignedUrl`, ≤ 1 giờ), lọc theo âm vị | đạt | `src/features/admin/score-reports.ts:170-228` (TTL `SCORE_REPORT_SIGNED_URL_SECONDS = 900`), `src/features/admin/score-reports.test.ts:107-172`, `src/features/admin/components/score-reports-client.tsx:205-292,493-524`, `src/features/admin/components/score-reports-client.test.tsx:101-147`, ảnh `admin-score-reports-{375,768,1280}.png` |
| Admin chỉ thấy bản ghi gắn với báo cáo, không duyệt được kho bản ghi của người học | đạt | `db/migrations/20261220090000_score_reports.sql:54-78`, `db/tests/19_score_reports.test.sql:163-173`, `src/features/admin/score-reports.test.ts:132-136,155` (không lộ `audio_path`, `user_id` dạng field; lưu ý path URL ký của repo vốn chứa `<userId>/<file>.wav` theo `isOwnRecordingPath`) |
| Mỗi báo cáo mất dưới 10 giây để gửi | chưa đạt (thiếu kiểm chứng UI người học) | `src/features/scoring/components/score-report-panel.tsx:122-264` có thiết kế 3 thao tác (mở → chọn lý do → gửi), nhưng `score-report-panel.test.tsx:11-20` chỉ render trạng thái đóng bằng `renderToStaticMarkup` và `implement-report.md` chưa chạy Playwright cho `/lesson/[slug]/learn` ở 375/768/1280 px |

### Đối chiếu Trọng tâm review (`plan.md` mục 8)

| # | Tình huống | Kết quả | Bằng chứng |
| --- | --- | --- | --- |
| 1 | Client giả mạo `attemptId` người khác hoặc `status`, `adminNote`, `userId` | đạt | `src/app/api/score-reports/route.ts:54-79`, `src/app/api/score-reports/route.test.ts:76-152`, `db/migrations/20261220090000_score_reports.sql:29-41`, `db/tests/19_score_reports.test.sql:79-121` |
| 2 | Admin truy vấn `speech_attempt` khi có lượt chấm chưa bị báo cáo | đạt | `db/migrations/20261220090000_score_reports.sql:54-78`, `db/tests/19_score_reports.test.sql:163-173` (một lượt trả `1`, lượt riêng trả `0`) |
| 3 | Non-admin gọi `getScoreReportDetailAction` / `updateScoreReportAction` | đạt | `src/app/admin/score-reports/actions.ts:27,46`, `src/app/admin/score-reports/actions.test.ts:77-88` |
| 4 | Bản ghi hết hạn (`audio_expires_at <= now()`) hoặc `audio_path is null` | đạt | `src/lib/scoring/score-reports.ts:271-287`, `src/features/admin/score-reports.ts:203-215`, `src/features/admin/score-reports.test.ts:158-174`, `src/features/admin/components/score-reports-client.test.tsx:121-135` |
| 5 | Bấm **Chấm sai?** khi `autoCountdownSec` đang đếm ngược | chưa kiểm chứng wiring thật | `src/features/shadowing/components/repeat-session.tsx:1029-1035` có truyền `onOpen={controller.clearCountdown}`, nhưng `repeat-session.test.tsx:587-588` chỉ gọi thẳng `controller.clearCountdown()` chứ chưa kiểm qua component/Playwright |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| `node scripts/agents/verify.mjs lint types test` (chạy trực tiếp trong phiên review) | ĐẠT (`lint`, `types`, `test` đều 0 lỗi) |
| `build` | không chạy lại (đã ghi ĐẠT trong `implement-report.md`) |
| `db` (`19_score_reports.test.sql`) | không kiểm được (`pg:down` trong môi trường review; lưu ý `implement-report.md:44` ghi cần điều phối viên chạy ngoài sandbox trong khi `pr-body.md:11` ghi 20/20) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/admin/components/score-reports-client.tsx:159-198` | Race condition khi đổi mục nhanh hoặc khi vừa lưu vừa đổi mục: `handleSelectReport` không có token/guard bỏ response cũ nên response chậm của báo cáo A có thể ghi đè `detail`, `adminNote`, `loadingDetail` trong khi `selectedId` đã là B (admin có thể đọc A và bấm **Đánh dấu Đã xem** cập nhật nhầm A vì `handleSave` lấy `detail.id`). Tương tự, `handleSave` không khóa đổi mục khi `saving` và không kiểm `selectedId === savedId` trước khi ghi đè panel chi tiết. | Thêm `detailRequestIdRef` (`useRef(0)`) cho `handleSelectReport`, chỉ cập nhật `detail`/`adminNote`/`loadError`/`loadingDetail` khi request vẫn mới nhất. Với `handleSave`, chụp `savedId = detail.id` và `selectedIdRef`: luôn đồng bộ `setReports` theo `res.report`, nhưng chỉ cập nhật `detail`/`adminNote`/`saveMessage`/`saveError` khi `selectedIdRef.current === savedId` (hoặc khóa chọn mục khác trong lúc `saving`). | implementer | |
| 2 | major | `src/features/shadowing/components/repeat-session.test.tsx:558-609`, `src/features/scoring/components/score-report-panel.test.tsx:11-20`, `docs/work/E06-US04/implement-report.md` | Thiếu kiểm chứng UI và luồng tương tác của người học (**Chấm sai?**): `implement-report.md` mục **Kiểm tra UI** chỉ kiểm `/admin/score-reports`, chưa kiểm `/lesson/[slug]/learn` ở 375/768/1280 px (và `docs/work/E06-US04/screens/` không có ảnh người học). Do repo không dùng jsdom/RTL (`renderToStaticMarkup` chỉ kiểm được trạng thái đóng) và `repeat-session.test.tsx:587-588` chỉ gọi thẳng `controller.clearCountdown()`, chưa có kiểm chứng thực tế cho AC #4 (`< 10 s`, gửi thành công, hiện lời cảm ơn, ẩn khi preview) và Trọng tâm review #5 (dừng `autoCountdownSec` khi bấm **Chấm sai?**). | Chạy kiểm tra Playwright ở 375 / 768 / 1280 px cho luồng người học trên `/lesson/standup-delay-b1/learn`: xác nhận nút hiện khi có `attemptId` (kể cả khi thiếu audio), ẩn khi preview, bấm mở dừng đếm ngược tự chuyển câu, chọn 1 lý do + gửi < 10 s + hiện `role="status"` và khóa nút thành `Đã báo cáo`; ghi kết quả vào `implement-report.md`. Nếu tiện, bổ sung test E2E Playwright (`tests/e2e/e06-us04-score-reports.spec.ts`) hoặc test render cho nhánh có/không có `attemptId`. | implementer | |
| 3 | minor | `src/features/scoring/components/score-report-panel.tsx:232`, `src/features/admin/components/score-reports-client.tsx:259,281,546` | 4 control `<select>` / `<textarea>` mới dùng `focus:outline-none`, ghi đè viền focus toàn cục `3px solid var(--color-tangerine)` trong `src/app/globals.css:68-71` và `docs/context/design-system.md:74`. Kiểm toàn repo thấy không có input/select/textarea nào khác tắt outline toàn cục (chỉ có heading/label `tabIndex={-1}`). | Bỏ `focus:outline-none` trên 4 element này để giữ nguyên vòng `:focus-visible` màu `tangerine` nhất quán design system và dễ thấy khi dùng bàn phím. | implementer | |
| 4 | minor | `src/features/admin/score-reports.ts:207-212` | `getAdminScoreReportDetail` kiểm `audio_expires_at > now`, nhưng luôn ký `SCORE_REPORT_SIGNED_URL_SECONDS = 900` (15 phút). Nếu bản ghi sắp hết hạn (vd còn 2 phút), URL ký vẫn sống quá mốc `audio_expires_at` tới ~13 phút nếu job dọn file chưa chạy. | Giới hạn TTL theo thời gian lưu trữ còn lại: `min(900, max(1, floor((expiresMs - effectiveNow) / 1000)))` khi `audio_expires_at !== null`. | implementer | |
| 5 | minor | `src/features/admin/components/score-reports-client.tsx:495-523` | Cả `<audio controls src={detail.recordingUrl}>` và `<PronunciationFeedback userAudioUrl={detail.recordingUrl} />` (chứa `<audio preload="metadata">` ẩn) đều nạp cùng URL `/media/recordings/...` có header `Cache-Control: private, no-store` (`src/app/media/recordings/[...path]/route.ts:15`), khiến trình duyệt phát sinh 2 request tải metadata cho mỗi báo cáo mở ra. | Đặt `preload="metadata"` hoặc `preload="none"` ở thẻ `<audio controls>` (hoặc chia sẻ cùng một ref/element audio), và cân nhắc thêm `key={detail.id}` trên `PronunciationFeedback`. | implementer | |
| 6 | minor | `src/features/admin/score-reports.ts:178-179` | `listAdminScoreReports()` hard-code `limit 200` không có phân trang hay cờ báo cắt bớt, nên khi > 200 báo cáo, các báo cáo cũ biến mất âm thầm và số đếm `Tất cả (N)` / `Mới (N)` / dropdown âm vị chỉ tính 200 dòng mới nhất. | Thêm phân trang hoặc trả thêm cờ `truncated` / tổng số báo cáo để UI hiển thị cảnh báo *"Đang hiển thị 200 báo cáo mới nhất."* | implementer | |
| 7 | minor | `src/app/api/score-reports/route.ts:50-67` | Khi trích `phonemes`, API luôn dùng `thresholds.default.good` (80) thay vì ngưỡng CEFR của bài học (vd A2 là 70), nên âm vị 70–79 hiển thị xanh với người học A2 vẫn bị xếp vào nhóm dưới ngưỡng. | `left join public.lesson l on l.id = a.lesson_id` khi đọc `speech_attempt` trong `POST /api/score-reports`, rồi dùng `resolveThresholdsForLevel(thresholds, isCefrLevel(row.cefr) ? row.cefr : null).threshold.good`. | implementer | |
| 8 | minor | `docs/work/E06-US04/cooking.md:17,45,238,242,338,340,342,343`, `docs/work/E06-US04/implement-report.md:8,44,72`, `docs/work/E06-US04/screens/admin-score-reports-1280.png` | Hồ sơ chưa đồng bộ với code cuối: `cooking.md` và `implement-report.md` vẫn ghi `db/tests/18_score_reports.test.sql` (thực tế là `db/tests/19_score_reports.test.sql` do `18_vn_error_rule.test.sql` đã có sẵn); `implement-report.md:44` ghi DB chưa xác minh còn `pr-body.md:11` ghi 20/20; ảnh `admin-score-reports-1280.png` và `implement-report.md:72` còn phản ánh trạng thái trước khi thêm `justify-between` (số `68` vẫn nằm thấp hơn 4 ô còn lại). | Đồng bộ tên file `19_score_reports.test.sql` và trạng thái xác minh DB trong `implement-report.md` (và `cooking.md`), đồng thời chụp lại ảnh 1280 px (không commit `screens/`) để xác nhận 5 ô điểm đã căn đáy đều. | điều phối viên | |
| 9 | nit | `src/features/admin/components/score-reports-client.tsx:399-412` | Trong ảnh `admin-score-reports-1280.png`, khi tên bài học dài xuống dòng, dấu chấm giữa (`·`) nằm lẻ ở cuối dòng `20/12/2026 08:57 ·`, và `StatusBadge` bị rớt xuống dòng thứ 3. | Gắn dấu `·` chung cụm `whitespace-nowrap` hoặc tách metadata bằng `gap-x-3` thay cho `·`, giữ `StatusBadge` `shrink-0` gọn trên dòng tiêu đề. | implementer | |
| 10 | nit | `src/features/admin/score-reports.ts:238-255` | Sửa `admin_note` trên báo cáo đã ở trạng thái `reviewed` sẽ ghi đè `reviewed_by` và `reviewed_at` thành admin/thời điểm hiện tại dù không đổi trạng thái. | Cân nhắc chỉ cập nhật `reviewed_by`/`reviewed_at` khi chuyển `new → reviewed` (hoặc giữ tách biệt `updated_at` nếu cần lịch sử). | implementer | |
| 11 | nit | `src/features/scoring/components/score-report-panel.tsx:124-151,184-221` | Nhóm `role="radiogroup"` chưa hỗ trợ phím mũi tên/roving `tabIndex`; sau khi gửi thành công (`isSubmitted = true`), nút gửi unmount và nút mở thành `disabled` nên focus rơi về `body`. | Cân nhắc thêm hỗ trợ `ArrowUp`/`ArrowDown` và chuyển focus sang khối `role="status"` khi gửi xong. | implementer | |
| 12 | nit | `db/tests/19_score_reports.test.sql` | Có thể bổ sung 3 assertion biên bảo mật: (1) non-admin gọi trực tiếp `public.speech_attempt_has_score_report(reported_id)` trả `false`; (2) admin không UPDATE/DELETE được `speech_attempt` của người học A; (3) admin không UPDATE được các cột `reason`/`note`/`user_id` của `score_report`. | Thêm 3 test pgTAP tương ứng (tăng `plan(20)` → `plan(23)`). | implementer | |

Mốc diff của vòng này: `1ba02ce..0858643`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/score-reports` (đã xem ảnh có sẵn trong `screens/`) | Đạt (0 tràn ngang, layout xếp 1 cột rõ ràng) | Đạt (0 tràn ngang, bố cục 1 cột thoáng) | Cần chụp lại xác nhận `justify-between` | Menu trái có **Báo chấm sai**, player `<audio>` rõ ràng, chip từ màu đúng token, chữ tiếng Việt khớp spec. Ảnh 1280 px còn là bản trước `justify-between` (`68` lệch đáy) và dấu `·` dư cuối dòng metadata. (Ghi chú: ở `admin-score-reports-reviewed-1280.png`, nút **Chuyển về Mới** màu vàng do `buttonTones.mist` có `hover:bg-sun` khi con trỏ ở trên nút.) |
| `/lesson/[slug]/learn` · `ScoreReportPanel` | chưa kiểm tra | chưa kiểm tra | chưa kiểm tra | Không có kết quả hoặc ảnh Playwright trong `implement-report.md` và `screens/` (xem phát hiện #2). |
