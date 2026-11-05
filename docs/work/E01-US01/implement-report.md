
## Codex · implement · 2026-11-05 10:53

### Các bước đã xong (số bước + file đã đổi)

Hoàn tất **8/8 bước**, đã đánh dấu `[x]` trong [cooking.md](/D:/Workspace/Projects/noi-di/docs/work/E01-US01/cooking.md).

Với `P = pipeline/src/noidi_pipeline/`:

1. Tạo `P/paths.py`, `P/env.py`, `P/lesson/__init__.py`, schema và dữ liệu trong `P/lesson/data/`.
2. Hoàn thiện `P/lesson/brief.py`, thêm fixture brief.
3. Tạo `P/lesson/prompts.py` và 7 template prompt.
4. Tạo `P/lesson/checks.py`, hai fixture kịch bản sạch.
5. Tạo `P/lesson/generator.py`.
6. Tạo `P/lesson/workflow.py`, `pipeline/tests/lesson_fakes.py`.
7. Tạo `P/lesson/approval.py`.
8. Tạo `P/lesson/cli.py`; sửa `P/cli.py`, `pipeline/pyproject.toml`, `package.json`, `.env.example`, `docs/context/architecture.md`.

Đã thêm 8 file `pipeline/tests/test_lesson_*.py` tương ứng. Không commit, push hoặc đổi nhánh.

### Lệnh xác minh

- `node scripts/agents/verify.mjs pipeline` — **đạt sau từng bước**.
- `node scripts/agents/verify.mjs lint types test schema seed skills` — **tất cả đạt**.
- `node scripts/agents/verify.mjs build` — **đạt**.

### Chặn

### Ghi chú cho reviewer

- Chưa xác minh được API Claude thật và ngưỡng ≤300 giây cho ba brief A2/B1/B2 vì sandbox không có mạng. Toàn bộ test dùng client/generator giả.
- Các test đã kiểm tra giữ bản tốt nhất, lỗi khi tự sửa, bảo vệ file hiện có, ghi nguyên tử và hash sau duyệt.
- Ruling: Đặt hai hàm tải dữ liệu có cache trong `brief.py` — cooking cho phép lựa chọn này, không cần module mới — cái giá nếu sai: cần tách module khi phạm vi mở rộng.
- Ruling: Dùng `httpx2` có sẵn để dựng lỗi SDK trong test — Anthropic 2.1.0 đã cài dùng `httpx2`, không có `httpx` — cái giá nếu sai: cần điều chỉnh test khi transport SDK thay đổi.

## Codex · implement · 2026-11-05 11:40

### Các bước đã xong (số bước + file đã đổi)

Bước 9 đã hoàn tất, đánh `[x]`. Đổi 5 file:

- `pipeline/src/noidi_pipeline/lesson/generator.py`
- `pipeline/tests/test_lesson_generator.py`
- `.env.example`
- `docs/context/architecture.md`
- `docs/work/E01-US01/cooking.md`

### Lệnh xác minh

- `node scripts/agents/verify.mjs pipeline`: **đạt**.
- `node scripts/agents/verify.mjs lint types test schema seed skills`: **đạt cả 6**.
- Build: chưa chạy; không thuộc lệnh xác minh cuối trong cooking.

### Chặn

### Ghi chú cho reviewer

- OpenAI dùng `store=False`; hai adapter dùng chung hàm kiểm JSON và đúng bốn khóa.
- Test dùng client giả, bao phủ lỗi SDK, phản hồi bất thường, chọn provider và thiếu khóa.
- Chưa xác minh bằng API thật hoặc thời gian sinh thực tế vì cần mạng.
- Không commit, push, đổi nhánh hay ghi `implement-report.md`.

## Codex · implement · 2026-11-05 12:04

### Các bước đã xong (số bước + file đã đổi)

Hoàn tất **bước 10 — Adapter Gemini**, đã đánh `[x]` sau khi pipeline đạt.

5 file đã đổi:

- `pipeline/src/noidi_pipeline/lesson/generator.py`
- `pipeline/tests/test_lesson_generator.py`
- `.env.example`
- `docs/context/architecture.md`
- `docs/work/E01-US01/cooking.md`

