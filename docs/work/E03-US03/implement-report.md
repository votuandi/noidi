
## Codex · implement · 2026-11-08 10:30

### Các bước đã xong (số bước + file đã đổi)

**1/9 bước hoàn tất.**

- Bước 1: schema, kiểu sinh tự động, hai fixture, hai bài seed và `db/seed.sql`.
- Bước 2 đang dở: `controls.ts`, `controls.test.ts`, `captions.ts`, `captions.test.ts`, player/admin `data.ts`, admin `preview.ts`.
- Đã cập nhật checkbox và ghi chú trong `docs/work/E03-US03/cooking.md`.

### Lệnh xác minh

Đã chạy `node scripts/agents/verify.mjs`:

- **Đạt:** lint, types, schema, seed, skills, pipeline.
- **Lỗi test:** `preview.test.ts:12` — `expected … to deeply equal`; kỳ vọng cũ thiếu `speaker`, `text`, `vi`, `words`.
- **Build:** chưa xác minh được; đã dừng sau thời gian dài không trả kết quả.
- DB/E2E chưa chạy.

### Chặn

Bước 2 cần cập nhật kỳ vọng trong `src/features/admin/preview.test.ts`, nhưng file này nằm ngoài “Bản đồ thay đổi” và bị cấm sửa. Đã ghi xung đột vào cooking.md; bước 2 chưa đánh dấu hoàn tất, bước 3–9 chưa thực hiện.

### Ghi chú cho reviewer

- Ruling: Đường dẫn kiểu sinh và fixture được hiểu tương đối với `packages/lesson-schema/` — đúng theo script hiện có — nếu sai sẽ đổi sai phạm vi.
- Ruling: Fixture sai dùng định dạng bản vá của bộ đọc fixture — nguyên gói bài gây lỗi đường dẫn `undefined` — nếu sai sẽ không kiểm tra tên rỗng.
- `localSegments` được bổ sung dữ liệu sớm để kiểu mới biên dịch được.

## Codex · implement · 2026-11-08 10:43

### Các bước đã xong (số bước + file đã đổi)

- Bước 2–4: logic phụ đề, luật sửa và test; `player-context.tsx`, `captions.tsx`, `lesson-player.tsx`, `src/content/player.ts`.
- Bước 5: đã viết migration, pgTAP, ghim phiên bản trong player data, progress API, `LearnerPlayer` và trang learn. Chưa xác minh DB.
- Bước 6: `transcript_edit.py`, `cli.py`, `test_lesson_transcript_edit.py`.
- Bước 7–8: admin data, preview action và test, `transcript-editor.tsx`, trang Preview/Audio.
- Bước 9: đã viết E2E, cập nhật E2E cũ và hai tài liệu architecture/design-system. Chưa xác minh E2E.

Đã cập nhật checklist trong `cooking.md`; giữ chưa đánh dấu phần DB/E2E.

### Lệnh xác minh (lint, types, test, schema, seed, skills, pipeline, build: đạt/lỗi, trích lỗi ngắn)

`node scripts/agents/verify.mjs lint types test schema seed skills pipeline`

- **Đạt:** lint, types, test, schema, seed, skills, pipeline.
- **Build:** chưa chạy, theo cooking dành cho điều phối viên.
- **DB/E2E:** chưa xác minh được trong sandbox.

### Chặn

### Ghi chú cho reviewer

- Ruling: Đặt `I.s = 740` chỉ trong fixture E2E tạm — seed có `Yesterday.e = I.s = 720`, khiến thao tác +10 ms bị chặn ngay — cái giá nếu sai: mẫu E2E khác seed 20 ms.
- Ruling: Cập nhật E2E cũ gửi `version` — hợp đồng progress mới bắt buộc trường này — cái giá nếu sai: cần chỉnh lại kỳ vọng khi hợp đồng đổi.
- Ruling: Bổ sung `annotated` và scope cho tab Audio ở bước 4 — kiểu player mới yêu cầu để kiểm tra types đạt — cái giá nếu sai: một thay đổi của bước 8 được thực hiện sớm.

Không commit, push, đổi nhánh hoặc ghi `implement-report.md`; file báo cáo có sẵn được giữ nguyên.

## Kiểm tra UI

Môi trường: prod build :8061, Chromium (Playwright thư viện; MCP trình duyệt không có Chrome nên chạy script), bài `standup-delay-b1` từ DB (phiên bản 1, payload cũ chưa có `speakers`). Không bấm Lưu. Ảnh: `docs/work/E03-US03/screens/` (`learn-*`, `preview-*`). Console: 0 lỗi/cảnh báo, 0 request thất bại ở cả 6 lượt.

