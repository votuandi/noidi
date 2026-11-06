## E01-US05 · Admin: danh sách bài, duyệt và xuất bản

Story: [E01-US05](https://github.com/votuandi/noidi/blob/story/e01-us05-admin-danh-sach-bai-duyet-va-xuat-ban/docs/plan/stories/E01-US05.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e01-us05-admin-danh-sach-bai-duyet-va-xuat-ban/docs/work/E01-US05/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e01-us05-admin-danh-sach-bai-duyet-va-xuat-ban/docs/work/E01-US05/cooking.md)

### Tóm tắt

`/admin/lessons` có thêm nhóm **Trên hệ thống** (bài trong DB) với bộ lọc Nháp · Đã xuất bản · Đã gỡ. Trang `/admin/lessons/system/[slug]` hiện thông tin, transcript, lịch sử trạng thái, checklist kiểm duyệt 6 mục theo phiên bản, chỗ chọn nguồn/giấy phép, và các nút Xuất bản / Gỡ bài (có hộp xác nhận). Mọi lần ghi đi qua RPC Postgres `security definer` có kiểm `is_admin()`. Các quy tắc xuất bản nằm trong DB, không chỉ ở UI.

### Tiêu chí chấp nhận

- [x] Chỉ admin xem và đổi trạng thái; kiểm ở server: `requireAdmin` trong DAL/action, RPC trả 42501 cho người không phải admin (pgTAP `07`, `actions.test.ts`)
- [x] Nút Xuất bản chỉ bật khi đủ checklist + có nguồn và giấy phép; giấy phép NC/ND bị chặn kèm lý do: `publishBlockers` (Vitest), RPC + CHECK `lesson_published_licensed` (pgTAP)
- [x] Checklist lưu theo phiên bản: `lesson_review` PK `(lesson_id, version)`, có `stale_version` (pgTAP)
- [x] Gỡ bài: người đang học dở vẫn đọc được bài và nội dung: policy theo `lesson_progress`. Người học không tự tạo được tiến độ cho bài chưa published và không đổi được `lesson_id` (pgTAP)
- [x] Người học/anon không đọc được bài draft/archived (pgTAP `06`, `07`)
- [x] Dashboard cập nhật ngay: `revalidatePath("/admin", "layout")` (Vitest) + e2e `e01-us05-review-publish` (gỡ → số "Đã gỡ" +1 → xuất bản lại → về như cũ)

### Cách kiểm thử

```bash
npm run db:reset && npm run db:test
npm run dev
npx playwright test tests/e2e/e01-us05-review-publish.spec.ts tests/e2e/e01-us08-admin.spec.ts
# Tay: /admin/lessons → Trên hệ thống → mở standup-delay-b1 → Gỡ bài → dashboard "Đã gỡ" +1
#      → tick đủ 6 mục → Lưu checklist → Xuất bản → dashboard trở về như cũ
```

### Giao diện

Danh sách (tab nhóm + chip lọc, bảng md+ / thẻ trên mobile) và trang kiểm duyệt. **Chưa kiểm** ở 375/768/1280 px: Playwright MCP không kết nối được trong phiên chạy.

### Thay đổi dữ liệu / môi trường

- Migration: có, `20261106130000_lesson_review_publish.sql`. Thêm bảng `lesson_review` và `lesson_status_event`, 3 RPC, cho `source`/`license` để trống được, thêm 4 giấy phép NC/ND (chỉ để chặn), thêm CHECK khi published, và policy đọc bài archived cho người đang học dở. Đã sinh lại `database.types.ts`.
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- E2E: `e01-us05-review-publish` + `e01-us08-admin` đạt 5/5 sau khi khởi động lại dev server (server cũ hỏng worker sau khi `next build` chạy song song).
- Route tĩnh `system` che bài local có slug đúng bằng `system` (khó xảy ra).
- Bài seed chưa có checklist, nên muốn xuất bản lại sau khi gỡ phải tick lại đủ 6 mục (đúng như thiết kế).

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

Đạt sau 2 vòng (`story-reviewer`). Vòng 1 có 1 blocker: người học tự tạo hoặc sửa `lesson_progress` để đọc được bài archived. Đã sửa bằng policy insert chỉ cho bài published cộng trigger giữ khóa, và thêm 12 ca pgTAP. Còn mở: minor #4 (form reset khi gặp lỗi hiếm, hoãn) và 2 nit ghi chú. Chi tiết ở `docs/work/E01-US05/review.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
