## E07-US04 · Quyền riêng tư bản ghi và xóa dữ liệu

Story: [E07-US04](https://github.com/votuandi/noidi/blob/story/e07-us04-quyen-rieng-tu-ban-ghi-va-xoa-du-lieu/docs/plan/stories/E07-US04.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e07-us04-quyen-rieng-tu-ban-ghi-va-xoa-du-lieu/docs/work/E07-US04/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e07-us04-quyen-rieng-tu-ban-ghi-va-xoa-du-lieu/docs/work/E07-US04/cooking.md)

### Tóm tắt

Hoàn thiện quyền riêng tư bản ghi giọng nói và quyền kiểm soát dữ liệu cá nhân cho người học: chọn thời hạn lưu bản ghi (7 / 30 / 90 ngày hoặc không lưu, mặc định 30 ngày) ngay lần đầu ghi âm và trong **Cài đặt → Dữ liệu**, xóa toàn bộ bản ghi, tải về toàn bộ dữ liệu dạng `.zip` (`data.json` + các file `.wav` còn lưu), và xóa vĩnh viễn tài khoản cùng mọi file trong kho `recordings/<user_id>/`. Bổ sung cron job hằng ngày dọn bản ghi quá hạn (`/api/cron/cleanup-recordings`, bảo vệ fail-closed bằng `CRON_SECRET`), thẻ theo dõi job trên `/admin/dashboard`, và trang chính sách riêng tư `/privacy`.

### Tiêu chí chấp nhận

- [x] AC 1 — Mặc định 30 ngày; chọn "không lưu" chỉ chấm phát âm và giữ điểm số, không ghi file vào `recordings`; hộp chọn lần đầu ghi âm trong `ShadowingStep` và đổi thời hạn tại `/settings` (`recording-retention/route.test.ts`, `shadowing-step.test.tsx`, `22_recording_privacy_cleanup.test.sql`).
- [x] AC 2 — Job hằng ngày `/api/cron/cleanup-recordings` (`vercel.json` `0 19 * * *`), bảo vệ `CRON_SECRET` fail-closed, chạy bằng `system()`, ghi nhật ký tổng hợp vào `recording_cleanup_run` (RLS chỉ admin SELECT), hiển thị trên `/admin/dashboard` (`cleanup.test.ts`, `cleanup-recordings/route.test.ts`, `22_recording_privacy_cleanup.test.sql`).
- [x] AC 3 — Xóa tài khoản xóa mọi file `recordings/<user_id>/` qua `deleteObject` (kết hợp DB + `listObjects`) và xóa dòng `auth.users` (cascade mọi bảng người dùng và phiên), xóa cookie phiên (`account/delete/route.test.ts`, `22_recording_privacy_cleanup.test.sql`).
- [x] AC 4 — Tải về dữ liệu dạng `.zip` (`GET /api/account/export`) chứa `data.json` và các file `.wav` còn lưu bằng ZIP builder thuần Node (`zip.test.ts`, `account/export/route.test.ts`).
- [x] AC 5 — Trang `/privacy` công khai, nêu rõ Azure Speech Services, LLM (Anthropic/OpenAI/Gemini), Free Dictionary/OpenAI, PostHog EU/Sentry và quyền theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 & NĐ 356/2025 (thay NĐ 13/2023); gắn link từ Footer, `/settings` và hộp chọn lần đầu ghi âm.

### Cách kiểm thử

```bash
npm run db:migrate
node scripts/agents/verify.mjs
node scripts/agents/verify.mjs db
```

### Giao diện

Đã kiểm tra bằng Playwright Chromium ở 375 / 768 / 1280 px trên `/privacy`, `/settings`, `/admin/dashboard`: không tràn ngang, 0 lỗi console/pageerror, tuân thủ hệ token design system NóiĐi.

### Thay đổi dữ liệu / môi trường

- Migration: `db/migrations/20261226130000_recording_privacy_cleanup.sql` (`profile.recording_consent_at`, bảng `recording_cleanup_run` + RLS, cập nhật `src/lib/db/types.ts`).
- Biến môi trường mới: `CRON_SECRET` (đã thêm vào `.env.example`, chỉ server đọc).

### Rủi ro và việc còn lại

- `s3ListObjects` mới kiểm với server giả; khi bật R2 staging cần kiểm tra thực tế một lượt dọn/xóa tài khoản trên staging.
- `/privacy` trích dẫn khung pháp lý Việt Nam mới nhất (Luật 91/2025/QH15, NĐ 356/2025); nên duyệt lại câu chữ pháp lý trước khi mở beta rộng rãi.

### Trước khi merge

- [x] Đã kiểm tra UI trên bản build production (375 / 768 / 1280 px, xác minh kích thước PNG thực tế)
- [x] Review đạt (PR đã bỏ nháp) — vòng 2 `approved`
- [x] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`verdict: approved` (vòng 2 — đã sửa toàn bộ 4 major, 4 minor và 2 nit từ vòng 1; chỉ còn minor #8, #10, #14 hoãn ngoài phạm vi). Xem [review.md](https://github.com/votuandi/noidi/blob/story/e07-us04-quyen-rieng-tu-ban-ghi-va-xoa-du-lieu/docs/work/E07-US04/review.md).
