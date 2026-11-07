
## Codex · implement · 2026-11-06 20:58

### Các bước đã xong (số bước + file đã đổi)

Đã đánh `[x]` bước **1–11** trong [cooking.md](/D:/Workspace/Projects/noi-di/docs/work/E01-US02/cooking.md).

- **1–7:** danh mục/hằng số, các module `tts*`, `audio*`, `ffmpeg.py`, `runs.py`, `cli.py` và 5 file pytest.
- **8–10:** kiểu và lịch sử pipeline, `audio-state*`, `audio-files*`, route phát file, actions/tests, `content-dir.ts`, `data.ts`.
- **11:** nội dung tiếng Việt, điều hướng/badge/lịch sử, các panel Audio và hai trang script/audio.
- **12:** đã viết e2e, sửa CI, `.gitignore`, `.env.example`, `architecture.md`; **chưa đánh `[x]`** vì e2e cần Supabase/dev server.

Không cài gói, commit, push hoặc đổi nhánh.

### Lệnh xác minh

`node scripts/agents/verify.mjs` — **đạt cả 8 mục**: lint, types, test, schema, seed, skills, pipeline, build.

- Pipeline với `NOIDI_REQUIRE_FFMPEG=1`: **đạt**.
- `git -c safe.directory=* diff --check`: **đạt**.
- E2e, UI 375/768/1280 và Azure thật: **chưa xác minh được**.

### Chặn

### Ghi chú cho reviewer

- Ruling: Thêm kiểm tra `kind` tại consumer script ngay bước 8 — giữ TypeScript hợp lệ khi chuyển sang union — nếu sai, cần điều chỉnh thứ tự tích hợp.
- Ruling: Số đo không có phần thập phân được ghi thành số nguyên — tránh hash Python/JavaScript lệch vì `-16.0`/`-16` — nếu sai, trạng thái duyệt có thể bị nhận nhầm.
- Ruling: Route dùng `requireAdmin` và chuyển lỗi cổng thành 404 — `adminGateRedirect` không được export từ module phiên đã biết — nếu sai, cần chỉnh cách gọi cổng; lỗi xác thực hiện cũng trả 404.
- Ruling: Dùng `Link` với lớp token ngay trong trang — module nút không export `ButtonLink` — nếu sai, cần thay bằng component dùng chung đúng vị trí.
- `runs.test.ts` và `types.test.ts` được sửa theo chỉ dẫn trực tiếp tại bước 8, dù bảng thay đổi bỏ sót hai file này.

## Điều phối viên · xác minh · 2026-11-06

- `node scripts/agents/verify.mjs`: đạt 8/8 (lint, types, test, schema, seed, skills, pipeline, build).
- Ruling route phát file: không chấp nhận bắt lỗi `redirect` của `requireAdmin`; đã đổi sang `adminGateRedirect(await getCurrentUser(), "/admin")` (hàm export ở `src/lib/auth/current-user.ts`) và import alias `@/`. Lint + types đạt lại.
- Các Ruling khác: chấp nhận.

### Kiểm tra UI

Chưa xác minh: bạn chọn bỏ qua e2e (`tests/e2e/e01-us02-audio.spec.ts`) và ui-verifier ở phiên này (cần Supabase local + dev server với `NOIDI_ADMIN_PIPELINE=1`, `NOIDI_TTS_FAKE=1`). Azure thật chưa chạy (chưa có khóa).

## Điều phối viên · e2e + UI · 2026-11-07

Môi trường: WSL2 (Ubuntu), Supabase local, `next dev` với `NOIDI_ADMIN_PIPELINE=1`, `NOIDI_TTS_FAKE=1`, ffmpeg 8.0.1, uv 0.13.7.

- **e2e `tests/e2e/e01-us02-audio.spec.ts`: đạt 2/2.** Ca chính (cờ bật) đạt trong 14,5 s; ca "cờ tắt ẩn nút tạo audio" đạt khi chạy với `NOIDI_ADMIN_PIPELINE=0`.
- **Sửa 1 — test** (`e01-us02-audio.spec.ts:25-26`): `getByLabel("Nhà cung cấp TTS", { exact: true })` không bao giờ khớp vì nhãn bọc `<select>` nên Playwright cộng cả chữ `<option>` vào nhãn (đã kiểm bằng trang tối giản: exact → 0, không exact → 1). Đổi sang `getByRole("combobox", { name, exact: true })`. Tên accessible của ô đúng, UI không sai.
- **Sửa 2 — app** (`src/components/ui/button.tsx`): `Button` không chuyển tiếp `aria-label`, nên hai nút nghe thử đều tên "Nghe thử" (không phân biệt người nói; TypeScript không bắt vì thuộc tính có gạch ngang). Thêm prop `"aria-label"`. Không có `Button` nào khác truyền `aria-*`.
- `verify.mjs lint types test`: đạt sau khi sửa.
- pytest (WSL): 260 đạt.
- Ghi chú môi trường: Supabase local giới hạn `email_sent = 2`/giờ; chạy e2e nhiều lần phải `docker restart supabase_auth_noi-di`.

### Kiểm tra UI

ui-verifier: **đạt** ở 375/768/1280 px, không có phát hiện major trở lên, console sạch. Chi tiết: [`ui-check.md`](ui-check.md). Azure thật vẫn chưa chạy (chưa có khóa).
