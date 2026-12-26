---
id: E07-US01
status: approved
updated: 2026-12-26
---

# Plan · E07-US01 · Trang tiến độ

## 1. Hiểu story

Người học mở tab **Tiến độ** (`/progress`) để thấy bức tranh tiến bộ nghe và phát âm của bản thân theo tuần: tổng quan tuần hiện tại (phút học, số bài xong, số câu đã shadow, streak), các biểu đồ theo tuần (phút học, điểm nghe trung bình, điểm phát âm trung bình, tỷ lệ đúng theo nhóm lỗi nghe), **3 âm yếu nhất** kèm xu hướng 4 tuần và **3 nhóm lỗi nghe hay gặp nhất**. Bấm vào một âm yếu sẽ mở ngay bài luyện của luật lỗi phát âm tiếng Việt tương ứng (tái sử dụng thẻ luyện E06-US03) kèm các câu chứa âm đó trong bài đã học; bấm vào nhóm lỗi nghe mở bài gợi ý để luyện lại. Số liệu cập nhật ngay sau mỗi bài và phần tính số liệu được tách thành hàm thuần + DAL dùng lại trực tiếp cho trang Admin của E07-US05.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | Đã có bảng `phoneme_stat`, `daily_activity`, `lesson_progress`, `test_attempt`, `speech_attempt`, `vn_error_rule` kèm RLS cho `noidi_app` | Không cần thêm migration mới (chỉ cần đọc/ghi đúng các bảng hiện có) |
| `src/app/api/speech-assess/route.ts` | Lưu `speech_attempt` khi `persist=1`, chưa cập nhật `phoneme_stat` và `daily_activity` | Cần cập nhật `phoneme_stat` (cộng dồn `attempts`, tính lại `avg_score`) và `daily_activity` (`sentences_shadowed`, `minutes`) ngay trong cùng transaction khi lưu `speech_attempt` |
| `src/app/api/listening-result/route.ts` | Chèn `listening_test_result` với `overall_score` và `error_stats`, chưa đánh dấu `lesson_progress.completed_at` hay `daily_activity.lessons_done` | Cần đặt `lesson_progress.completed_at = coalesce(completed_at, now())` và tăng `daily_activity.lessons_done` (1 lần duy nhất cho mỗi bài hoàn thành lần đầu) + `minutes` |
| `src/app/api/listen-pass/route.ts` | Lưu `listen_pass`, chưa cộng phút học vào `daily_activity` | Khi hoàn thành 1 lượt nghe (`action = 'complete'`), cộng phút nghe ước tính của bài vào `daily_activity.minutes` theo timezone người học |
| `src/features/tests/results.ts` | Định nghĩa 5 `LISTENING_ERROR_GROUPS` (`final-sound`, `weak-form`, `linking`, `number-name`, `word-miss`) và `normalizeErrorStats` | Dùng chung danh sách nhóm lỗi và nhãn để tính tỷ lệ đúng theo tuần và top 3 nhóm lỗi nghe |
| `src/lib/scoring/error-rules-server.ts` & `src/features/scoring/components/error-rule-tips.tsx` | Tải luật `vn_error_rule` đã duyệt (`approved`) và render thẻ mẹo sửa lỗi + cặp từ tối thiểu + 3 câu luyện có chấm điểm (E06-US03) | Tái sử dụng trực tiếp `ErrorRuleTips` khi người học bấm vào một âm yếu trên `/progress` |
| `src/app/(app)/layout.tsx` & `src/components/app/account-menu.tsx` | Header `(app)` hiện chỉ có `Logo` và `AccountMenu`, chưa có thanh điều hướng tab | Thêm thanh điều hướng nhẹ (`Thư viện`, `Tiến độ`, `Nghe di chuyển`) trong `AppLayout` và mục `Tiến độ` trong `AccountMenu` |
| `src/proxy.ts` | Danh sách `matcher` bảo vệ route phiên | Thêm `"/progress/:path*"` để chặn lạc quan khi chưa đăng nhập |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Có cần cài thư viện biểu đồ (Recharts/Chart.js) không? | **Không.** Dùng biểu đồ SVG + Tailwind thuần, có `role="img"` / `aria-label` và bảng/chú thích số liệu rõ ràng. Giữ bundle gọn, đúng token `globals.css`, không thêm dependency mới. | Tự quyết theo phương án khuyến nghị & quy tắc repo |
| 2 | Số tuần hiển thị trên biểu đồ theo tuần là bao nhiêu? | **8 tuần gần nhất** (tính theo tuần ISO thứ Hai–Chủ Nhật theo timezone `profile.timezone`, mặc định `Asia/Ho_Chi_Minh`). Đủ dài để thấy rõ xu hướng sau 4 tuần và gọn trên màn 375 px. | Tự quyết theo kỳ vọng "sau 4 tuần thấy chỉ số đi lên rõ ràng" |
| 3 | Khi bấm một âm yếu, hiển thị bài luyện luật tương ứng + các câu đã học theo cách nào? | **Trang chi tiết hoặc ngăn mở trực tiếp trên `/progress` đồng bộ qua query `?phoneme=...`** (dùng Panel/Sheet trực tiếp trên `/progress` có URL chia sẻ được `?phoneme=s` hoặc chọn từ danh sách). Chọn **ngăn chi tiết có trạng thái URL `?phoneme=<ipa>`** tải dữ liệu qua `GET /api/progress/phoneme?phoneme=...` (hoặc preload từ server cho 3 âm yếu nhất): mở tức thì không nhảy trang, bấm đóng quay lại ngay trang tiến độ, và tái sử dụng trực tiếp `ErrorRuleTips` của E06-US03. | Tự quyết để UX mượt, mở tức thì, không mất vị trí cuộn |
| 4 | Tỷ lệ đúng theo nhóm lỗi nghe tính từ nguồn nào? | Kết hợp `test_attempt` (`type in ('gap', 'dictation')`) theo tuần để tính tỷ lệ đúng chính xác `correct / total * 100` cho từng nhóm lỗi trong `LISTENING_ERROR_GROUPS`; nếu tuần nào chỉ có `listening_test_result` mà không có chi tiết `test_attempt` thì fallback ước lượng từ `error_stats` (`max(0, 100 - avgErrorsPerTest * 20)`). | Tự quyết từ cấu trúc bảng hiện có |
| 5 | Làm thế nào để phần tính số liệu dùng lại được cho Admin E07-US05 mà không mở RLS? | Tách hàm thuần `computeProgressSummary()` trong `src/features/progress/metrics.ts` và hàm đọc DB `fetchProgressSummaryWithDb(db, userId)` nhận `Db` client bất kỳ trong `src/features/progress/data.ts`. Trang `/progress` gọi qua `withUser(user, ...)`; trang `/admin/learners` (E07-US05) sẽ gọi cùng hàm qua `system(...)` sau `requireAdmin()`. | Suy ra trực tiếp từ AC của E07-US01 & E07-US05 |

