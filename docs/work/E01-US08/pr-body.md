## E01-US08 · Khung Admin CMS: dashboard và menu trái

Story: [E01-US08](https://github.com/votuandi/noidi/blob/story/e01-us08-khung-admin-cms-dashboard-va-menu/docs/plan/stories/E01-US08.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e01-us08-khung-admin-cms-dashboard-va-menu/docs/work/E01-US08/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e01-us08-khung-admin-cms-dashboard-va-menu/docs/work/E01-US08/cooking.md)

### Tóm tắt

Khung Admin CMS cố định: layout `/admin` có menu trái (≥ 1024 px) hoặc ngăn kéo `<dialog>` (dưới 1024 px), breadcrumb, tiêu đề; mục menu khai báo ở một file (`src/features/admin/nav.ts`). Hai trang chỉ đọc: **Tổng quan** (số bài DB theo trạng thái, bài đang sản xuất trong `NOIDI_CONTENT_DIR`, link PostHog/Sentry) và **Bài học** (bảng + trang xem brief và kịch bản). Trạng thái kịch bản 3 mức (Nháp / Đã duyệt / Đã sửa sau duyệt) tính bằng cùng sha256 với pipeline Python.

### Tiêu chí chấp nhận

- [x] `/admin` → `/admin/dashboard`; mọi trang dùng chung layout — e2e `e01-us08-admin.spec.ts` (admin desktop)
- [x] Menu chỉ mục có trang thật, mục đang mở đánh dấu, khai báo một chỗ — `nav.test.ts` (kiểm mỗi href có `page.tsx`), e2e `aria-current`
- [x] ≥ 1024 px menu cố định; dưới đó ngăn kéo, Esc/bấm ngoài đóng, focus đúng — e2e mobile + ui-verifier 375/768
- [x] "Đang sản xuất" đọc `NOIDI_CONTENT_DIR` ở server; không có thư mục → "Chỉ có khi chạy local" — `content-dir.test.ts`; trace build không chứa `content/lessons`
- [x] Mọi trang dưới `/admin` kiểm admin ở server (mỗi hàm DAL gọi `requireAdmin`), `noindex` — e2e người học/khách/thu quyền
- [x] Trạng thái rỗng và lỗi DB có chữ tiếng Việt — `StateNotice`; xem ghi chú lỗi DB ở dưới
- [x] Token `globals.css`, tiếng Việt, vùng bấm ≥ 44 px — ui-verifier

### Cách kiểm thử

```bash
npm install
npm run db:start && npm run db:reset
npm run dev
# đăng nhập, cấp admin: node --env-file-if-exists=.env.local supabase/scripts/admin-role.mjs grant <email>
# mở /admin → /admin/dashboard; bấm "Bài học" thấy 3 bài; mở một bài đọc brief + kịch bản
# thu cửa sổ về 375 px → nút ☰ mở ngăn kéo
```

Đã chạy: `node scripts/agents/verify.mjs` (lint, types, test, schema, seed, skills, pipeline, build) đạt; `verify.mjs db` (pgTAP 133) đạt; Playwright 11 đạt, 1 bỏ qua (test Google có sẵn từ trước).

### Giao diện

Kiểm bằng Playwright ở 375/768/1280 px cho `/admin`, `/admin/dashboard`, `/admin/lessons`, 2 trang bài và ngăn kéo: đạt, không lỗi console. Đã sửa: vùng bấm breadcrumb lên 44 px, ngày hiện `06/11/2026 09:30`.

### Thay đổi dữ liệu / môi trường

- Migration: `20261106120000_admin_read_lessons.sql`: policy SELECT `is_admin()` cho `lesson`, `lesson_content` (chỉ đọc); pgTAP `06_admin_read_lessons.test.sql`
- Gói mới: `yaml@2.9.1` (chỉ server)
- Biến môi trường mới: `NOIDI_ADMIN_POSTHOG_URL`, `NOIDI_ADMIN_SENTRY_URL` (server, không bí mật, chỉ nhận `https:`; trống thì ẩn link). Đã thêm vào `.env.example`

### Rủi ro và việc còn lại

- Khi Supabase tắt hẳn, admin bị đưa về `/login` (kiểm quyền cần DB, nằm ở `src/lib/auth/*` của E00-US02) trước khi thấy khối lỗi DB; khối này chỉ hiện khi truy vấn `lesson` lỗi riêng (đã có unit test cho phần ánh xạ lỗi).
- Policy admin cộng dồn với policy "đọc published": story phía người học phải lọc `status = 'published'` tường minh (đã ghi trong `architecture.md`).
- Ngăn kéo `<dialog>` mới kiểm trên Chromium; nên thử Safari iOS.
- Phụ thuộc E00-US02: code đã ở `main`, PR #11 (đánh dấu done) nên merge trước.

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**approved** sau 2 vòng (`story-reviewer`). Vòng 1: 1 major, 4 minor, 4 nit. Đã sửa: tách `summarizeLessonStatuses` + test, focus `#admin-main` sau khi điều hướng từ ngăn kéo, thư mục gốc là symlink vẫn đọc được, trang 404 tiếng Việt trong layout admin, quy ước lọc `published`, tone `outlineInk`. Hoãn 1 nit (`next` của `listProductionLessons`). Vòng 2: không còn blocker/major. Chi tiết: [`review.md`](https://github.com/votuandi/noidi/blob/story/e01-us08-khung-admin-cms-dashboard-va-menu/docs/work/E01-US08/review.md).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
