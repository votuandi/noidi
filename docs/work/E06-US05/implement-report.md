
---

## Báo cáo implement E06-US05 (2026-12-19)

### Các bước đã xong

- [x] **Bước 1 — Migration DB, RLS và pgTAP**: tạo `db/migrations/20261219223000_vn_error_rules_admin.sql`, cập nhật `db/tests/01_lessons.test.sql`, tạo `db/tests/18_vn_error_rule.test.sql` (18 assertions pgTAP), cập nhật `src/lib/db/types.ts`.
- [x] **Bước 2 — Logic dùng chung `src/lib/scoring/error-rules.ts`**: tạo `src/lib/scoring/error-rules.ts` và `src/lib/scoring/error-rules.test.ts` (12 tests đạt).
- [x] **Bước 3 — Bộ 22 luật khởi đầu & lệnh seed**: tạo `db/seed/vn-error-rules.json` (22 luật phủ đủ nhóm âm E06-US03), `db/scripts/seed-error-rules.mjs`, tích hợp vào `db/scripts/seed.mjs` và `package.json` (`db:seed:error-rules`), tạo `src/lib/scoring/error-rules-seed.test.ts` (3 tests đạt).
- [x] **Bước 4 — Storage `.mp3` & TTS server**: mở rộng `src/lib/storage/objects.ts` & `objects.test.ts` cho `.mp3` (`audio/mpeg`, không thêm `.wav`), tạo `src/lib/tts/error-rule-tts.ts` + `error-rule-tts.test.ts` (5 tests), tạo `src/app/api/admin/error-rules/tts/route.ts` + `route.test.ts` (4 tests).
- [x] **Bước 5 — Admin DAL, Server Actions, Nav & Copy**: tạo `src/features/admin/error-rules.ts`, `src/app/admin/error-rules/actions.ts` + `actions.test.ts` (6 tests), cập nhật `src/features/admin/nav.ts` và `src/content/admin.ts`.
- [x] **Bước 6 — Giao diện `/admin/error-rules`**: tạo `src/app/admin/error-rules/page.tsx`, `src/features/admin/components/error-rules-client.tsx`, `src/features/admin/components/error-rule-editor.tsx`, `src/features/admin/components/error-rule-tester.tsx`.
- [x] **Bước 7 — Cập nhật tài liệu kiến trúc**: cập nhật `docs/context/architecture.md`.

### Lệnh xác minh

- `node scripts/agents/verify.mjs` → `lint` ĐẠT, `types` ĐẠT, `test` ĐẠT, `schema` ĐẠT, `seed` ĐẠT, `skills` ĐẠT, `pipeline` ĐẠT; lần chạy `build` đầu dừng bởi cảnh báo một lần `SecurityFatalError` của Next.js, chạy lại `node scripts/agents/verify.mjs build` → `build` ĐẠT.
- Các lệnh cần Postgres local / Docker chưa chạy trong bước này (điều phối viên chạy ở bước tiếp theo):
  - `npm run db:reset`
  - `npm run db:types`
  - `npm run db:seed:error-rules` (chạy 2 lần để xác minh idempotent)
  - `node scripts/agents/verify.mjs db`

### Chặn

- Không có.

### Ghi chú cho reviewer

- **Ruling**: Trong `db/tests/01_lessons.test.sql` dòng 28, bổ sung cột `slug` (`'forbidden-rule'`) cho câu lệnh `INSERT` test phân quyền của người học `A` — vì cột `slug` mới có ràng buộc `NOT NULL`, nếu không truyền `slug` Postgres có thể ném `23502` trước khi kiểm tra RLS `42501` — cái giá nếu sai: bằng 0 (chỉ giữ đúng mục đích test RLS `42501` trên bảng `vn_error_rule`).
- **Ruling**: Trong `db/tests/18_vn_error_rule.test.sql`, test chặn `UPDATE`/`DELETE` của người học trên `vn_error_rule` bằng cách chạy lệnh rồi kiểm tra bản ghi vẫn nguyên vẹn dưới quyền admin (thay vì `throws_ok('42501')`) — vì trong PostgreSQL RLS, `UPDATE`/`DELETE` bị chặn bởi mệnh đề `USING` sẽ ảnh hưởng 0 dòng thay vì ném lỗi `42501` (nhất quán với `db/tests/14_ai_settings.test.sql`) — cái giá nếu sai: bằng 0, đảm bảo pgTAP khớp đúng ngữ nghĩa Postgres.
- **Ruling**: Trong `src/features/admin/components/error-rule-editor.tsx`, dùng helper thuần `mediaUrlFromPath()` để dựng URL `/media/lessons/...` thay vì import `lessonMediaUrl` từ `src/lib/storage/objects.ts` — vì `objects.ts` import module Node (`node:crypto`, `node:fs`) không thể bundle vào Client Component — cái giá nếu sai: rất thấp, định dạng URL khớp 100% với `lessonMediaUrl`.
- Lưu ý: `next build` có hiển thị khuyến nghị bảo mật của Next.js cho phiên bản `16.4.3` hiện tại (không nằm trong phạm vi E06-US05 nên không nâng cấp gói).


