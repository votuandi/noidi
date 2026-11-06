
## Codex · implement · 2026-11-06 19:03

### Các bước đã xong (số bước + file đã đổi)

Đã đánh dấu `[x]` bước **1–5** trong `docs/work/E01-US05/cooking.md`:

1. `src/features/admin/review.ts`, `review.test.ts`; `src/content/admin.ts`.
2. `src/features/admin/data.ts`.
3. `src/app/admin/lessons/system/actions.ts`, `actions.test.ts`.
4. Các component `lesson-status-badge.tsx`, `lesson-group-tabs.tsx`, `system-lesson-list.tsx`; `src/app/admin/lessons/page.tsx`.
5. Route `system/[slug]/page.tsx`, `not-found.tsx`; các component `review-form.tsx`, `status-actions.tsx`.

Bước **6** đã viết `tests/e2e/e01-us05-review-publish.spec.ts` và cập nhật `docs/context/architecture.md`. Giữ `[ ]` vì e2e cần Docker, **chưa xác minh được**.

### Lệnh xác minh

`node scripts/agents/verify.mjs`:

- **Đạt:** lint, types, test, schema, seed, skills, pipeline, build.
- Sau điều chỉnh cuối: `node scripts/agents/verify.mjs lint types build` — **đạt**.
- DB/pgTAP và Playwright e2e: **chưa xác minh được**, cần Supabase/Docker.

### Chặn

### Ghi chú cho reviewer

- Ruling: Đặt khóa `${version}-${updated_at}` trên thẻ `form`, giữ khóa component theo bài/phiên bản — đồng bộ giá trị đã lưu mà vẫn giữ thông báo thành công — cần kiểm kỹ hành vi reset form trong e2e.
- Ruling: Nút Xuất bản dùng `<button>` với `buttonBase`/`buttonTones` chung — `Button` hiện không chuyển tiếp `aria-describedby`, trong khi nút cần liên kết với danh sách blocker — phần lớp disabled cần đồng bộ nếu `Button` thay đổi.
- E2E giả định DB vừa reset theo cooking, hai bài seed đang published và chưa có checklist.
- Không cài gói, commit, push hoặc đổi nhánh.

## Điều phối viên · xác minh · 2026-11-06

- `node scripts/agents/verify.mjs`: **đạt** lint, types, test, schema, seed, skills, pipeline, build.
- `npm run db:reset` + `supabase test db`: **đạt** (00–07, gồm 24 ca của `07_lesson_review_publish`).
- Rulings của Codex (khóa form theo `version-updated_at`; nút Xuất bản dùng `<button>` để gắn `aria-describedby`): chấp nhận.
- E2E Playwright (`e01-us05-review-publish`, `e01-us08-admin`): **chưa xác minh được**. Mọi test, kể cả test cũ của E01-US08, dừng ở bước nhập mã 6 số ("Đang kiểm tra…" không kết thúc) trên dev server đang chạy sẵn ở cổng 8050 từ 17:57 (trước `next build` và `db reset`). Không có quyền dừng tiến trình đó. Cần: khởi động lại `npm run dev` rồi chạy lại `npx playwright test tests/e2e/e01-us05-review-publish.spec.ts tests/e2e/e01-us08-admin.spec.ts`.

### Kiểm tra UI

- Chưa chạy: Playwright MCP không kết nối được trong phiên này (CONNECT_TIMEOUT), và dev server đang treo ở bước đăng nhập. Kiểm tra 375/768/1280 px để reviewer/bạn làm sau khi khởi động lại dev server.
