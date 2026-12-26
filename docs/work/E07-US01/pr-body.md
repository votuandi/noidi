## E07-US01 · Trang tiến độ

Story: [E07-US01](https://github.com/votuandi/noidi/blob/story/e07-us01-trang-tien-do/docs/plan/stories/E07-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e07-us01-trang-tien-do/docs/work/E07-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e07-us01-trang-tien-do/docs/work/E07-US01/cooking.md)

### Tóm tắt

Xây dựng trang **Tiến độ** (`/progress`) cùng thanh điều hướng tab trong `AppLayout` và cơ chế cập nhật tức thì `phoneme_stat` / `daily_activity` ngay sau mỗi lượt nghe, bài test nghe và câu shadowing. Phần tính toán số liệu (`src/features/progress/metrics.ts`) và DAL đọc DB (`fetchProgressSummaryWithDb(db, userId)` trong `src/features/progress/data.ts`) được tách độc lập khỏi `withUser` để tái sử dụng trực tiếp cho trang Admin của E07-US05.

### Tiêu chí chấp nhận

- [x] Biểu đồ theo tuần cho: phút học, điểm nghe trung bình, điểm phát âm trung bình, tỷ lệ đúng theo nhóm lỗi nghe — `src/features/progress/metrics.ts`, `src/features/progress/components/weekly-charts.tsx`, `metrics.test.ts`, `progress-dashboard.test.tsx`.
- [x] Âm yếu tính từ `phoneme_stat` với ít nhất 10 lần xuất hiện; hiện xu hướng 4 tuần — `metrics.ts` (`WEAK_PHONEME_MIN_ATTEMPTS = 10`, `weeklyTrend` 4 tuần, `delta4w`), `metrics.test.ts`, `e07-us01-progress.spec.ts`.
- [x] Bấm một âm yếu mở bài luyện của luật tương ứng (E06-US03) và các câu có âm đó trong bài đã học — `data.ts` (lọc `vn_error_rule.status = 'approved'` + trích câu từ `speech_attempt` đã luyện), `phoneme-practice-panel.tsx` tái sử dụng `ErrorRuleTips`, `data.test.ts`, `e07-us01-progress.spec.ts`.
- [x] Dữ liệu cập nhật ngay sau mỗi bài — `src/features/progress/record.ts` tích hợp trong `POST /api/speech-assess`, `POST /api/listening-result`, `POST /api/listen-pass` + `/progress` đọc trực tiếp từ DB không cache tĩnh; `record.test.ts` và test 3 route.
- [x] Phần tính số liệu tách thành hàm dùng lại được cho trang admin của E07-US05 — `computeProgressSummary` và `fetchProgressSummaryWithDb(db, userId)` nhận bất kỳ `Db` client nào (`withUser` hoặc `system`); `metrics.test.ts`, `data.test.ts`.

### Cách kiểm thử

```bash
npm run check
npm run build
# Hoặc chạy e2e với Postgres local đang chạy:
npx playwright test tests/e2e/e07-us01-progress.spec.ts
```

### Giao diện

- Màn hình `/progress` và thanh điều hướng `AppNav` đã kiểm tra thực tế bằng Playwright ở **375 / 768 / 1280 px**: không tràn ngang, 0 lỗi console/page, mở ngăn luyện âm `/s/` hiển thị đầy đủ mẹo sửa lỗi tiếng Việt (E06-US03) và câu đã học.

### Thay đổi dữ liệu / môi trường

- Migration: Không (dùng các bảng hiện có `phoneme_stat`, `daily_activity`, `lesson_progress`, `listening_test_result`, `test_attempt`, `speech_attempt`, `vn_error_rule`).
- Biến môi trường mới: Không.

### Rủi ro và việc còn lại

- Trang Admin `/admin/learners` tái sử dụng `fetchProgressSummaryWithDb` và `computeProgressSummary` sẽ thực hiện ở E07-US05.

### Trước khi merge

- [x] Đã kiểm tra UI ở 375 / 768 / 1280 px
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [x] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau vòng 1 (0 blocker, 0 major; 3 minor + 1 nit ghi nhận trong `docs/work/E07-US01/review.md`).