## 4. Phạm vi

**Trong phạm vi:**

- Trang `/progress` (Server Component + Client interactive charts & weak-phoneme drill panel), bảo vệ bởi `src/proxy.ts` và `requireUser("/progress")`.
- Điều hướng tab **Tiến độ** trên thanh header `(app)` (`AppLayout`) và `AccountMenu`.
- Hàm tính số liệu thuần `src/features/progress/metrics.ts` + DAL dùng chung `src/features/progress/data.ts` (`fetchProgressSummaryWithDb`, `getLearnerProgress`, `getPhonemePracticeDetail`).
- Cập nhật ngay `phoneme_stat` và `daily_activity` trong `POST /api/speech-assess` (khi `persist=1`), `POST /api/listening-result` (cập nhật `completed_at`, `lessons_done`, `minutes`), và `POST /api/listen-pass` (cộng `minutes` khi hoàn thành lượt nghe).
- Hiển thị tổng quan tuần (phút học, số bài xong, số câu đã shadow, streak), 4 biểu đồ theo tuần (phút học, điểm nghe TB, điểm phát âm TB, tỷ lệ đúng theo nhóm lỗi nghe), top 3 âm yếu nhất (`attempts >= 10`, xu hướng 4 tuần), top 3 nhóm lỗi nghe hay gặp nhất (kèm link luyện bài gợi ý).
- Khi bấm một âm yếu: mở bảng luyện tập gồm thẻ luật lỗi tiếng Việt đã duyệt tương ứng (`ErrorRuleTips`, có nghe cặp từ tối thiểu & luyện 3 câu có chấm điểm) + danh sách tối đa 5 câu có âm đó từ các bài đã học (kèm link quay lại bài học).
- Trạng thái rỗng rõ ràng cho người mới học chưa có dữ liệu hoặc chưa đủ 10 lần xuất hiện âm vị.

**Ngoài phạm vi:**

