
## Báo cáo thực hiện · E07-US01 (2026-12-26)

### Các bước hoàn thành
- [x] **Bước 1:** Tạo `src/features/progress/metrics.ts` và `src/features/progress/metrics.test.ts` (hàm thuần tính tổng quan tuần, streak, 8 tuần biểu đồ, top 3 âm yếu `>= 10` lần + xu hướng 4 tuần, top 3 nhóm lỗi nghe).
- [x] **Bước 2:** Tạo `src/features/progress/record.ts` và `src/features/progress/record.test.ts`; tích hợp cập nhật tức thì `phoneme_stat`, `lesson_progress.completed_at`, và `daily_activity` vào `POST /api/speech-assess`, `POST /api/listening-result`, `POST /api/listen-pass` kèm cập nhật/bổ sung test cho cả 3 route.
- [x] **Bước 3:** Tạo DAL dùng chung `src/features/progress/data.ts` (`fetchProgressSummaryWithDb(db, userId)` tách khỏi `withUser` để tái sử dụng cho E07-US05, và `getLearnerProgress(user)` kèm lọc luật `vn_error_rule` `status = 'approved'` và câu đã học) + `src/features/progress/data.test.ts`.
- [x] **Bước 4:** Tạo `src/content/progress.ts`, `src/components/app/app-nav.tsx`; cập nhật `src/proxy.ts` (`"/progress/:path*"`), `src/app/(app)/layout.tsx`, và `src/components/app/account-menu.tsx`.
- [x] **Bước 5:** Tạo `src/features/progress/components/weekly-charts.tsx` (4 biểu đồ SVG thuần), `src/features/progress/components/phoneme-practice-panel.tsx` (tái sử dụng `ErrorRuleTips` + câu đã học), `src/features/progress/components/progress-dashboard.tsx`, `src/features/progress/components/progress-dashboard.test.tsx`, và route `src/app/(app)/progress/page.tsx`.

### Ruling
- `Ruling: Dùng import tương đối trong các module dưới src/features/progress/ — Vitest trong repo không map alias @/ khi chạy unit/component test trực tiếp; import tương đối giúp cả Next.js lẫn Vitest chạy xanh nhất quán — Cái giá nếu sai: gần như bằng 0 (chỉ cần giữ đúng đường dẫn tương đối nếu sau này di chuyển file).`
- `Ruling: Trong getLearnerProgress, dùng helper nội bộ fetchProgressBundleWithDb để gom 7 truy vấn song song 1 lần thay vì gọi fetchProgressSummaryWithDb rồi truy vấn lại profile/listening_test_result/speech_attempt — giảm số round-trip DB trong cùng transaction while vẫn giữ nguyên hợp đồng export fetchProgressSummaryWithDb(db, userId) cho E07-US05 — Cái giá nếu sai: rất thấp, dễ tách lại nếu cần.`

### Kết quả kiểm tra (`node scripts/agents/verify.mjs lint types test schema`)
- `lint`: ĐẠT
- `types`: ĐẠT
- `test`: ĐẠT
- `schema`: ĐẠT

## Kiểm tra UI

- Kiểm tra bằng Playwright (`tests/e2e/e07-us01-progress.spec.ts`) trên bản production build (`next start -p 8050`) kèm dữ liệu thực trong Postgres local:
  - Chuyển hướng khách chưa đăng nhập `/progress` → `/login`: **Đạt**
  - `/progress` ở **1280 px**: **Đạt** (tổng quan 4 cột, 3 âm yếu nhất & 3 nhóm lỗi nghe 2 cột, biểu đồ 8 tuần 2×2, không tràn ngang, 0 lỗi console/page)
  - `/progress` mở ngăn luyện âm `/s/`: **Đạt** (hiển thị đầy đủ `ErrorRuleTips` của luật `approved` đã duyệt + danh sách câu đã học chứa âm đó kèm link mở bài)
  - `/progress` ở **768 px**: **Đạt** (bố cục gọn, không tràn ngang, 0 lỗi console/page)
  - `/progress` ở **375 px**: **Đạt** (đã tinh chỉnh padding/nhãn ngắn thanh điều hướng `AppNav` để tránh tràn ngang 7 px và tránh cắt chữ cạnh avatar; 0 tràn ngang, 0 lỗi console/page)
  - Ảnh chụp lưu tại `docs/work/E07-US01/screens/` (không commit).