| Màn hình | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| `/lesson/standup-delay-b1/learn`: CC xoay Tắt → Tiếng Anh → Song ngữ (nút và phím C), dòng "Phụ đề đang tắt…", công tắc ẩn khi Tắt | đạt | đạt | đạt |
| Tên người nói đầu lượt: "Người nói A/B" (dự phòng đúng thiết kế), 14 px, 600, `text-ink-soft` | đạt | đạt | đạt |
| Bản dịch Song ngữ: `lang="vi"` 14 px `ink-soft`; tiếng Anh 18 px (375) / 20 px (≥768) | đạt | đạt | đạt |
| Từ sáng `bg-sun/60` + `rounded-md` (computed trùng probe `bg-sun/60`), câu hiện hành `aria-current`, "Câu 2/6" | đạt | đạt | đạt |
| Nối âm · trọng âm: chú giải đúng chữ, `‿` hiện, 26 từ đậm | đạt | đạt | đạt |
| Khung cuộn `max-h-64` (256 px) / `sm:max-h-80` (320 px), tự cuộn tới câu hiện hành, không tràn ngang (overflowX = 0) | đạt | đạt | đạt |
| Vùng chạm ≥ 44 px trong player | đạt | đạt | đạt |
| Admin preview `?source=db`: banner "Bản trong DB · Đã xuất bản · phiên bản 1" | lệch nhẹ (L1) | đạt | đạt |
| Bật Sửa timestamp (aria-pressed), từ Tắt → tự chuyển Tiếng Anh, gợi ý "Chọn một từ…", "Chưa có thay đổi" | đạt | đạt | đạt |
| Chọn từ (ring-2 ring-azure), 4 nút ±10 ms đủ aria-label, Nghe từ/Nghe câu, Hủy thay đổi, Lưu | đạt | đạt | đạt |
| Cuối +10 ms → 730 ms; đầu −10 ×2 → lỗi "Từ “I” chồng lên từ trước." (`text-bad` 14 px, từ gạch chân đỏ), Lưu disabled, "1 thay đổi chưa lưu" | đạt | đạt | đạt |
| Gõ `c` vào "Chữ của câu" không đổi chế độ phụ đề; Hủy thay đổi → "Chưa có thay đổi" | đạt | đạt | đạt |
| Vùng chạm nút từ trong editor (`min-h-11 px-1`) | lệch nhẹ (L2) | lệch nhẹ (L2) | lệch nhẹ (L2) |

### Chỗ lệch

- **L1 (thấp)**: 375 px, banner `Bản trong DB · … · phiên bản 1` xuống dòng, số "1" đứng riêng. Chuỗi `copy.db(status, version)` (`src/content/player.ts` / trang preview): dùng khoảng trắng không ngắt (`phiên bản {n}`).
- **L2 (thấp)**: `src/features/player/components/captions.tsx`, nút từ ở chế độ sửa chỉ có `min-h-11` (đúng spec) nên rộng 12 đến 43 px ("I" 12×44, "to" 28×44), chiều ngang dưới 44 px. Nếu muốn chặt thì thêm `min-w-11`.
- **L3 (thấp, có từ trước story)**: 375 px, hàng Tốc độ bị cắt ở "1.1×" (cuộn ngang trong hàng). Không thuộc story này.
- **L4 (thông tin)**: logo header "NóiĐi" cao 36 px (<44), thuộc layout chung.
- Ghi chú: dấu `‿` hiển thị thấp dưới đường chữ (do font), chấp nhận được; seed chỉ có 1 chỗ `linkNext`.

Dòng `admin_user` tạm đã được xóa sau khi kiểm tra.

## Điều phối viên · xác minh · 2026-11-08

- `node scripts/agents/verify.mjs` (lint, types, test, schema, seed, skills, pipeline, build): **đạt**. `verify.mjs db` (migrate, pgTAP 10 file, types check, db test): **đạt**. Migration áp lên DB local dùng chung (chỉ thêm cột null được + hàm); `src/lib/db/types.ts` chỉ thêm `content_version`.
- E2E trên prod build :8061: `e03-us03-captions` 4/4, `e03-us04-player` + `-perf` đạt.
- Sửa sau xác minh: nhãn `Chữ của câu`/`Chữ của từ` dùng `htmlFor` (label bọc ô làm tên truy cập kèm giá trị ô); L1 khoảng trắng không ngắt trong "phiên bản N"; L2 nút từ thêm `min-w-11`.
- Ca đồng bộ: Chrome headless đôi khi nhảy `currentTime` ~300 ms trong một khung hình (đo: gap khung 16,7 ms, `currentTime` 1716 → 2016 ms ở 1.25×) — đồng hồ audio, không phải UI trễ; test chỉ tính lệch khi từ sáng sai so với cả `currentTime` khung này và khung trước. Safari: chưa kiểm tay (cần máy Mac/iOS).
- Có sẵn trên `main`, không thuộc story: `e02-us02-library.spec.ts:61` còn chờ nút "Bắt đầu" bị tắt (E03-US04 đã bật) → fail.
- Ruling của Codex về fixture e2e (`I.s = 740` trong bài tạm): chấp nhận — seed có `Yesterday.e = I.s` nên +10 ms trên seed bị chặn đúng luật.