- Trang Admin `/admin/learners` và chỉ số giữ chân ngày 7 (thuộc E07-US05).
- Chỉnh mục tiêu phút/ngày, nhắc học email/push, đông băng streak (thuộc E07-US03).
- Sổ từ vựng và ôn tập ngắt quãng (thuộc E07-US02).
- Thuật toán gợi ý bài học hôm nay ở `/today` (thuộc E02-US03).

**Anti-goal:** Trang tiến độ có đủ biểu đồ nhưng số liệu bị "đóng băng" (học xong bài quay lại không đổi do chưa ghi `phoneme_stat`/`daily_activity`), hoặc biểu đồ chật chội, khó đọc trên điện thoại 375 px, không giúp người học biết bước luyện tiếp theo là gì.

## 5. Giải pháp

Xây dựng module `src/features/progress/` gồm ba phần tách bạch:

1. **Lớp tính toán thuần (`metrics.ts`):** Nhận dữ liệu thô từ DB (`daily_activity`, `listening_test_result`, `test_attempt`, `speech_attempt`, `phoneme_stat`, `profile.timezone`, `profile.daily_minutes`, `now`) và trả về `ProgressSummary` chuẩn hóa (tổng quan tuần, chuỗi 8 tuần cho 4 biểu đồ, top 3 âm yếu với `attempts >= 10` và chuỗi xu hướng 4 tuần, top 3 nhóm lỗi nghe kèm xu hướng). Không phụ thuộc Next.js hay `pg`, dùng lại trực tiếp cho cả E07-US01 lẫn E07-US05.
2. **Lớp đồng bộ dữ liệu tức thì (`record.ts`):** Các hàm helper nhỏ chạy ngay trong transaction hiện có của `POST /api/speech-assess`, `POST /api/listening-result`, và `POST /api/listen-pass` để cập nhật `phoneme_stat` (trung bình cộng dồn không cần quét lại toàn bộ lịch sử) và `daily_activity` (theo ngày địa phương từ `profile.timezone`).
3. **Lớp truy vấn và giao diện (`data.ts` + `components/` + `/progress`):** `fetchProgressSummaryWithDb(db, userId)` tải song song các bảng cần thiết (chỉ 8 tuần gần nhất cho `daily_activity`, `listening_test_result`, `test_attempt`, `speech_attempt` để truy vấn nhẹ; đọc đủ `phoneme_stat` để lọc `attempts >= 10`), kèm pre-compute chi tiết luyện âm cho top 3 âm yếu (luật `vn_error_rule` đã duyệt khớp âm vị + tối đa 5 câu từ bài đã học có âm đó). Giao diện `/progress` dùng thiết kế NóiĐi (`mist`, `azure`, `tangerine`, `good`/`warn`/`bad`), biểu đồ SVG phản hồi tốt ở 375 / 768 / 1280 px, tôn trọng `useReducedMotion`, không dùng màu đơn thuần để truyền đạt trạng thái.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Cài `recharts` hoặc `chart.js` để vẽ biểu đồ | Tăng bundle client đáng kể, vi phạm nguyên tắc giữ gọn thư viện khi 4 biểu đồ cột/đường đơn giản có thể vẽ sạch, truy cập được (a11y) bằng SVG + Tailwind thuần. |
| Tạo DB trigger tự động cập nhật `phoneme_stat` từ `speech_attempt` | Logic chuẩn hóa âm vị IPA (`normalizePhonemeToIpa`) đang nằm ở TypeScript; viết lại bằng PL/pgSQL sẽ tạo hai nguồn sự thật dễ lệch nhau. Cập nhật ngay trong transaction của `speech-assess` giữ một nguồn chuẩn duy nhất. |
| Dùng materialized view hoặc cron tổng hợp hàng ngày | Vi phạm AC "Dữ liệu cập nhật ngay sau mỗi bài". |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** Không cần migration mới. Dùng các bảng sẵn có: `profile`, `daily_activity`, `lesson_progress`, `listening_test_result`, `test_attempt`, `speech_attempt`, `phoneme_stat`, `vn_error_rule`, `lesson`, `lesson_content`.
- **API / server:**
  - `src/app/(app)/progress/page.tsx`: Server Component đọc trực tiếp qua `getLearnerProgress(user)` (không cache dữ liệu riêng tư; luôn tươi ngay sau mỗi bài).
  - Cập nhật `POST /api/speech-assess` (`persist=1`): upsert `phoneme_stat` + `daily_activity` (`sentences_shadowed`, `minutes`) trong cùng `withUser` transaction.
  - Cập nhật `POST /api/listening-result`: khi chèn kết quả mới, đánh dấu `lesson_progress.completed_at = coalesce(completed_at, now())` và nếu là lần hoàn thành đầu tiên thì tăng `daily_activity.lessons_done += 1` + `minutes += 2`.
  - Cập nhật `POST /api/listen-pass`: khi `action = 'complete'`, cộng `greatest(1, round(duration_ms / 60000.0))` vào `daily_activity.minutes`.
