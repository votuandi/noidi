# Báo cáo thực hiện · E02-US03 · Bài gợi ý hôm nay

- **Ngày thực hiện:** 2026-12-27
- **Trạng thái:** Hoàn thành Bước 1 → Bước 6 theo `docs/work/E02-US03/cooking.md`

## 1. Tóm tắt thay đổi theo từng bước

- **Bước 1 — Migration, pgTAP và DB types:**
  - Tạo `db/migrations/20261227100000_today_session_start.sql` (bảng `public.lesson_session_start`, 2 index, RLS cho `noidi_app`, RPC `public.admin_today_session_stats(p_days)`).
  - Tạo `db/tests/26_today_session_start.test.sql` kiểm tra CHECK constraint, cách ly RLS user A/B, chặn user thường (`42501`) và kết quả đếm 7 ngày của admin.
  - **Ghi chú Docker:** Môi trường worker không có Docker (`docker info` thất bại), nên chưa chạy được `npm run db:start && npm run db:reset && npm run db:types && npm run db:test`. Đã bổ sung thủ công kiểu bảng `lesson_session_start` đúng thứ tự chữ cái vào `src/lib/db/types.ts`. Điều phối viên vui lòng chạy `npm run db:reset && npm run db:types && npm run db:test` (hoặc `node scripts/agents/verify.mjs db`) ở môi trường có Docker Postgres.
- **Bước 2 — Logic thuần & chuỗi tiếng Việt:**
  - Tạo `src/content/today.ts`, `src/features/today/recommend.ts`, `src/features/today/lowest-sentences.ts`, `src/features/today/stats.ts` cùng unit test tương ứng (`recommend.test.ts`, `lowest-sentences.test.ts`, `stats.test.ts`).
- **Bước 3 — Server DAL & API nguồn phiên học:**
  - Tạo `src/features/today/data.ts` (`getTodayData` với truy vấn song song, lọc tường minh `status = 'published'`, fallback timezone `Asia/Ho_Chi_Minh` và mục tiêu ngày 15 phút) + `src/features/today/data.test.ts`.
  - Tạo `src/app/api/lesson-session/route.ts` (`POST /api/lesson-session` kiểm Origin 403, phiên 401, giới hạn 512 bytes 413, validate JSON 400, slug sai/bài không published 404, dedup 30 phút, trả `204` + `Cache-Control: no-store`) + `src/app/api/lesson-session/route.test.ts`.
- **Bước 4 — Giao diện `/today`:**
  - Tạo `src/features/today/components/today-dashboard.tsx`, `src/features/today/components/today-dashboard.test.tsx` và `src/app/(app)/today/page.tsx`.
- **Bước 5 — Trang đích đăng nhập, điều hướng & kết nối `LessonFlow`:**
  - Cập nhật `src/lib/auth/next-path.ts` (`DEFAULT_NEXT_PATH = "/today"`) + `src/lib/auth/next-path.test.ts`.
  - Cập nhật `src/proxy.ts`, `src/content/progress.ts`, `src/components/app/app-nav.tsx`, `src/app/(app)/layout.tsx`.
  - Cập nhật `src/app/(app)/settings/actions.ts` và `src/app/(app)/settings/actions.test.ts` (`revalidatePath("/today")`).
  - Cập nhật `src/app/(app)/lesson/[slug]/page.tsx` (`?from=library`), `src/features/listening/passes.ts` (`wantsShadowing`), `src/features/listening/components/lesson-flow.tsx` (gửi `POST /api/lesson-session` 1 lần khi `mode === "learner"`), `src/app/(app)/lesson/[slug]/learn/page.tsx` (đọc `from` và `step=shadowing`).
- **Bước 6 — Ô KPI Admin & E2E auth:**
  - Cập nhật `src/content/admin.ts`, `src/features/admin/data.ts` (`getAdminTodaySessionStats`), `src/app/admin/dashboard/page.tsx` (lưới `sm:grid-cols-3` hiển thị ô "Phiên bắt đầu từ Hôm nay (7 ngày)").
  - Cập nhật `tests/e2e/e00-us02-auth.spec.ts` kỳ vọng chuyển hướng sang `/today` và tiêu đề `Hôm nay`.

## 2. Ruling

- Ruling: Cập nhật thêm dòng assertion tiêu đề `Hôm nay` (dòng 61 của `tests/e2e/e00-us02-auth.spec.ts`) cùng với URL `/today` (dòng 60) — vì ngay sau khi chuyển sang `/today`, thẻ `<h1>` là `"Hôm nay"` chứ không phải `"Thư viện"` nên giữ nguyên dòng 61 sẽ làm test E2E luôn trượt — nếu sau này đổi tiêu đề trang `/today` thì cập nhật lại khớp.
- Ruling: Dùng đường dẫn tương đối (`../../...`) cho các import nội bộ không mock trong `src/features/today/data.ts`, `src/features/today/components/today-dashboard.tsx` và `src/app/api/lesson-session/route.ts` — vì cấu hình Vitest hiện tại không ánh xạ alias `@/` cho các module thật chưa mock — không ảnh hưởng build Next.js, chỉ cần giữ đồng nhất khi refactor thư mục.

## 3. Kết quả kiểm tra

Lệnh: `node scripts/agents/verify.mjs lint types test`

```text
ĐẠT  lint
ĐẠT  types
ĐẠT  test
```


## 4. Xác minh ngoài sandbox (điều phối viên)

- **DB (`npm run db:start && npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db`):** ĐẠT — migration `20261227100000_today_session_start.sql`, seed, sinh lại `src/lib/db/types.ts`, và toàn bộ 26 bộ test pgTAP pass.
- **Full verify (`node scripts/agents/verify.mjs`):** ĐẠT toàn bộ 8 mục (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`).
- **E2E (`tests/e2e/e02-us03-today.spec.ts`):** ĐẠT — kiểm chứng đăng nhập vào `/today`, bấm "Bắt đầu" ghi nhận `POST /api/lesson-session` (204), lưu tiến độ học dở rồi quay lại `/today` hiện "Đang học dở" + "Học tiếp", admin dashboard hiển thị "Phiên bắt đầu từ Hôm nay (7 ngày)" (`100%`, `1 / 1 phiên`, `Đạt mục tiêu ≥ 70%`), 0 lỗi console/pageerror.

## 5. Kiểm tra UI

Ảnh chụp lưu tại `docs/work/E02-US03/screens/` (gitignore):
- `/today` (375 px, 768 px, 1280 px): Đạt — không tràn ngang, phân cấp rõ ràng giữa thẻ bài chính, thanh mục tiêu ngày, thẻ số từ cần ôn và bài thay thế; nút CTA cao ≥ 52 px, rộng 100% ở 375 px.
- `/admin/dashboard` (375 px, 768 px, 1280 px): Đạt — không tràn ngang, lưới 3 cột trên desktop cân đối với ô KPI "Phiên bắt đầu từ Hôm nay (7 ngày)".
