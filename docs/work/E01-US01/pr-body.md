## E01-US01 · Sinh kịch bản từ brief

Story: [E01-US01](https://github.com/votuandi/noidi/blob/story/e01-us01-sinh-kich-ban-tu-brief/docs/plan/stories/E01-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e01-us01-sinh-kich-ban-tu-brief/docs/work/E01-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e01-us01-sinh-kich-ban-tu-brief/docs/work/E01-US01/cooking.md) · [ADR 0001](https://github.com/votuandi/noidi/blob/story/e01-us01-sinh-kich-ban-tu-brief/docs/adr/0001-llm-sinh-kich-ban.md) · [Implement report](https://github.com/votuandi/noidi/blob/story/e01-us01-sinh-kich-ban-tu-brief/docs/work/E01-US01/implement-report.md)

### Tóm tắt

Pipeline Python có thêm nhóm lệnh `lesson new | script | check | approve`. Từ `brief.yaml`, LLM sinh `script.json` theo template prompt A2/B1/B2 × hội thoại/độc thoại. Bộ kiểm tra tự động báo lỗi (schema, tham chiếu sai) và cảnh báo (thời lượng dự kiến, độ dài câu, tốc độ, tỷ lệ từ hiếm qua `wordfreq`, yếu tố nói tự nhiên ở B1+); còn vấn đề thì LLM tự sửa tối đa 2 lần. Lệnh cũng ghi `script.md` để gửi người duyệt. Duyệt lưu SHA-256 nội dung; `gate_or_exit()` chặn mọi bước sau (từ E01-US02) khi kịch bản chưa duyệt hoặc bị sửa sau khi duyệt. Nhà cung cấp LLM chọn được: Claude (mặc định), OpenAI, Gemini, qua `NOIDI_LLM_PROVIDER` / `NOIDI_LLM_MODEL` hoặc cờ `--provider` / `--model`.

### Tiêu chí chấp nhận

- [x] Template prompt riêng cho A2, B1, B2 và hội thoại, độc thoại — `prompts/{a2,b1,b2,dialogue,monologue}.md`; `test_lesson_prompts.py` (6 tổ hợp)
- [x] `script.json` đúng schema: lời thoại theo người nói, 6–10 từ vựng, 3–5 ý chính, câu chứa điểm phát âm — `script.schema.json` + kiểm tra tham chiếu; `test_lesson_checks.py`
- [x] Cảnh báo khi vượt ngưỡng bảng "Độ dài và tốc độ theo trình độ" — `thresholds.yaml`; `test_lesson_checks.py`
- [x] B1+ có viết tắt, từ đệm, câu hỏi lại — template + kiểm tra; `test_lesson_checks.py`, `test_lesson_prompts.py`
- [x] Không bước tiếp theo nào chạy được khi kịch bản chưa `approved` — `approval.py` (hash), `gate_or_exit` mã 3; `test_lesson_approval.py`, `test_lesson_cli.py`
- [x] Kỳ vọng dưới 5 phút — chạy thật 3 brief bằng Gemini (gói free): 24.8 s / 20.6 s / 33.9 s, 0 lỗi 0 cảnh báo, không cần lần sửa nào (bảng trong implement report)

### Cách kiểm thử

```bash
uv --directory pipeline sync
npm run pipeline:test
# Chạy thật: thêm GEMINI_API_KEY (hoặc ANTHROPIC_API_KEY / OPENAI_API_KEY) vào .env.local
npm run lesson -- new demo-b1
# điền content/lessons/demo-b1/brief.yaml
npm run lesson -- script demo-b1 --provider gemini
npm run lesson -- check demo-b1
npm run lesson -- approve demo-b1 --by "Tên"
```

### Giao diện

Không có (CLI).

### Thay đổi dữ liệu / môi trường

- Migration: không.
- Gói Python mới: `anthropic==2.1.0`, `openai==3.36.0`, `google-genai==2.32.0`, `pyyaml`, `wordfreq`.
- Biến môi trường mới (đã có trong `.env.example`): `NOIDI_LLM_PROVIDER`, `NOIDI_LLM_MODEL`, `NOIDI_LLM_EFFORT`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `NOIDI_CONTENT_DIR`. Không cần trong CI.
- 3 bài mẫu dạng `draft` trong `content/lessons/`.

### Rủi ro và việc còn lại

- Claude và OpenAI chưa được chạy thật (chưa có credit API); hai adapter này mới chỉ có test với client giả. Lần chạy thật đầu tiên có thể lộ lệch tham số (ví dụ `fallbacks="default"` đi cùng `output_config.format`).
- Phạm vi mở rộng giữa chừng so với plan ban đầu: thêm adapter OpenAI, adapter Gemini, bảng `PROVIDERS`, cờ `--provider/--model` (quyết định 15–16 trong plan, bổ sung trong ADR).
- Gói free của Gemini giới hạn số lượt và Google có thể dùng nội dung gửi lên; brief là tình huống hư cấu.
- Chất lượng: bản A2 hơi sách vở (không có viết tắt), bản B1 có từ đệm chèn gượng; chỉ số "7/10 chỉ cần sửa nhẹ" đo sau 10 bài thật.

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**approved** sau 2 vòng (`story-reviewer`: opus vòng 1, sonnet vòng 2). Vòng 1: 0 blocker, 1 major (model trong env dùng chung giữa các nhà cung cấp), 7 minor; đã sửa major và 6 minor, hoãn 1 minor (test nội dung prompt). Vòng 2: không hồi quy, 1 nit đã sửa. Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e01-us01-sinh-kich-ban-tu-brief/docs/work/E01-US01/review.md).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