- **UI:**
  - Thanh nav trong `AppLayout` (`Thư viện`, `Tiến độ`, `Nghe di chuyển`) có trạng thái active rõ ràng, vùng chạm ≥ 44 px.
  - `/progress`:
    1. Tiêu đề + 4 thẻ tổng quan tuần hiện tại: **Phút học tuần này** (kèm thanh tiến độ mục tiêu tuần), **Bài đã xong**, **Câu đã shadow**, **Chuỗi ngày (streak)**.
    2. Lưới 2×2 (1 cột trên mobile) gồm 4 biểu đồ theo tuần (8 tuần): **Phút học mỗi tuần**, **Điểm nghe trung bình**, **Điểm phát âm trung bình**, **Tỷ lệ đúng theo nhóm lỗi nghe** (có bộ lọc/chọn nhóm lỗi hoặc đường/cột so sánh rõ ràng kèm số liệu).
    3. Khối **3 âm yếu nhất** (`attempts >= 10`): mỗi thẻ hiển thị ký hiệu IPA `/s/`, điểm TB, số lần xuất hiện, sparkline + chênh lệch xu hướng 4 tuần, tên luật liên quan. Bấm vào mở **Ngăn luyện âm** (`PhonemePracticeDrawer` / panel có thể đóng mở, đồng bộ `?phoneme=...`) hiển thị `ErrorRuleTips` (mẹo tiếng Việt, cặp từ tối thiểu có audio, 3 câu luyện chấm điểm ngay) + danh sách câu chứa âm đó trong các bài đã học kèm nút mở bài.
    4. Khối **3 nhóm lỗi nghe hay gặp nhất**: hiển thị tên nhóm lỗi tiếng Việt, số lỗi 4 tuần gần nhất, tỷ lệ đúng và nút **Luyện bài gợi ý** dẫn tới `/lesson/<slug>/learn`.