## Kiểm tra UI

- **Thời điểm:** 2026-12-19 (chạy với `NOIDI_TTS_FAKE=1 npm run dev` ở `http://localhost:8050`, tài khoản admin local cấp quyền qua `npm run admin:grant`).
- **Công cụ:** `noidi_playwright` MCP báo thiếu `/opt/google/chrome/chrome`, đã chạy trực tiếp `playwright` cục bộ (`node_modules/playwright` + Chromium trong `~/.cache/ms-playwright`).
- **Các vòng kiểm tra:**
  - **Vòng 1:** Phát hiện blocker `permission denied for table users` (`src/features/admin/error-rules.ts:137`) → đã sửa.
  - **Vòng 2:** Phát hiện 2 lệch trung bình (tràn ngang `<fieldset>` ở 375/1280 px; mất banner `overlaps` sau khi tạo mới do remount) và 2 lệch nhẹ (nút header wrap 2 hàng ở 1280 px; checkbox 16×16) → đã sửa cả 2 lỗi trung bình và lỗi nút header.
  - **Vòng 3 (xác nhận lại):** **ĐẠT** toàn bộ ở 375 / 768 / 1280 px.
- **Ảnh chụp màn hình:** `docs/work/E06-US05/screens/admin-error-rules-375.png`, `admin-error-rules-768.png`, `admin-error-rules-1280.png`, `admin-error-rules-editor-1280.png`, `admin-error-rules-tester-1280.png`.
- **Console / Network:** `0` uncaught page error, `0` request thất bại (`>= 400`).

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/error-rules` (Danh sách + Editor) | Đạt (`375/375 px`) | Đạt (`768/768 px`) | Đạt (`1280/1280 px`) | Không tràn ngang ở cả 3 khổ; hai nút `Thử luật` / `+ Tạo luật mới` nằm ngang 1 hàng gọn gàng ở 1280 px |
| `/admin/error-rules` (Tạo luật + Tạo audio + Cảnh báo trùng + Duyệt) | — | — | Đạt | Tạo audio 5/5 HTTP 200, `/media/lessons/error-rules/...mp3` HTTP 200 (`audio/mpeg`), Nghe lại ổn, hiện rõ banner `Đã lưu luật thành công.` và `Cảnh báo: điều kiện khớp trùng với luật khác`, đổi sang `Đã duyệt` và `Xóa luật` sạch sẽ |
| `/admin/error-rules` (Tab Thử luật) | — | — | Đạt | Mẫu thiếu `/s/` cuối `"works"` khớp đúng luật **Thiếu âm cuối /s/** |

### Chỗ lệch còn lại theo mức nghiêm trọng

- **Nghiêm trọng: 0**
- **Trung bình: 0**
- **Nhẹ: 1** (không chặn): `<label>` bọc checkbox "Chỉ khớp khi nằm trong cụm phụ âm" (input 16×16 px) có thể bổ sung `min-h-11` nếu muốn chiều cao vùng chạm đạt đúng ≥ 44 px trên di động.

### Hành trình đã kiểm tra

- [x] Menu trái có mục **Lỗi phát âm** (`/admin/error-rules`).
- [x] Danh sách hiển thị đủ **22 luật seed**, lọc `Tất cả (22)` / `Đã duyệt (22)` / `Nháp (0)` và tìm kiếm hoạt động đúng.
- [x] Tạo luật mới trùng điều kiện `/s/` cuối từ, bấm **Tạo audio cho tất cả** (5/5 HTTP 200, `/media/lessons/error-rules/...mp3` HTTP 200 `audio/mpeg`), bấm **Nghe lại**.
- [x] Lưu luật mới hiện đồng thời banner **Đã lưu luật thành công** và **Cảnh báo: điều kiện khớp trùng với luật khác**.
- [x] Đổi trạng thái sang **Đã duyệt** thành công.
- [x] Mở **Thử luật** với mẫu thiếu `/s/` ở cuối `"works"` → khớp đúng luật **Thiếu âm cuối /s/**.
- [x] Xóa luật test thành công, trả lại trạng thái DB sạch (22 luật seed).
- [x] A11y cơ bản: `html lang="vi"`, 10 phần tử tiếng Anh có `lang="en"`, 0 input thiếu label, 0 icon button thiếu `aria-label`, trạng thái đều có icon + chữ.
