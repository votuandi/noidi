
## Báo cáo thực hiện · 2026-12-26

### Các bước đã xong (1–8)
- **1 — DB:** migration `20261226130000_recording_privacy_cleanup.sql`, pgTAP `22_…` (24 assertion), sinh lại `src/lib/db/types.ts`.
- **2 — Storage:** `s3GetObjectBytes`, `s3ListObjects` (ký SigV4 có query), `readObjectBytes`, `listObjects`; sửa `s3.mjs`, `s3.d.ts`, `objects.ts` và test.
- **3 — Core:** `src/lib/privacy/{zip,retention,cleanup,export,account,batch}.ts` và test.
- **4, 5 — API:** `settings/recording-retention`, `account/{recordings/delete,export,delete}`, `cron/cleanup-recordings` và test; `src/lib/http/same-origin.ts`; `vercel.json`; `.env.example` (`CRON_SECRET`).
- **6 — `/privacy`:** `src/content/privacy.ts`, `src/app/privacy/page.tsx`, link ở `footer.tsx`.
- **7 — UI người học:** `data-privacy-card.tsx`, `recording-consent-card.tsx`, `src/features/privacy/{retention-options.tsx,client.ts}`; nối dữ liệu qua `player/data.ts` → `learn/page.tsx` → `lesson-flow.tsx` → `shadowing-step.tsx`; `/settings`.
- **8 — Admin:** `getAdminRecordingCleanupStatus()`, copy, section trên `/admin/dashboard`.

### Xác minh
- `node scripts/agents/verify.mjs lint types test schema` — ĐẠT. `verify.mjs build` — ĐẠT.
- `reset` + pgTAP (23/23 file) + `verify.mjs db` — ĐẠT, chạy trên database tạm `noidi_e07us04` (đã xóa).
- Bản build production ở cổng 8051 với database tạm: 21/21 kiểm tra HTTP đạt (consent, đổi thời hạn, cron, export, xóa bản ghi, xóa tài khoản, không ảnh hưởng người khác).

### Chưa xác minh
- **DB dev chưa áp migration:** chạy `npm run db:migrate` (giữ dữ liệu) hoặc `npm run db:reset`. Chưa áp thì `/settings` và trang học sẽ lỗi.
- Chưa xem giao diện bằng trình duyệt ở 375/768/1280 px; thao tác bấm trong thẻ Dữ liệu và hộp chọn lần đầu ghi âm chưa có test tương tác.
- `s3ListObjects` mới chạy với server giả, chưa thử với R2 thật (server giả không kiểm chữ ký).
- Export có thể tới khoảng 50 MB; chưa thử giới hạn kích thước response trên Vercel.

### Ruling
- **Ruling: trang `/privacy` dẫn Luật 91/2025/QH15 và NĐ 356/2025, chỉ nhắc NĐ 13/2023 là văn bản đã bị thay** — NĐ 13 hết hiệu lực từ 01/01/2026 — sai thì phải sửa một đoạn copy. Nguồn là trang tổng hợp luật, cần người có chuyên môn duyệt.
- **Ruling: bấm bắt đầu luyện khi chưa xác nhận thì đưa tới hộp chọn, không vào phiên ghi** — không lưu giọng nói trước khi người học chọn — thêm một lần bấm ở lần đầu.
- **Ruling: export dùng `speech_usage_log` thay `vocab_lookup`** — không có bảng `vocab_lookup` theo người dùng (chỉ có `vocab_lookup_quota`, bộ đếm tạm mà `noidi_app` không đọc được) — thiếu bộ đếm tạm trong file tải về.
- **Ruling: export bỏ `admin_note`, `reviewed_by` của `score_report`** — ghi chú nội bộ và danh tính admin — người học không thấy ghi chú xử lý.
- **Ruling: xóa toàn bộ bản ghi chỉ clear các `audio_path` vừa xóa file** — tránh mất dấu bản ghi được lưu xen giữa — bản ghi xen giữa còn lại tới lần xóa sau.
- **Ruling: `error_message` và `errors` của cron chỉ chứa số file và mã lỗi** — message của `fs` có đường dẫn chứa `user_id` — khó tra đúng file lỗi hơn.
- **Ruling: link neo ở Footer đổi thành `/#…`** — Footer nay dùng cả ở `/privacy` — không đổi hành vi trên trang chủ.

### Ghi chú cho reviewer
- `/login?deleted=1` chưa hiện thông báo "đã xóa tài khoản" (trang đăng nhập ngoài bản đồ thay đổi).
- `auth.email_tokens` lưu email, không cascade theo `auth.users`; dòng cũ hơn 1 ngày chỉ bị xóa khi có người yêu cầu thư đăng nhập. Không xóa kèm vì bảng này còn dùng để giới hạn gửi thư.

### Chặn
- Không có.


## Kiểm tra UI · 2026-12-26

Kiểm tra trực quan và tự động bằng Playwright Chromium trên bản production (`next start -p 8050`) ở 3 kích thước **375 px**, **768 px**, **1280 px** (ảnh chụp lưu tại `docs/work/E07-US04/screens/`):

