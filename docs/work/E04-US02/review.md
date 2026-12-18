---
id: E04-US02
verdict: approved
round: 2
reviewer: story-reviewer
updated: 2026-12-18
---

# Review · E04-US02 · vòng 2

## Tóm tắt

Toàn bộ 4 phát hiện từ vòng 1 (1 `major`, 2 `minor`, 1 `nit`) đã được xử lý gọn gàng và đúng trọng tâm: tách `<form>` lưu `tests.json` ra khỏi các section và bảng **Làm thử** trong `TestsEditor`, chặn `Enter` và gắn `maxLength={120}` trên ô nhập `GapTest`, chặn ký tự điều khiển `/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/` trong `parseGapAttemptBody` kèm unit test, và hoàn thiện 3 chi tiết nhỏ (`/\p{L}/gu`, tie-breaker `localeCompare`, `disabled:active:scale-100`). Diff vòng 2 không phát sinh lỗi mới, toàn bộ 8/8 bước `verify.mjs` đều đạt. Đủ điều kiện `approved`.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| So sánh không phân biệt hoa thường, bỏ qua dấu câu; chấp nhận mọi đáp án trong danh sách thay thế | đạt | `src/features/tests/gaps.ts:181-188,270-285` (`normalizeGapText`, `gradeGaps`), unit test `src/features/tests/gaps.test.ts:100-107,153-189`, kiểm tra UI Admin Làm thử `docs/work/E04-US02/implement-report.md:46` |
| Sai một ký tự với từ dài trên 5 chữ cái được tính "gần đúng" và báo lỗi chính tả, không tính sai nghe | đạt | `src/features/tests/gaps.ts:190-258,279-281` (`damerauLevenshtein`, `isNearMatch`, dùng `/\p{L}/gu` và chặn ngoại lệ `-s`/`-es`/`-d`/`-ed` ở `final-s`/`final-ed`), UI badge `src/features/tests/components/gap-test.tsx:416-439`, unit test `src/features/tests/gaps.test.ts:109-141,153-189`, UI `implement-report.md:44,46` |
| Mỗi chỗ trống gắn nhóm lỗi: âm cuối, từ đọc yếu, nối âm, số/tên riêng | đạt | `src/features/tests/gaps.ts:115-128` (`gapErrorGroup`), nhãn tiếng Việt `src/content/tests.ts:62-67`, UI `src/features/tests/components/gap-test.tsx:246-267,429-431`, unit test `src/features/tests/gaps.test.ts:143-151,170-175` |
| Lưu điểm theo nhóm lỗi để trang tiến độ (`E07-US01`) tổng hợp | đạt | `src/app/api/test-attempt/route.ts:114-145` (chấm server theo `pinnedVersion`, ghi `test_attempt` với `type = 'gap'` và `answers.byGroup`), `src/features/tests/gaps.ts:403-405` (chặn chuỗi > 120 và ký tự điều khiển trả `400`), `src/features/listening/components/lesson-flow.tsx:77-97` (`mode="preview"` không gọi API và không bắn `track`), route test `src/app/api/test-attempt/route.test.ts:227-324`, unit test `src/features/tests/gaps.test.ts:274-279` |
| Trên điện thoại, bàn phím không che câu đang điền | đạt | `src/features/tests/components/gap-test.tsx:64-81,214,295,370-376` (`visualViewport` resize + `scrollIntoView({ block: "center" })` + `scroll-my-24` + `pb-[45vh] sm:pb-0`), kiểm tra Playwright `375×420` `docs/work/E04-US02/implement-report.md:42` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | ĐẠT |
| schema | ĐẠT |
| seed | ĐẠT |
| skills | ĐẠT |
| pipeline | ĐẠT |
| build | ĐẠT (`node scripts/agents/verify.mjs` vòng 2 đạt 8/8) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/admin/components/tests-editor.tsx:188-201` · `src/features/tests/components/gap-test.tsx:367-369` | `<GapsSection>` (kèm `<GapTest mode="preview">`) nằm bên trong `<form>` lưu của `TestsEditor` có `<Button type="submit">` khi `editable === true`. Khi admin gõ vào ô `<input type="text">` của **Làm thử điền từ** và nhấn `Enter`, trình duyệt kích hoạt implicit form submission cho `<form>` cha và gọi `saveTests` (ghi `tests.json`) dù đang ở chế độ làm thử. | Đưa các section ra ngoài `<form>` lưu trong `TestsEditor` (đặt `<form>` riêng chỉ chứa 2 `<input type="hidden">` và khối nút Lưu), và chặn `Enter` submit form cha trên ô nhập của `GapTest`. | điều phối viên | đã sửa |
| 2 | minor | `src/features/tests/components/gap-test.tsx:363` | Server (`parseGapAttemptBody` tại `src/features/tests/gaps.ts:403`) từ chối đáp án > 120 ký tự với mã `400`, nhưng `<input>` trong `GapTest` không đặt `maxLength={120}`. Nếu người học dán chuỗi dài > 120 ký tự rồi bấm **Kiểm tra**, UI báo lỗi mạng chung `testsCopy.submitError`. | Thêm `maxLength={120}` vào thẻ `<input>` ở `src/features/tests/components/gap-test.tsx`. | điều phối viên | đã sửa |
| 3 | minor | `src/features/tests/gaps.ts:403-405` · `src/features/tests/gaps.test.ts:274-279` | `parseGapAttemptBody` kiểm tra `typeof val === "string" && val.length <= 120` nhưng chưa chặn ký tự null (`\u0000`) / ký tự điều khiển. PostgreSQL `jsonb` từ chối `\u0000` khi insert tại `src/app/api/test-attempt/route.ts:140-143`, làm client nhận `500` thay vì `400`. | Từ chối chuỗi chứa ký tự điều khiển (`/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/`) trong `parseGapAttemptBody` để trả `400` nhất quán. | điều phối viên | đã sửa |
| 4 | nit | `src/features/tests/gaps.ts:241` · `src/features/tests/components/gap-test.tsx:279,309` | `isNearMatch` đếm chữ cái bằng `/[a-z]/g` thay vì `/\p{L}/gu` như `normalizeGapText` (`gaps.ts:185`); `segResults` thiếu tie-breaker `a.id.localeCompare(b.id)` như `gapOrderMap` (`gap-test.tsx:103`); nút nghe vẫn có `active:scale-[0.98]` khi `disabled`. | Dùng `/\p{L}/gu` ở `gaps.ts:241`, thêm tie-breaker `localeCompare` ở `gap-test.tsx:279`, và chỉ áp dụng `active:scale-[0.98]` khi nút chưa `disabled`. | điều phối viên | đã sửa |

Mốc diff của vòng này: `773096b30aa4aa80cebbc711194f652d2afa9a03..51141bf57d3fa3732b4f2b8dbea4b7d49cd2f2b6` (`e04-us02-r2.diff`). Không phát sinh lỗi mới.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Người học · Điền từ (chưa nộp) `/lesson/standup-delay-b1/learn` | đạt | đạt | đạt | Đã kiểm trong `implement-report.md:41`; không tràn ngang, ô nhập & nút ≥ 44 px, đủ `lang="en"`, `aria-label`, `maxLength={120}`, tắt autocomplete/spellcheck |
| Người học · Mô phỏng bàn phím `375×420` | đạt | — | — | Focus ô cuối `s4` khi thu hẹp viewport giữ câu đang điền nằm giữa vùng nhìn thấy (`implement-report.md:42`) |
| Người học · Nghe câu `0/3 → 3/3` & khóa trước nộp | đạt (đã sửa) | đạt (đã sửa) | đạt (đã sửa) | Nút `Dừng` vẫn bấm được ở lượt 3 (`gap-test.tsx:306`), nút `disabled` không nhún khi nhấn (`disabled:active:scale-100`) |
| Người học · Kết quả sau nộp (`POST /api/test-attempt` 200) | đạt | đạt | đạt | Focus chuyển về tiêu đề kết quả, hiện 4 nhóm lỗi, badge đúng/gần đúng/sai kèm icon + đáp án, `readOnly`, mở khóa `Nghe lại` (`implement-report.md:44`) |
| Admin Preview `/admin/lessons/standup-delay-b1/preview` | — | — | đạt | Hiện banner làm thử, 0 request `POST /api/test-attempt` (`implement-report.md:45`) |
| Admin `TestsEditor` · `GapsSection` + Làm thử `/admin/lessons/<slug>/tests` | đạt | đạt | đạt (đã sửa) | Đã tách `<form>` lưu khỏi các section và chặn `Enter` trên ô nhập `GapTest` (`tests-editor.tsx:188-201`, `gap-test.tsx:367-369`), thứ tự `segResults` có tie-breaker ổn định, 0 request `/api/test-attempt` |
