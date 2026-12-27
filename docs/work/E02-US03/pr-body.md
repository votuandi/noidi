## E02-US03 · Bài gợi ý hôm nay

Story: [E02-US03](https://github.com/votuandi/noidi/blob/story/e02-us03-bai-goi-y-hom-nay/docs/plan/stories/E02-US03.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e02-us03-bai-goi-y-hom-nay/docs/work/E02-US03/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e02-us03-bai-goi-y-hom-nay/docs/work/E02-US03/cooking.md)

### Tóm tắt

Bổ sung trang **Hôm nay** (`/today`) làm màn hình chính sau khi đăng nhập cho người học: hiển thị bài gợi ý chính theo thứ tự ưu tiên (đang học dở → bài mới đúng trình độ & mục tiêu, chưa học, ưu tiên đổi giọng), thanh tiến độ mục tiêu phút học hôm nay, số từ vựng đến hạn ôn, 2 bài thay thế cùng trình độ và mục ôn "5 câu điểm thấp nhất tuần này" khi có dữ liệu chấm phát âm. Phía admin bổ sung bảng `lesson_session_start` (RLS + pgTAP), route `POST /api/lesson-session` (dedup 30 phút) và ô KPI "Phiên bắt đầu từ Hôm nay (7 ngày)" trên `/admin/dashboard`.

### Tiêu chí chấp nhận

- [x] Thứ tự ưu tiên: bài đang học dở → bài mới đúng trình độ & mục tiêu, chưa học, đổi giọng so với bài gần nhất — unit test `src/features/today/recommend.test.ts` + E2E `tests/e2e/e02-us03-today.spec.ts`
- [x] Mục ôn "5 câu điểm thấp nhất tuần này" khi có dữ liệu chấm — unit test `src/features/today/lowest-sentences.test.ts`, `today-dashboard.test.tsx`
- [x] Có 2 bài thay thế cùng trình độ — unit test `src/features/today/recommend.test.ts`, `today-dashboard.test.tsx`
- [x] Hiện số từ đến hạn ôn và tiến độ phút học hôm nay so với mục tiêu — unit test `src/features/today/stats.test.ts`, `data.test.ts`, E2E `e02-us03-today.spec.ts`
- [x] Đăng nhập xong vào `/today` thay vì `/library` — `DEFAULT_NEXT_PATH = "/today"`, `next-path.test.ts`, E2E `e00-us02-auth.spec.ts` & `e02-us03-today.spec.ts`
- [x] Admin dashboard có ô "Phiên bắt đầu từ Hôm nay (7 ngày)" — pgTAP `db/tests/26_today_session_start.test.sql`, `route.test.ts`, E2E `e02-us03-today.spec.ts`

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
npm run db:check
node scripts/agents/verify.mjs
npx playwright test tests/e2e/e02-us03-today.spec.ts
```

### Giao diện

- Đã kiểm tra `/today` và `/admin/dashboard` ở 375 px, 768 px, 1280 px bằng Playwright: không tràn ngang, 0 lỗi console/pageerror, phân cấp thị giác rõ ràng đúng token trong `docs/context/design-system.md`.

### Thay đổi dữ liệu / môi trường

- Migration: có (`db/migrations/20261227100000_today_session_start.sql` — bảng `public.lesson_session_start` + RLS + RPC `public.admin_today_session_stats`).
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Bộ seed local chỉ có 2 bài học nên trên môi trường seed hiển thị 1 bài chính + 1 bài thay thế; logic 2 bài thay thế đã được kiểm chứng đầy đủ bằng unit test với kho nhiều bài.

### Trước khi merge

- [x] Đã kiểm tra UI 375/768/1280 px
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng review chéo (`claude` Opus vòng 1 → sửa đủ 11/11 phát hiện → `claude` Sonnet vòng 2 xác nhận đạt, 0 blocker, 0 major). Chi tiết: `docs/work/E02-US03/review.md`.
