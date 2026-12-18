## Lượt implement · 2026-12-18

### Các bước đã xong

- [x] Bước 1 — Migration DB (`db/migrations/20261218213000_ai_settings.sql`), pgTAP (`db/tests/14_ai_settings.test.sql`, 21 assertions), sinh lại `src/lib/db/types.ts` qua `npm run db:types`.
- [x] Bước 2 — Mở rộng `src/lib/llm/providers.ts` (`DEFAULT_CONTENT_MODELS`, `SUGGESTED_*_MODELS`, `listAvailableAiProviders`), `src/features/tests/summary.ts` (override `provider`/`model`, trả `errorKind` + `latencyMs`), `src/features/tests/summary-benchmark.ts` (nhận `provider`/`model`/`concurrency`/`onCaseDone`, giữ đúng thứ tự `results`) và cập nhật 3 file test tương ứng.
- [x] Bước 3 — Tạo DAL `src/features/admin/ai-settings.ts` và unit test `src/features/admin/ai-settings.test.ts`.
- [x] Bước 4 — Tích hợp `getActiveSummaryLlmConfig()` + `recordSummaryGradeLog()` vào `src/app/api/summary-grade/route.ts`, `getActiveSummaryLlmConfig()` vào `src/app/api/admin/summary-grade/route.ts`, `applyContentAiDefaults()` vào `src/features/admin/data.ts`, cập nhật `route.test.ts`.
- [x] Bước 5 — Tạo `src/app/api/admin/ai-settings/benchmark/route.ts` (`POST` chạy nền qua `after()`, `GET` polling) + `route.test.ts`, và Server Actions `src/app/admin/settings/ai/actions.ts` (`saveContentAiSettingsAction`, `activateSummaryModelAction`) + `actions.test.ts`.
- [x] Bước 6 — Cập nhật `src/content/admin.ts` và `src/features/admin/nav.ts` (mục **Cài đặt AI** `/admin/settings/ai`), tạo `src/app/admin/settings/ai/page.tsx` và `src/features/admin/components/ai-settings-client.tsx`.
- [x] Bước 7 — Cập nhật `docs/context/architecture.md`.

### Lệnh xác minh

