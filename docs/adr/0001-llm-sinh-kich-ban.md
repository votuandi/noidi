# ADR 0001 · LLM và bảng tần suất cho bước sinh kịch bản

- Trạng thái: chấp nhận
- Ngày: 2026-11-05
- Story: E01-US01

## Bối cảnh

Pipeline nội dung (Python, chạy trên máy local) cần sinh `script.json` từ `brief.yaml` bằng LLM, đầu ra phải đúng schema, và kiểm tra tỷ lệ từ hiếm. Repo chưa có nhà cung cấp LLM nào. Pipeline chỉ chạy ở máy người sản xuất nội dung, không chạy lúc người học dùng app.

## Quyết định

1. **LLM: Claude qua SDK `anthropic` Python.** Model mặc định `claude-opus-5-5`, đổi bằng biến `NOIDI_LLM_MODEL`. Đầu ra ép theo JSON Schema bằng structured outputs (`output_config.format`); vì structured outputs không nhận đủ mọi từ khóa JSON Schema, schema gửi đi là bản rút gọn sinh từ `script.schema.json`, và `jsonschema` kiểm tra đầy đủ sau khi nhận. Bật server-side fallback khi model từ chối (`refusal`).
2. **Lớp adapter `ScriptGenerator`.** Code pipeline chỉ gọi interface; `AnthropicScriptGenerator` là bản thật, test dùng bản giả (không mạng, không khóa trong CI).
3. **Tần suất từ: `wordfreq`.** Từ hiếm = `zipf_frequency(word, "en") < 3.5`, không tính tên riêng và từ vựng mục tiêu. Ngưỡng theo trình độ (A2 3%, B1 5%, B2 8%) nằm trong file cấu hình.

## Phương án đã cân nhắc

| Phương án | Lý do không chọn |
| --- | --- |
| OpenAI / Gemini | Không có lợi thế rõ cho viết hội thoại tự nhiên; adapter cho phép đổi sau nếu cần |
| Pydantic + `messages.parse()` | Thêm hệ schema thứ hai bên cạnh JSON Schema đang là quy ước của repo |
| Danh sách NGSL/BSL commit vào repo | Phải tự xử lý biến thể từ (số nhiều, chia động từ); `wordfreq` có sẵn |

## Hệ quả

- Cần `ANTHROPIC_API_KEY` trên máy sản xuất nội dung (`.env.local`), không cần trong CI.
- Môi trường `uv` của pipeline nặng thêm khoảng 30 MB do `wordfreq`.
- Đổi nhà cung cấp chỉ cần viết thêm một lớp adapter.
- Dữ liệu gửi ra Anthropic chỉ gồm template prompt, nội dung brief và kịch bản; brief không được chứa thông tin nội bộ công ty.
