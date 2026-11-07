
## Codex · implement · 2026-11-07 15:21

### Các bước đã xong (số bước + file đã đổi)

Đã hoàn tất và đánh `[x]` cả 7 bước:

1. `env.py`, `paths.py`, `models.py`, `text.py`.
2. `phones.py`, `align.py`.
3. `azure_provider.py`.
4. `oss_provider.py`.
5. `audio.py`, `labels.py`, `.gitignore`.
6. `metrics.py`, `report.py`.
7. `cli.py`, `README.md`.

Các file Python thuộc `spikes/pronunciation/src/noidi_spike/`. Thêm 10 file `tests/test_*.py` tương ứng; cập nhật checklist trong `cooking.md`.

### Lệnh xác minh

- Pytest spike: **đạt, 23 test**, khoảng 1,4 giây, offline.
- `verify.mjs lint types test`: **types/test đạt**; lint lỗi tại Torch `.venv/.../code.js:631`: `Unexpected aliasing of 'this'`.
- ESLint bỏ qua `spikes/pronunciation/.venv/**`: **đạt**, 6 cảnh báo.
- `verify.mjs schema seed skills pipeline build`: **schema/seed/skills/pipeline đạt**.
- Build: **chưa xác minh được**; không trả kết quả sau nhiều lượt chờ, đã ngắt, mã 130.
- `git diff --check`: **đạt**.

### Chặn

### Ghi chú cho reviewer

- Chưa xác minh Azure/model thật; test dùng fixture, token dựng tay và provider giả.
- Quét ngưỡng chấm lại từ `raw`, giữ luật loại lỗi Azure và phụ âm cuối OSS.
- Ruling: chỉ nạp model từ cache local — môi trường offline và model đã chuẩn bị — nếu cache thiếu, OSS báo lỗi thay vì tải model.
- Không sửa cấu hình lint ngoài phạm vi. Không cài gói, commit, push hay đổi nhánh.

## Điều phối viên · xác minh · 2026-11-07

- Ruling của Codex (chỉ nạp model từ cache local): chấp nhận — model đã tải sẵn; thiếu cache thì OSS báo lỗi rõ.
- Sửa: `eslint.config.mjs` bỏ qua `spikes/**` (ESLint quét vào `.venv` của torch).
- Sửa: OSS chỉ dùng cách đọc CMUdict đầu tiên → dạng đọc nhẹ hợp lệ (`to` /tə/) bị báo sai, làm tăng báo nhầm không công bằng. Thêm `pronunciation_variants()` + `_best_reference()` (chọn biến thể khớp nhất, một lượt tham lam). Đã kiểm: không biến thể nào của 31 từ có lỗi dự định trùng với lỗi đó. Thêm 2 test (`to` không bị báo; `fixed` mất /t/ vẫn bị báo). Sửa trước khi có dữ liệu thật.
- `node scripts/agents/verify.mjs`: lint, types, test, schema, seed, skills, pipeline, build đều ĐẠT.
- pytest spike: 25 test đạt, offline.
- Chạy thật trên audio TTS mẫu (clarify-requirement-b1, 5 s): Azure 1611 ms, AccuracyScore 90, không từ nào bị báo; OSS 801 ms, chỉ báo `minh` (tên riêng tiếng Việt).
- `labels-init`, `prepare` (liệt kê đủ 40 bản thiếu), `report` chạy đúng.
- Kiểm tra UI: không áp dụng (story không có giao diện).
