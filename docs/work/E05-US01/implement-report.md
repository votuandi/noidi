
## Codex · implement · 2026-11-08 10:29

### Các bước đã xong (số bước + file đã đổi)

Đã đánh `[x]` bước **1, 2, 3, 4, 6**:

- 1: `mic-check.ts`, `mic-check.test.ts`.
- 2: `src/content/shadowing.ts`.
- 3: `use-mic-check.ts`.
- 4: `mic-check-panel.tsx`, `shadowing-step.tsx`.
- 6: `tests/e2e/e05-us01-mic-check.spec.ts`, `docs/context/architecture.md`.

Các file tính năng nằm trong `src/features/shadowing/`. Đã cập nhật checklist và ghi chú trong `cooking.md`.

Bước **5** đã sửa hai trang learn/preview, chưa đánh `[x]` vì build chưa xác minh được.

### Lệnh xác minh

Chạy qua `node scripts/agents/verify.mjs`:

- **Đạt:** lint, types, test, schema, seed, skills.
- **Pipeline:** không chạy được — `chưa có pipeline/.venv`.
- **Build:** chưa xác minh được — lần chạy cuối hết hạn 120 giây, mã `124`.
- **E2E:** đã viết đủ 6 ca; chưa chạy, dành cho điều phối viên theo cooking.

### Chặn

### Ghi chú cho reviewer

- Cần xác minh build và chạy e2e với DB/Mailpit.
- Ruling: Hoàn thiện bước 6 sau khi thử kiểm tra bước 5 — build không trả kết quả trong sandbox, e2e/tài liệu không phụ thuộc kết quả build — cần điều phối viên xác minh build trước khi duyệt.
- Giữ nguyên `playwright.e05tmp.config.ts` ngoài phạm vi.
- Không cài gói, commit, push hoặc đổi nhánh.

## Điều phối viên · xác minh · 2026-11-08

- `node scripts/agents/verify.mjs` (lint, types, test, schema, seed, skills, pipeline, build): đạt; bước 5 đã xác minh build. Pipeline cần `uv sync` trong worktree mới.
- E2E `tests/e2e/e05-us01-mic-check.spec.ts` trên prod build cổng 8071 (micro giả Chrome): 6/6 đạt. Hồi quy `e03-us04-player.spec.ts`: 3/3 đạt (cần `STORAGE_DIR` trỏ tới kho có audio).
- Sửa sau xác minh (điều phối viên tự sửa, nhỏ):
  - Ruling: so thiết bị theo **tên** (`kind:label`) thay vì `deviceId` — Chrome hồ sơ tạm và Safari đổi `deviceId` mỗi lần tải trang nên kết quả không bao giờ được nhớ sau khi tải lại (e2e ca 1 và 3 đỏ). Chưa có quyền (tên bị ẩn) → giữ kết quả; đổi thiết bị khi trang đang mở vẫn bắt qua `devicechange`. Cái giá: hai thiết bị cùng tên đổi cho nhau thì không phát hiện; tải lại trang khi quyền không được lưu mà đã đổi tai nghe thì vẫn hiện kết quả cũ.
  - Bỏ trường `counts` khỏi `DeviceSnapshot` (không còn dùng).
  - Sắp xếp import ở hai trang, chuyển dòng kiến trúc về đúng chỗ.

## Kiểm tra UI

Playwright (prod build 8071, micro giả), khối Shadowing ở `/lesson/standup-delay-b1/learn`; ảnh ở `docs/work/E05-US01/screens/` (không commit):

| Trạng thái | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| Chưa kiểm tra | đạt | đạt | đạt |
| Đang kiểm tra (đọc câu) | đạt | đạt | đạt |
| Kết quả | đạt (micro giả của Chrome tự phát bíp → "Đang dùng loa" + 3 chế độ khóa, đúng logic) | đạt | đạt |
| Từ chối quyền | đạt | — | — |

- Không cuộn ngang ở cả 3 độ rộng; mọi nút ≥ 44 px; không có lỗi console.
- Danh sách chế độ 1 cột ở 375, 2 cột từ 640.
