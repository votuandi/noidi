
## Codex · implement · 2026-11-07 22:05

### Các bước đã xong (số bước + file đã đổi)

Đã đánh `[x]` **4 bước: 2, 3, 5, 6**.

- **Bước 2:** `src/content/library.ts`; `filters.ts`, `filters.test.ts`, `status.ts`, `status.test.ts` trong `src/features/library/`.
- **Bước 3:** `src/features/library/data.ts`.
- **Bước 5:** `preview.ts`, `preview.test.ts`, `components/preview-player.tsx`; trang và 404 `/lesson/[slug]`; `src/proxy.ts`.
- **Bước 6:** `src/content/admin.ts`; trang admin `lessons/system/[slug]/page.tsx`.

Đã viết mã nhưng giữ `[ ]`:

- **Bước 1:** schema, kiểu sinh lại, hai seed JSON, fixture, script/SQL seed và pgTAP.
- **Bước 4:** trang `/library`, `library-browser.tsx`, `lesson-card.tsx`, `filter-group.tsx`.
- **Bước 7:** hai spec e2e, `helpers/lessons.ts`, `docs/context/architecture.md`.

Đã cập nhật checkbox trong `cooking.md`.

### Lệnh xác minh

Chạy `node scripts/agents/verify.mjs` với `VITEST_MAX_WORKERS=1 RAYON_NUM_THREADS=2`, giới hạn 240 giây:

| Mục | Kết quả |
|---|---|
| lint, types, test | Đạt |
| schema, seed, skills, pipeline | Đạt |
| build | Chưa xác minh được: hết 240 giây, mã 124 |

Chẩn đoán build bằng webpack lỗi: `Could not parse output from TypeScript's --showConfig`.

pgTAP, e2e và đo hiệu năng **chưa xác minh được**, cần Docker/dịch vụ ngoài sandbox.

### Chặn

### Ghi chú cho reviewer

- DAL lọc `published` tường minh; tiến độ và điểm lọc theo `userId`.
- Chưa có ba số đo hiệu năng để kết luận đạt mục tiêu dưới một giây.
- Ruling: Chặn `previewLimitSeconds` tối đa 10 giây — cooking yêu cầu test `17 051 ms → 10 s`, dù công thức ghi `/ 1000` — helper sẽ không hỗ trợ preview dài hơn 10 giây.

### Kiểm tra UI

Chạy bằng Playwright (Chromium đóng gói, script ngoài repo) trên bản production :8051, đã đăng nhập. Playwright MCP không dùng được (thiếu Chrome ở /opt/google/chrome). Ảnh: `docs/work/E02-US02/screens/` (library, library-b1, library-empty, lesson, lesson-playing, lesson-404 × 375/768/1280).

| Màn hình | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| `/library` mặc định | Đạt: 1 cột, 4 nhóm chip, "2 bài", không cuộn ngang trang (chip vừa hàng nên chưa cần cuộn) | Đạt: 2 cột, chip wrap | Đạt: 3 cột, nhãn+chip cùng hàng |
| Lọc B1 | Đạt: URL `?cefr=B1`, "2 bài" | Đạt | Đạt |
| `?cefr=B2` rỗng + Xóa lọc | Đạt: "0 bài", khối rỗng đúng chữ, Xóa lọc về `/library` | Đạt | Đạt |
| `/lesson/standup-delay-b1` | Đạt: Nghe thử chạy, thanh tiến độ và 0:02 / 0:10 cập nhật, nút Bắt đầu vô hiệu | Đạt | Đạt |
| `/lesson/khong-co` | Lệch nhẹ: hiện "Không tìm thấy bài" nhưng HTTP 200 | như 375 | như 375 |

Chung: không lỗi console, không request lỗi; focus nhìn thấy (outline 3px, trắng trên chip đã chọn); chip, thẻ, nút đều cao ≥ 44 px.

Lệch:
- Thấp: `/lesson/khong-co` trả HTTP 200 thay vì 404 (có thể do Suspense/streaming; kiểm tra `notFound()` trong `src/app/(app)/lesson/[slug]/`).
- Thấp (ngoài phạm vi story): link logo "NóiĐi" ở header cao 36 px (< 44 px).
- Không kiểm tra được: trạng thái loading, lỗi tải, "chưa có bài nào" (không tái tạo được trên bản build).

## Điều phối viên · xác minh · 2026-11-07

| Lệnh | Kết quả |
| --- | --- |
| `verify.mjs lint types test schema seed skills pipeline build` | Đạt |
| `npm run db:reset` + `verify.mjs db` (pgTAP + kiểu DB) | Đạt |
| e2e `e02-us02-library.spec.ts` trên bản build (:8051) | 6/6 đạt. Trên dev server :8050 ca admin lỗi vì dev server giữ bản RSC cũ của `src/content/admin.ts` (Turbopack/WSL không nhận file đổi); bản build đúng |
| Đo 100 bài, giả lập 4G (150 ms, 1,6 Mbps), bản build | 565 / 622 / 594 ms — trung vị 594 ms < 1000 ms: **đạt** |

Sửa nhỏ của điều phối viên: ca "audio lỗi" dùng `getByRole("alert")` trùng `#__next-route-announcer__` → đổi sang `getByText(…, { exact: true })`.

Ruling của Codex (`previewLimitSeconds` chặn tối đa 10 s): chấp nhận — cooking tự mâu thuẫn, hành vi đúng AC.

Ghi chú cho reviewer: `/lesson/<slug-sai>` hiện trang "Không tìm thấy bài" nhưng HTTP 200 — `notFound()` gọi trong `Suspense` sau khi đã stream (giới hạn của Next với cacheComponents); chấp nhận.