| Màn hình | 375 px | 768 px | 1280 px | Console / Page errors | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| `/privacy` | Đạt (0 tràn ngang) | Đạt | Đạt | 0 | Đủ 4 mục, nêu rõ Azure/LLM/PostHog/Sentry và Luật 91/2025 + NĐ 356/2025; Footer có link "Chính sách riêng tư" |
| `/settings` | Đạt (0 tràn ngang) | Đạt | Đạt | 0 | Thẻ "Dữ liệu & quyền riêng tư" đồng nhất hệ token `mist`/`ink`/`azure`/`bad`, nút xóa bản ghi disable khi chưa có file |
| `/admin/dashboard` | Đạt (0 tràn ngang) | Đạt | Đạt | 0 | Khối "Quyền riêng tư & dọn bản ghi" hiển thị 3 ô: Lần chạy gần nhất, Số file đã xóa, Trạng thái (kèm icon) |

## Sửa theo review vòng 1 · 2026-12-26

| # | Đã sửa |
| --- | --- |
| 1 | `account.ts`: sau khi xóa `auth.users` thì liệt kê lại và xóa file sót; lỗi chỉ `console.error` số file + mã lỗi, không làm hỏng việc xóa tài khoản. Có test file xuất hiện giữa hai lần liệt kê. |
| 2 | `data-privacy-card.tsx`: bỏ `deletedAll`, số đếm lấy từ props; `days` đồng bộ khi props đổi; `router.refresh()` sau khi lưu/xóa và khi thẻ hiện lại; rời trang thì đóng bước xác nhận. Test: `tests/e2e/e07-us04-privacy.spec.ts`. |
| 3 | `zip.ts` → `createZipStream`, `export.ts` đọc từng WAV khi tới lượt, route trả `ReadableStream`. |
| 5, 6 | Đếm mọi dòng có `audio_path`; đổi thời hạn không gia hạn bản ghi đã hết hạn. |
| 7 | Cron xóa `auth.email_tokens` cũ hơn 1 ngày; lỗi bước này không chặn việc xóa bản ghi. |
| 9 | `recording-cleanup.ts`: `running` quá 10 phút hiển thị là lỗi, kèm lý do. |
| 11, 12 | Link Footer cao tối thiểu 44 px; nút ở `/privacy` là "Về trang chủ". |

Chưa làm (giao điều phối viên): #4, #8, #10.

### Xác minh
- `verify.mjs lint types test schema build` — ĐẠT; `verify.mjs db` — ĐẠT (database tạm).
- Playwright trên bản build ở cổng 8051, database tạm: 2/2 đạt, gồm tình huống rời trang → có bản ghi mới + đổi thời hạn → Back.
- Export 27 MB trên bản build: `Transfer-Encoding: chunked`, giải nén đạt CRC. **Chưa thử trên Vercel preview.**

### Ruling
- **Ruling: test tương tác viết bằng Playwright, không phải vitest** — repo không có jsdom/testing-library và cooking cấm thêm thư viện — test này không nằm trong `npm run check`, phải chạy riêng (`npm run e2e`, cần `STORAGE_DRIVER=local`).
- **Ruling: `data.json` nằm cuối ZIP; bản ghi đọc lỗi được đếm ở `recordings.failed`** — header đã gửi nên không trả 500 được nữa — người học có thể nhận ZIP thiếu bản ghi, xem số đếm mới biết.


## Kiểm tra UI (đã chụp lại đúng viewport thật) · 2026-12-26

Kiểm tra lại bằng Playwright Chromium với `browser.newContext({ viewport })` thật ở **375 px**, **768 px**, **1280 px** (đã xác minh `window.innerWidth` và kích thước PNG thực tế bằng `file docs/work/E07-US04/screens/*.png`):

| Màn hình | 375 px | 768 px | 1280 px | Console / Page errors | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| `/privacy` | Đạt (`375×2654`, 0 tràn ngang) | Đạt (`768×1846`) | Đạt (`1280×1690`) | 0 | Nút "Về trang chủ", đủ 4 mục, Footer link `min-h-11` |
| `/settings` | Đạt (`375×2051`, 0 tràn ngang) | Đạt (`768×1976`) | Đạt (`1280×1976`) | 0 | Đã kiểm cả trạng thái có 1 bản ghi (`Xóa toàn bộ bản ghi` bật) và ảnh `settings-delete-confirm-375.png` mở form xác nhận xóa tài khoản |
| `/admin/dashboard` | Đạt (`375×2520`, 0 tràn ngang) | Đạt (`768×1522`) | Đạt (`1280×1421`) | 0 | Đã kiểm cả trạng thái "Chưa chạy" lẫn trạng thái `Thành công` (4 file đã xóa) |
| `/lesson/repeat-on-call-b1/learn` (Shadowing) | Đạt (`375×...`, 0 tràn ngang) | Đạt (`768×...`) | Đạt (`1280×...`) | 0 | Hiển thị thẻ "Lưu bản ghi để so sánh tiến bộ" với 4 lựa chọn và link `/privacy` |