- **Dịch vụ ngoài, biến môi trường:** Không thêm dịch vụ hay biến môi trường mới. Tính năng chấm câu luyện trong `ErrorRuleTips` dùng lại `/api/speech-token` + `/api/speech-assess` hiện có.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Biểu đồ theo tuần cho: phút học, điểm nghe trung bình, điểm phát âm trung bình, tỷ lệ đúng theo nhóm lỗi nghe | `computeProgressSummary` gom 8 tuần theo timezone người dùng; 4 biểu đồ SVG tương tác + fallback trạng thái rỗng trên `/progress` | Unit test `metrics.test.ts` + render test `progress-dashboard.test.tsx` + Playwright UI check 375/768/1280 px |
| Âm yếu tính từ `phoneme_stat` với ít nhất 10 lần xuất hiện; hiện xu hướng 4 tuần | Lọc `attempts >= 10`, sắp theo `avg_score ASC`, lấy top 3; tính chuỗi điểm TB 4 tuần gần nhất từ `speech_attempt.words` | Unit test `metrics.test.ts` (kiểm biên 9 vs 10 lần, sắp xếp, xu hướng tăng/giảm/thiếu tuần) |
| Bấm một âm yếu mở bài luyện của luật tương ứng (E06-US03) và các câu có âm đó trong bài đã học | Preload `PhonemePracticeDetail` cho top 3 âm yếu (khớp `vn_error_rule` trạng thái `approved` + tối đa 5 câu đã luyện chứa âm đó); hiển thị qua `ErrorRuleTips` + danh sách câu có link tới `/lesson/<slug>/learn` | Unit test `data.test.ts` + component test `progress-dashboard.test.tsx` + Playwright |
| Dữ liệu cập nhật ngay sau mỗi bài | Cập nhật `phoneme_stat` & `daily_activity` trong `speech-assess`, `listening-result`, `listen-pass`; `/progress` đọc trực tiếp từ DB không cache tĩnh | Unit test route `speech-assess/route.test.ts`, `listening-result/route.test.ts`, `listen-pass/route.test.ts`, `record.test.ts` |
| Phần tính số liệu tách thành hàm dùng lại được cho trang admin của E07-US05 | Export `computeProgressSummary` (`metrics.ts`) và `fetchProgressSummaryWithDb(db, userId)` (`data.ts`) nhận `Db` bất kỳ (`withUser` hoặc `system`) | Unit test `metrics.test.ts` & `data.test.ts` (không phụ thuộc `withUser` cứng) |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `/progress` không có phiên hoặc cố xem dữ liệu người khác (chèn query/tham số giả) | `src/proxy.ts` và `requireUser("/progress")` chuyển về `/login`; mọi truy vấn chạy trong `withUser(user, ...)` với RLS + lọc `user_id = $1`, không bao giờ nhận `userId` từ query/body | Unit test `data.test.ts` kiểm RLS + `user.id` cố định; kiểm tra code review `proxy.ts` |
| Người dùng có `vn_error_rule` trạng thái `draft` trong DB | Truy vấn luật luyện âm yếu trên `/progress` luôn lọc `status = 'approved'` (kể cả khi người học là admin, giống quy tắc `status = 'published'` của bài học) | Unit test `data.test.ts` xác nhận SQL có `where status = 'approved'` |
| Học lại cùng một bài nhiều lần (`listening-result` gọi nhiều lần) | Chỉ cộng `daily_activity.lessons_done` 1 lần khi `lesson_progress.completed_at` chuyển từ `null` sang có giá trị; không cộng trùng khi làm lại bài test | Unit test `listening-result/route.test.ts` |
| Âm vị có đúng 9 lần xuất hiện vs 10 lần xuất hiện; hoặc người dùng chưa học bài nào | Âm có 9 lần không hiện trong "3 âm yếu nhất"; người mới học thấy trạng thái rỗng rõ ràng, không lỗi NaN/Infinity/chia cho 0 | Unit test `metrics.test.ts` với tập dữ liệu rỗng và biên 9/10 |
| Lệch múi giờ giữa UTC và `Asia/Ho_Chi_Minh` khi tính tuần và streak | Mọi mốc ngày/tuần dùng `profile.timezone` (mặc định `Asia/Ho_Chi_Minh`) qua `getLocalDateString`; sự kiện lúc 00:30 giờ VN tính vào đúng ngày VN, không lùi sang hôm trước | Unit test `metrics.test.ts` với timestamp sát nửa đêm UTC/VN |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Thêm truy vấn cập nhật `daily_activity`/`phoneme_stat` vào `speech-assess`, `listening-result`, `listen-pass` có thể làm gãy mock trong test route cũ | Bọc helper rõ ràng, kiểm tra và cập nhật các mock test route liên quan + chạy toàn bộ `vitest run` để đảm bảo 100% pass. |
| `speech_attempt.words` có thể lớn nếu lấy tất cả mọi thời điểm | Chỉ truy vấn `speech_attempt` trong 8 tuần gần nhất (và chỉ lấy `words` trong 4 tuần gần nhất cho xu hướng âm yếu + các câu đã học gần đây, giới hạn `limit`). |
| Biểu đồ trên màn 375 px bị tràn ngang hoặc chữ chồng lên nhau | Thiết kế nhãn trục X rút gọn (`dd/MM`), dùng `viewBox` cố định tỷ lệ, kiểm tra thực tế bằng Playwright ở 375 / 768 / 1280 px. |

## 10. Chia bước lớn

1. **Hàm tính số liệu thuần (`src/features/progress/metrics.ts`) + unit test:** tính tổng quan tuần, streak, chuỗi 8 tuần (phút học, điểm nghe, điểm phát âm, tỷ lệ đúng nhóm lỗi nghe), top 3 âm yếu (`>= 10` lần, xu hướng 4 tuần), top 3 nhóm lỗi nghe.
2. **Đồng bộ dữ liệu tức thì (`src/features/progress/record.ts`) + gắn vào 3 API routes:** cập nhật `phoneme_stat` và `daily_activity` trong `speech-assess`, `listening-result`, `listen-pass` cùng test đơn vị.
3. **DAL dùng chung (`src/features/progress/data.ts`) + nội dung chữ (`src/content/progress.ts`) + unit test:** `fetchProgressSummaryWithDb(db, userId)`, `getLearnerProgress(user)`, khớp luật `vn_error_rule` đã duyệt và câu chứa âm yếu từ bài đã học.
4. **Điều hướng & trang `/progress` (`src/proxy.ts`, `AppLayout`, `AccountMenu`, `src/app/(app)/progress/page.tsx`, `src/features/progress/components/*`):** tổng quan tuần, 4 biểu đồ SVG, 3 âm yếu + ngăn luyện âm tái sử dụng `ErrorRuleTips`, 3 nhóm lỗi nghe + bài gợi ý, kiểm tra UI bằng Playwright.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (hoặc story không có UI)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (3–5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
