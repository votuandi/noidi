
## Codex · implement · 2026-11-06 10:25

### Các bước đã xong (số bước + file đã đổi)

Đã đánh `[x]` bước **1–7** trong [cooking.md](/D:/Workspace/Projects/noi-di/docs/work/E01-US08/cooking.md).

- **1:** `script-state.ts`, test TS và `test_lesson_approval.py`.
- **2:** `content-dir.ts`, `monitoring-links.ts` và các test.
- **3:** `src/features/admin/data.ts`.
- **4:** `nav.ts`, test menu, `src/content/admin.ts`.
- **5:** layout admin và 7 component theo cooking.
- **6:** trang `/admin`, dashboard, `src/content/auth.ts`.
- **7:** danh sách và chi tiết bài học.
- **8:** đã viết E2E, sửa `next.config.ts`, `.env.example`, hai tài liệu context và test auth cũ; **chưa đánh `[x]`** vì E2E chưa xác minh được.

### Lệnh xác minh

`node scripts/agents/verify.mjs`:

| Mục | Kết quả |
|---|---|
| lint | Đạt |
| types | Đạt |
| test | Đạt |
| schema | Đạt |
| seed | Đạt |
| skills | Đạt |
| pipeline | Đạt |
| build | Đạt |

Trace admin không chứa `content/lessons`; `git diff --check` đạt. DB và E2E **chưa xác minh được**, cần Docker/dev server ngoài sandbox.

### Chặn

### Ghi chú cho reviewer

- Cần chạy E2E để xác nhận phân quyền, drawer, focus và điều hướng.
- Ruling: thêm Suspense cho menu/ngăn kéo dùng `usePathname` — Next.js yêu cầu với route động — xuất hiện fallback khi chờ pathname.
- Ruling: đổi màu chữ/viền của nút monitoring bằng token — tone `outline` hiện dùng chữ trắng trên nền trắng — khác màu mặc định của tone dùng chung.
- Ruling: đọc hai rule composition có tiền tố `patterns-` và `architecture-` — cooking ghi tên rút gọn, file thực tế có tiền tố — không ảnh hưởng runtime.

Không cài gói, commit, push, đổi nhánh hay tạo `implement-report.md`.

## Kiểm tra UI

Môi trường: dev server localhost:8050, tài khoản admin tạm `ui-verify-e01us08@test.local` (đã revoke). Ảnh: `docs/work/E01-US08/screens/` (`<route>-<khổ>.png`, `drawer-375.png`, `drawer-768.png`).

| Màn hình | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| /admin | đạt (chuyển /admin/dashboard) | đạt | đạt |
| /admin/dashboard | đạt | đạt | đạt (menu trái, mục Tổng quan aria-current, không ☰) |
| /admin/lessons | đạt (thẻ, không bảng, không tràn ngang) | đạt (bảng, ☰) | đạt |
| /admin/lessons/standup-update-a2 | đạt, lệch nhỏ L1, L2 | đạt, L1 | đạt, L1 |
| /admin/lessons/clarify-requirement-b1 (2 người nói) | đạt, L1, L2 | đạt, L1 | đạt, L1 |
| Ngăn kéo | đạt | đạt | không áp dụng |

Ngăn kéo (375 và 768): nút ☰ 44x44, aria-haspopup=dialog, aria-expanded true/false đúng; mở thì focus vào "Đóng menu"; Esc đóng và focus về "Mở menu"; bấm nền đóng; bấm link đóng và chuyển trang; overflow html "hidden" khi mở, trả lại khi đóng; mục menu 248x44; mục đang mở có aria-current. Backdrop ink/40. Focus vòng cam 3px. Badge: nền mist, icon azure + chữ "Kịch bản · chờ duyệt", cao 28 px. Không thấy hex/px rời trong src/features/admin và src/app/admin.

Lệch:
- L1 (thấp): breadcrumb link "Quản trị" / "Bài học" cao 20 px (<44 px vùng chạm). Spec không yêu cầu 44 px cho breadcrumb; có thể thêm padding dọc. Vị trí: `src/features/admin/components/admin-page.tsx`.
- L2 (thấp): ở 375, breadcrumb 3 mục xuống dòng nên chevron đứng đầu dòng 2.
- L3 (thấp): ngày hiển thị "21:38 5/11/26" (dateStyle short của vi-VN), ví dụ trong spec là "06/11/2026 09:30"; chỉ là ví dụ, code đúng với định dạng Intl nêu trong spec.
- L4 (rất thấp): ở 375, Brief `dl` một cột nên dt/dd cách nhau khá rộng (đúng spec, chỉ ghi nhận).

Lỗi console / request: không có lỗi hay cảnh báo, không có request 4xx/5xx hay thất bại (chỉ log HMR/React DevTools của dev).

## Claude Code · xác minh · 2026-11-06

- `node scripts/agents/verify.mjs`: lint, types, test, schema, seed, skills, pipeline, build đều ĐẠT. `verify.mjs db` (pgTAP 133 + kiểu DB) ĐẠT.
- E2E Playwright: 11 đạt, 1 bỏ qua (test Google có sẵn từ trước); gồm 4 test mới `e01-us08-admin.spec.ts`.
- Trace: `grep -rl "content/lessons" .next/server/app/admin --include=*.nft.json` không có kết quả.
- Sửa sau kiểm tra UI: L1 link breadcrumb thêm `inline-flex min-h-11 items-center` (vùng bấm 44 px); L3 `formatAdminDate` hiện `06/11/2026 09:30` (vi-VN mặc định đặt giờ trước ngày), thêm `src/content/admin.test.ts`. L2, L4 giữ nguyên (đúng spec).
- Trạng thái lỗi DB chưa kiểm tay được: khi Supabase tắt hẳn, `getCurrentUser()` (RPC `is_admin`) cũng lỗi nên admin bị chuyển về `/login` trước khi tới dashboard. Khối "Không kết nối được cơ sở dữ liệu" chỉ hiện khi truy vấn `lesson` lỗi riêng (sự cố một phần); code trả `{ kind: "error" }` cho cả lỗi trả về lẫn throw.
- Ruling của Codex (Suspense quanh `usePathname`, màu nút monitoring bằng token, tên rule có tiền tố): chấp nhận.
