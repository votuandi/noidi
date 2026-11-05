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

## Bổ sung 2026-11-05: adapter OpenAI

Người sản xuất nội dung hiện chỉ có khóa OpenAI. Thêm `OpenAIScriptGenerator` (SDK `openai` 3.36.0, Responses API, `text.format` json_schema `strict: true`, `store: false` để OpenAI không lưu nội dung) dùng chung schema rút gọn và vòng kiểm tra. Chọn nhà cung cấp bằng `NOIDI_LLM_PROVIDER` (`anthropic` mặc định, `openai`); model mặc định của OpenAI là `gpt-6.1-sol`, đổi bằng `NOIDI_LLM_MODEL`. Claude vẫn là mặc định; đổi mặc định là một quyết định riêng sau khi so chất lượng kịch bản của hai bên.

## Bổ sung 2026-11-05: nhiều nhà cung cấp, thêm Gemini

Người vận hành phải chọn được nhà cung cấp và model. Nhà cung cấp đăng ký trong bảng `PROVIDERS` (`key_env`, `default_model`, `factory`); chọn bằng cờ `lesson script --provider/--model`, nếu không có thì theo `NOIDI_LLM_PROVIDER`/`NOIDI_LLM_MODEL`. Thêm `gemini` (SDK `google-genai` 2.32.0, `response_json_schema`, model mặc định `gemini-3.5-flash` — id cố định thay vì alias `gemini-flash-latest` vì alias trỏ vào model mới nhất, hay quá tải 503 ở gói free; SDK bật thử lại 4 lần) để chạy được bằng gói free của Google AI Studio khi chưa có credit API trả phí. Gói free có giới hạn lượt và Google có thể dùng nội dung gửi lên để cải thiện sản phẩm — chấp nhận được vì brief là tình huống hư cấu, không có thông tin nội bộ.

## Phương án đã cân nhắc

| Phương án | Lý do không chọn |
| --- | --- |
| OpenAI / Gemini làm mặc định | Không có lợi thế rõ cho viết hội thoại tự nhiên; vẫn có adapter cho cả hai (xem hai mục Bổ sung) để người vận hành tự chọn |
| Pydantic + `messages.parse()` | Thêm hệ schema thứ hai bên cạnh JSON Schema đang là quy ước của repo |
| Danh sách NGSL/BSL commit vào repo | Phải tự xử lý biến thể từ (số nhiều, chia động từ); `wordfreq` có sẵn |

## Hệ quả

- Cần `ANTHROPIC_API_KEY` hoặc `OPENAI_API_KEY` trên máy sản xuất nội dung (`.env.local`), không cần trong CI.
- Môi trường `uv` của pipeline nặng thêm khoảng 30 MB do `wordfreq`.
- Đổi nhà cung cấp chỉ cần viết thêm một lớp adapter.
- Dữ liệu gửi ra nhà cung cấp LLM chỉ gồm template prompt, nội dung brief và kịch bản; brief không được chứa thông tin nội bộ công ty.