- `npm run db:reset && npm run db:test && npm run db:types`: ĐẠT (15 file pgTAP xanh, gồm `14_ai_settings.test.sql` 21/21; đã sinh lại `src/lib/db/types.ts`).
- `node scripts/agents/verify.mjs`: ĐẠT (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`).
- `node scripts/agents/verify.mjs build`: ĐẠT (lần đầu gặp thông báo khuyến nghị nâng cấp bảo mật `SecurityFatalError` một lần của Next.js; chạy lại đạt 0).

### Ruling

- Ruling: Tách logic thuần `computeActivateBlockReason` trong `src/features/admin/components/ai-settings-client.tsx` (và chỉ dùng `import type` từ `../ai-settings`) thay vì import runtime `getActivateBlockReason` từ `ai-settings.ts` — lý do: `ai-settings.ts` import `requireAdmin` (`server-only`) và `pg`, nên import runtime vào `"use client"` sẽ lỗi build Next.js, trong khi không được tạo file ngoài Bản đồ thay đổi — cái giá nếu sai: phải giữ đồng bộ điều kiện khóa nút trên client với `getActivateBlockReason` (tuy nhiên `activateSummaryModelAction` vẫn kiểm tra độc lập ở server từ DB).
- Ruling: Trong `getAiSettingsPageData`, đọc 4 bảng cài đặt AI qua `withUser(user, ...)` (giữ nguyên RLS `is_admin()`) rồi tra `email` theo danh sách `userIds` bằng một truy vấn `system()` vào `auth.users` — lý do: role `noidi_app` không có quyền SELECT trực tiếp trên `auth.users`, và không được sửa quyền schema `auth` — cái giá nếu sai: thêm 1 truy vấn nhẹ theo mảng UUID khi có lịch sử (bọc `try/catch` nên không chặn trang nếu lỗi).

### Chặn

*(Không bị chặn.)*

### Ghi chú cho reviewer

- Docker/Postgres local đã chạy sẵn nên Bước 1 đã áp migration, chạy toàn bộ 15 file pgTAP (`14_ai_settings.test.sql` đạt 21/21) và sinh tự động `src/lib/db/types.ts`.
- Lần build đầu Next.js 16.4 in cảnh báo bảo mật phiên bản Next.js (`next upgrade --agent=security`); implementer không nâng cấp gói theo quy tắc không cài gói mới, chạy lại `node scripts/agents/verify.mjs build` đã xanh hoàn toàn.

## Kiểm tra UI · 2026-12-18

- **Route & môi trường:** `/admin/settings/ai` (và mục menu trái **Cài đặt AI**) trên `NOIDI_LLM_FAKE=1 npm run dev` (`http://localhost:8050`), đăng nhập admin qua luồng `/login` + Mailpit (`/auth/confirm`) và cấp quyền `public.admin_user` trên DB local.
- **Công cụ:** Playwright Chromium (`node_modules/playwright`, do `noidi_playwright` MCP tìm `/opt/google/chrome/chrome` chưa cài trên máy).
- **Ảnh chụp:**
  - `docs/work/E04-US06/screens/admin-settings-ai-1280.png`
  - `docs/work/E04-US06/screens/admin-settings-ai-768.png`
  - `docs/work/E04-US06/screens/admin-settings-ai-375.png`

### Kết quả kiểm tra

| Hạng mục | Kết quả | Ghi chú |
| --- | --- | --- |
| Menu trái **Cài đặt AI** | ĐẠT | Hiển thị đúng vị trí, có icon `SlidersHorizontal`, trạng thái active `aria-current="page"`. |
| Bố cục & responsive (375 / 768 / 1280 px) | ĐẠT | `scrollWidth === innerWidth` ở cả 3 kích thước (không tràn ngang); 375 px 1 cột + nút full-width + bảng cuộn ngang trong `overflow-x-auto`; 768 px 2–3 cột; 1280 px 3–4 cột đúng UI spec. |
| Chữ tiếng Việt & copy | ĐẠT | Khớp đầy đủ copy mục 6 `cooking.md` (thống kê 7 ngày + chú thích không lưu bài viết người học, Sinh nội dung, Chấm tóm tắt, lý do khóa nút, lịch sử). |
| A11y (label, vùng chạm, focus, bảng) | ĐẠT | 0 input/select thiếu `<label htmlFor>`; 0 nút/link/input nhỏ hơn 44 px ở cả 3 kích thước; `focus-visible` hiển thị viền `3px solid rgb(255, 122, 26)` (`tangerine`); bảng có `<caption>` và 8 `<th scope="col">`; badge đạt/chưa đạt luôn có icon + chữ. |
| Luồng chính (`fake` provider) | ĐẠT | Thống kê 7 ngày hiển thị đúng; lưu **Sinh nội dung** (`fake`, effort `high`) báo `Đã lưu cài đặt sinh nội dung.`; ban đầu nút **Dùng model này** bị khóa kèm lý do `Chạy bộ kiểm thử cho model này trước khi bật.`; bấm **Chạy bộ kiểm thử** hoàn tất 20/20 bài × 3 lần (`Đạt ngưỡng`, 4 thẻ chỉ số, bảng 20 dòng); bấm **Dùng model này** báo `Đã đổi model chấm tóm tắt.`; **Lịch sử đổi model chấm** và **Lịch sử chạy bộ kiểm thử** cập nhật đầy đủ. |
| Network & Console | LƯU Ý | 0 lỗi network (HTTP ≥ 400); có 1 cảnh báo `pg` DeprecationWarning từ server forward lên console dev (chi tiết bên dưới). |

### Chỗ lệch theo mức nghiêm trọng

- **Chặn (0):** Không có.
- **Nên sửa (1):**
  - `src/features/admin/ai-settings.ts` (`getAiSettingsPageData`): console dev báo `DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0` do gọi `Promise.all` với 4 truy vấn song song trên cùng một `pg.Client` trong `withUser()`. Nên chuyển sang `await` tuần tự trên cùng transaction client để sạch console và tương thích `pg@9`.
- **Nhẹ (1):**
  - `src/features/admin/components/ai-settings-client.tsx` (bảng 20 bài ở 375 px): `<caption>` (`Kết quả chi tiết 20 bài mẫu × 3 lần chấm`) nằm bên trong `table.min-w-[640px]` nên bị cắt chữ ở mép phải khung nhìn 375 px cho đến khi cuộn bảng sang phải.