Các bước 1–9 đã được đánh dấu xong từ trước.

### Lệnh xác minh

- `node scripts/agents/verify.mjs pipeline` — **đạt**.
- `node scripts/agents/verify.mjs lint types test schema seed skills build` — **tất cả đạt**.

### Chặn

### Ghi chú cho reviewer

- Test dùng client giả, bao phủ cấu hình Gemini, effort, token, phản hồi bị chặn/cắt, JSON lỗi, lỗi SDK và thiếu khóa.
- Truyền `GEMINI_API_KEY` tường minh, kể cả khi có `GOOGLE_API_KEY`.
- API thật và thời gian sinh bài **chưa xác minh được** trong sandbox không có mạng.
- Không có lệch spec cần Ruling. Không cài gói, commit, push, đổi nhánh hoặc ghi `implement-report.md`.

## Điều phối viên · xác minh và chạy thật · 2026-11-05

### Xác minh

`node scripts/agents/verify.mjs` → lint, types, test, schema, seed, skills, pipeline, build: **đạt**.

### Chạy thật (mục 9 của cooking, ngưỡng ≤ 300 giây mỗi brief)

Nhà cung cấp: Gemini gói free, model `gemini-3.5-flash`, effort `medium` (bạn chưa có credit API Anthropic/OpenAI — quyết định 15–16 của plan).

| Brief | Dạng | Thời gian | Lần sửa | Token vào/ra | Lỗi/cảnh báo cuối | Số từ · thời lượng dự kiến |
| --- | --- | --- | --- | --- | --- | --- |
| `standup-update-a2` | A2 độc thoại | 24.8 s | 0 | 514 / 3839 | 0 / 0 | 114 · 57.0 s |
| `clarify-requirement-b1` | B1 hội thoại | 20.6 s | 0 | 601 / 3532 | 0 / 0 | 140 · 64.4 s |
| `push-back-deadline-b2` | B2 hội thoại | 33.9 s | 0 | 613 / 2821 | 0 / 0 | 270 · 104.8 s |

Đạt ngưỡng ≤ 300 giây. Chi phí: 0 (gói free). Claude và OpenAI chưa chạy thật (chưa có credit) — chỉ có test với client giả.

Nhận xét chất lượng (đọc tay): B2 tự nhiên (ngập ngừng, hỏi lại, thương lượng); B1 hỏi lại đúng chỗ nhưng có từ đệm chèn gượng ("Sorry, I mean, did you say…"); A2 đúng trình độ nhưng hơi sách vở (không có viết tắt nào dù template cho phép). Ba bài để `draft` trong `content/lessons/` làm đầu vào cho E01-US02 sau khi duyệt.

### Điều phối viên tự sửa (ngoài cooking ban đầu)

- CLI sập khi in tiếng Việt qua pipe trên Windows (cp1252) → `ensure_utf8_output()` trong `P/env.py`, gọi ở callback của `noidi` và `lesson`; test `test_cli_prints_vietnamese_on_cp1252_pipe`.
- Callback `lesson` đọc `.env.local` thật trong test → `ENV_LOCAL_PATH` cấp module, `conftest.py` autouse trỏ sang file không tồn tại.
- `brief.template.yaml` đặt sẵn `wpm: 140` làm A2/B2 luôn cảnh báo tốc độ → để thành comment.
- `load_env_local` chịu được BOM và tiền tố `export`.
- Template `common.md`: thêm lý do (người học nghe TTS rồi shadow) và cấm chỉ dẫn sân khấu/ký hiệu mà TTS sẽ đọc thành tiếng.
- Yêu cầu của bạn (admin chọn model, nhiều SDK): bảng `PROVIDERS` + cờ `lesson script --provider/--model`; test `test_script_passes_provider_and_model_flags`, `test_flags_override_env`.
- OpenAI 429 `insufficient_quota` báo "hết credit" thay vì "vượt giới hạn".
- Gemini: SDK không tự thử lại khi thiếu `retry_options` → bật 4 lần thử, backoff 2–30 s; model mặc định đổi từ alias `gemini-flash-latest` (503 liên tục) sang `gemini-3.5-flash`.
