---
id: E01-US01
status: approved
updated: 2026-11-05
---

# Plan · E01-US01 · Sinh kịch bản từ brief

## 1. Hiểu story

Người sản xuất nội dung (bạn) viết một `brief.yaml` ngắn cho một bài — chủ đề, tình huống, CEFR, người nói và giọng, điểm phát âm trọng tâm — rồi chạy một lệnh để Claude viết `script.json`: lời thoại theo người nói, 6–10 từ vựng mục tiêu, 3–5 ý chính, các câu chứa điểm phát âm trọng tâm. CLI tự kiểm tra kịch bản theo bảng "Độ dài và tốc độ theo trình độ" (cộng tỷ lệ từ hiếm và yếu tố nói tự nhiên ở B1+), tự nhờ LLM sửa tối đa 2 lần, rồi in báo cáo và một `script.md` dễ đọc để gửi người duyệt. Sau khi sửa theo góp ý, bạn chạy `lesson approve`; mọi bước sau (TTS ở E01-US02 trở đi) chỉ chạy khi kịch bản đã duyệt và chưa bị sửa sau khi duyệt. Kết quả dùng được: từ brief đến kịch bản đạt kiểm tra trong vài phút, không viết tay.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `pipeline/pyproject.toml` | Dự án `uv`, Python 3.12, phụ thuộc `typer`, `jsonschema`; script `noidi` | Thêm phụ thuộc `anthropic`, `pyyaml`, `wordfreq`; thêm script `lesson` |
| `pipeline/src/noidi_pipeline/cli.py` | Typer app, lệnh `noidi validate` (mã thoát 0/1/2, thông báo tiếng Việt ra stderr) | Gắn nhóm lệnh `lesson`; giữ cùng quy ước mã thoát và thông báo |
| `pipeline/src/noidi_pipeline/schema.py` | `validate_lesson()` bằng `Draft7Validator`, trả `LessonError(path, message)`, tìm gốc repo bằng `parents[3]` | Mẫu cho `validate_script()`/`validate_brief()`; cùng cách tìm gốc repo |
| `pipeline/tests/` | pytest, `CliRunner` của Typer | Thêm test cho brief, prompt, kiểm tra, vòng sửa, duyệt, cổng chặn — LLM giả, không mạng |
| `packages/lesson-schema/lesson.schema.json` | Schema gói bài: `cefr` A2/B1/B2, `accent` `^en-[A-Z]{2}$`, `focus` 1–2 slug, `segments[].id` `s1…`, `speaker` | `script.json` dùng cùng quy ước (id câu, mã giọng, slug focus) để E01-US02/03 chuyển sang `lesson.json` không phải đổi tên |
| `.env.example` | Biến Supabase, PostHog, Sentry | Thêm `ANTHROPIC_API_KEY`, `NOIDI_LLM_MODEL`, `NOIDI_CONTENT_DIR` |
| `package.json` | `pipeline:test` chạy pytest qua `uv`; `npm run check` gồm `pipeline` | Thêm script `lesson`; pytest mới tự vào `npm run check` và CI job `pipeline` |
| `docs/plan/02-content-plan.md` §1, §4 | Bảng độ dài/tốc độ theo trình độ; pipeline bước 1–4 | Nguồn ngưỡng kiểm tra và luồng |

Chưa có: nhà cung cấp LLM, thư mục nội dung, `docs/adr/`.

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Dùng LLM nào? | Claude qua SDK `anthropic` Python, đầu ra ép theo JSON Schema (`output_config.format`), sau lớp adapter `ScriptGenerator`. Model mặc định `claude-opus-5-5`, đổi bằng `NOIDI_LLM_MODEL`. Bật server-side fallback mặc định khi bị từ chối (refusal) | Bạn (Claude); model + fallback theo skill `claude-api` |
| 2 | Thư mục bài nằm đâu? | `<root>/<slug>/` với root mặc định `content/lessons/` ở gốc repo; đổi bằng `NOIDI_CONTENT_DIR` hoặc `--root`. Đường dẫn tương đối tính từ gốc repo (vì `uv --directory pipeline` đổi cwd) | Bạn |
| 3 | Tỷ lệ từ hiếm đo bằng gì? | `wordfreq`, từ hiếm = `zipf_frequency(word, "en") < 3.5`; không tính tên riêng (tên người nói, từ viết hoa giữa câu) và các từ vựng mục tiêu | Bạn |
| 4 | Ngưỡng từ hiếm? | A2 ≤ 3%, B1 ≤ 5%, B2 ≤ 8%; nằm trong file cấu hình ngưỡng, chỉnh sau khi có 10 bài thật | Bạn |
| 5 | Vượt ngưỡng thì sao? | `lesson script` gửi lại kịch bản + danh sách lỗi/cảnh báo cho LLM sửa, tối đa 2 lần; vẫn còn thì lưu bản ít vấn đề nhất và in cảnh báo | Bạn |
| 6 | Duyệt khi còn cảnh báo? | Lỗi (schema, tham chiếu sai) luôn chặn. Còn cảnh báo thì `lesson approve` đòi `--accept-warnings "<lý do>"`; lý do lưu cùng thông tin duyệt | Bạn |
| 7 | Người duyệt nhận gì? | `script.md` (lời thoại, từ vựng, ý chính, câu trọng tâm, báo cáo kiểm tra) sinh lại mỗi lần `script`/`check`; sửa thật vẫn sửa `script.json` | Bạn |
| 8 | Khóa API? | Chưa có trên máy. Test tự động dùng LLM giả; bạn sẽ đặt `ANTHROPIC_API_KEY` vào `.env.local` trước bước kiểm tra để chạy thật 3 brief mẫu (A2/B1/B2), đo thời gian + chi phí | Bạn |
| 9 | Lệnh tên gì? | Nhóm `lesson` trong app `noidi` (`noidi lesson new …`) và thêm script `lesson` trỏ vào nhóm đó để gõ đúng như story (`uv run lesson new standup-delay-b1`); npm: `npm run lesson -- <lệnh>` | Suy ra từ story + `cli.py` |
| 10 | Template prompt "riêng cho A2, B1, B2 và hai dạng" | File prompt trong package: một phần chung + 3 file trình độ + 2 file dạng (hội thoại/độc thoại), ghép theo brief. Dạng suy ra từ số người nói (1 = độc thoại, 2–3 = hội thoại), không thêm trường | Suy ra từ AC |
| 11 | "Tốc độ dự kiến" đo thế nào khi chưa có audio? | Tốc độ mục tiêu = `wpm` trong brief, mặc định điểm giữa khoảng của trình độ (A2 120, B1 140, B2 160); cảnh báo nếu brief đặt ngoài khoảng. Thời lượng dự kiến = số từ ÷ tốc độ mục tiêu + 400 ms × số lần đổi lượt; cảnh báo nếu ngoài khoảng thời lượng | Suy ra từ bảng §1 + E01-US02 (nghỉ 400 ms) |
| 12 | "Câu hỏi lại" ở độc thoại? | B1+ hội thoại: cần cả viết tắt, từ đệm, câu hỏi lại. B1+ độc thoại: cần viết tắt và từ đệm; câu hỏi lại không bắt buộc | Suy ra (độc thoại không có người để hỏi lại) |
| 13 | "Không bước tiếp theo nào chạy được" khi chưa có bước tiếp theo? | Hàm cổng `require_approved_script(lesson_dir)` dùng chung; story sau (E01-US02+) bắt buộc gọi ở đầu lệnh. Duyệt lưu SHA-256 của nội dung kịch bản; sửa sau khi duyệt → cổng đóng, phải duyệt lại. Kiểm thử bằng một lệnh giả trong test | Suy ra từ AC |
| 14 | Danh sách điểm phát âm trọng tâm | Danh mục cố định trong package (slug + mô tả cho prompt): `final-s`, `final-ed`, `final-consonants`, `linking-cv`, `weak-forms`, `th-sounds`, `word-stress`, `v-w`. Brief chỉ được chọn trong danh mục, 1–2 điểm | Suy ra (schema chỉ ràng buộc slug; prompt cần mô tả) |
| 15 | (Đổi phạm vi sau implement) Bạn chỉ có khóa OpenAI | Thêm `OpenAIScriptGenerator` (Responses API, structured outputs strict, `store=False`) sau cùng interface; chọn bằng `NOIDI_LLM_PROVIDER` = `anthropic` (mặc định) | `openai`; khóa `OPENAI_API_KEY`; model mặc định cho OpenAI `gpt-6.1-sol`. Lần chạy thật dùng OpenAI | Bạn |
| 16 | (Đổi phạm vi) Bạn chưa có credit API, cần nhà cung cấp miễn phí; admin chọn model, hỗ trợ nhiều SDK | Bảng `PROVIDERS` (thêm SDK = một adapter + một dòng); cờ `--provider`/`--model` cho `lesson script` thắng env. Thêm provider thứ ba `gemini` (SDK `google-genai`, gói free của AI Studio, khóa `GEMINI_API_KEY`, model mặc định `gemini-3.5-flash`). Lần chạy thật dùng Gemini | Bạn |

## 4. Phạm vi

**Trong phạm vi:**

- Lệnh `lesson new <slug>` (tạo thư mục + `brief.yaml` mẫu có chú thích), `lesson script <slug>` (sinh + kiểm tra + tự sửa + ghi `script.json`, `script.md`), `lesson check <slug>` (kiểm tra lại sau khi sửa tay, ghi lại `script.md`), `lesson approve <slug> --by <tên>`.
- Schema `brief` và `script` (JSON Schema draft-07 trong package pipeline), validate bằng `jsonschema`.
- Template prompt A2/B1/B2 × hội thoại/độc thoại; danh mục điểm phát âm.
- Bộ kiểm tra: lỗi (schema + tham chiếu) và cảnh báo (thời lượng dự kiến, độ dài câu, tốc độ mục tiêu, tỷ lệ từ hiếm, yếu tố nói tự nhiên B1+).
- Adapter LLM: `AnthropicScriptGenerator`, `OpenAIScriptGenerator` (chọn bằng `NOIDI_LLM_PROVIDER`) + bản giả cho test.
- Hàm cổng `require_approved_script()`.
- Biến môi trường mới trong `.env.example`; ADR chọn LLM.
- Một lần chạy thật 3 brief mẫu khi có khóa (ghi vào `implement-report.md`).

**Ngoài phạm vi:**

- TTS, timestamp (E01-US02); IPA, bản dịch, từ vựng có thời gian (E01-US03); bài test (E01-US04); trang duyệt (E01-US05); đóng gói `lesson.json`.
- Tạo repo nội dung riêng (chỉ để sẵn biến `NOIDI_CONTENT_DIR`).
- Đo "7/10 kịch bản chỉ cần sửa nhẹ" — đo sau khi có 10 bài thật, không phải điều kiện xong story.
- Chống cố ý giả chữ ký duyệt (đây là công cụ local một người dùng; hash chống sửa nhầm, không chống gian lận).
- Gợi ý từ vựng IT được miễn kiểm tra từ hiếm (dùng `--accept-warnings` nếu cần).

**Anti-goal:** kịch bản qua hết kiểm tra nhưng nghe như sách giáo khoa — câu đầy đủ, không ai ngập ngừng hay hỏi lại, không giống cuộc họp thật — khiến người duyệt phải viết lại gần hết.

## 5. Giải pháp

Thêm module `lesson` vào pipeline Python hiện có. `brief.yaml` được đọc bằng PyYAML và validate theo `brief.schema.json`. Prompt ghép từ file template theo trình độ và dạng, kèm mô tả điểm phát âm từ danh mục và ngưỡng của trình độ (để LLM viết đúng ngay lần đầu). Claude trả JSON theo schema kịch bản (structured outputs); vì structured outputs không hỗ trợ đủ mọi ràng buộc JSON Schema, schema gửi cho LLM là bản rút gọn sinh từ `script.schema.json`, còn `jsonschema` kiểm tra đầy đủ sau đó.

Bộ kiểm tra là hàm thuần nhận script + brief + bảng ngưỡng, trả danh sách `Issue(level: error|warning, code, message, path)` và số liệu (số từ, câu dài nhất, tỷ lệ từ hiếm, thời lượng/tốc độ dự kiến, đếm viết tắt/từ đệm/câu hỏi lại). `lesson script` chạy vòng: sinh → kiểm tra → còn vấn đề thì gửi lại kịch bản và danh sách vấn đề để sửa (tối đa 2 lần) → giữ bản ít lỗi rồi ít cảnh báo nhất → ghi file nguyên tử (ghi file tạm rồi đổi tên) → in báo cáo + thời gian chạy.

Duyệt: `script.json` có `status` (`draft`/`approved`) và `approval` (`by`, `at`, `sha256` của nội dung trừ `status`/`approval`, `acceptedWarnings` nếu có). `require_approved_script()` validate schema, kiểm tra trạng thái và hash; sai thì ném lỗi có thông báo tiếng Việt, lệnh dừng với mã thoát 3.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Đưa schema `script` vào `packages/lesson-schema` (sinh kiểu TS) | Chỉ pipeline dùng `script.json`; app web không đọc. Thêm vào package chung tăng việc sinh kiểu/fixture mà không ai dùng |
| Pydantic + `messages.parse()` | Thêm một hệ schema thứ hai bên cạnh JSON Schema đang là quy ước repo; khó đồng bộ ràng buộc |
| Trạng thái duyệt trong file riêng (`approved.json`) | Dễ lệch với nội dung; trường trong `script.json` + hash gọn và kiểm được |
| Gọi LLM thật trong CI | Tốn tiền, cần khóa trong CI, không ổn định; dùng LLM giả |
| Tự viết danh sách từ phổ biến | `wordfreq` xử lý biến thể từ sẵn, bạn đã chọn |

## 6. Thiết kế mức khái niệm

- **Dữ liệu (file, không DB):**
  - `brief.yaml`: `topic` (slug), `title` (tiếng Việt), `situation` (mô tả tình huống), `cefr`, `speakers` (1–3 mục `id` A/B/C, `name`, `accent` `en-XX`, `role` tùy chọn), `focus` (1–2 slug trong danh mục), `wpm` (tùy chọn), `notes` (tùy chọn). Slug bài = tên thư mục.
  - `script.json`: `id` (slug), `cefr`, `form` (`dialogue`/`monologue`), `speakers` (chép từ brief), `lines[]` (`id` `s1…`, `speaker`, `text`), `vocab[]` 6–10 (`term`, `lineId`), `keyPoints[]` 3–5 (tiếng Anh), `focus[]` (`point`, `lineIds[]`; tổng câu trọng tâm khác nhau 5–8), `generator` (`model`, `promptVersion`, `createdAt`, `revisions`), `status`, `approval`.
  - Lỗi tham chiếu: `speaker` không có trong `speakers`; `lineId` không tồn tại; `term` không xuất hiện trong câu được trỏ (so khớp không phân biệt hoa thường, theo ranh giới từ); `focus[].point` khác brief; `form` không khớp số người nói.
  - Bảng ngưỡng (file cấu hình trong package): thời lượng, khoảng wpm, độ dài câu tối đa (A2 12, B1 18, B2 không giới hạn), ngưỡng từ hiếm, mức tối thiểu yếu tố tự nhiên B1+ (≥ 3 viết tắt, ≥ 2 từ đệm, ≥ 1 câu hỏi lại cho hội thoại).
- **CLI:** `lesson new | script | check | approve`, mỗi lệnh nhận `<slug>` và `--root`. `script` có `--force` (ghi đè kịch bản đã có). Mã thoát: 0 đạt (có thể còn cảnh báo), 1 còn lỗi, 2 lỗi đầu vào/cấu hình/LLM, 3 cổng duyệt đóng.
- **UI:** không có (CLI, thông báo tiếng Việt).
- **Dịch vụ ngoài, biến môi trường:** Anthropic API — `ANTHROPIC_API_KEY` (chưa có, bạn sẽ thêm), `NOIDI_LLM_MODEL` (mặc định `claude-opus-5-5`), `NOIDI_CONTENT_DIR` (mặc định `content/lessons`). CLI đọc `.env.local` ở gốc repo nếu có (không ghi đè biến đã đặt). OpenAI API — `OPENAI_API_KEY`, chọn bằng `NOIDI_LLM_PROVIDER=openai` (quyết định 15). Gemini API (gói free) — `GEMINI_API_KEY`, `NOIDI_LLM_PROVIDER=gemini` (quyết định 16). Gói mới: `anthropic`, `openai`, `google-genai`, `pyyaml`, `wordfreq` (điều phối viên cài trước pha implement).

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Template prompt riêng cho A2, B1, B2 và hội thoại, độc thoại | 3 file trình độ + 2 file dạng, ghép theo brief; mỗi file có ràng buộc riêng (độ dài câu, tốc độ, yếu tố tự nhiên) | pytest: 6 tổ hợp đều render được, chứa đoạn đặc trưng của đúng trình độ/dạng, không chứa của trình độ khác; brief 1 người → độc thoại |
| `script.json` đúng schema: lời thoại theo người nói, 6–10 từ vựng, 3–5 ý chính, câu chứa điểm phát âm | `script.schema.json` + kiểm tra tham chiếu; LLM ép theo schema rút gọn | pytest: fixture đúng qua; fixture sai (5 từ vựng, 6 ý chính, speaker lạ, `lineId` lạ, `term` không có trong câu, focus khác brief) báo lỗi đúng đường dẫn |
| Cảnh báo khi vượt ngưỡng bảng "Độ dài và tốc độ" | Hàm kiểm tra thuần với bảng ngưỡng; `lesson script`/`check` in báo cáo | pytest: kịch bản A2 có câu 13 từ → cảnh báo; B1 quá ngắn/quá dài → cảnh báo thời lượng; `wpm` ngoài khoảng → cảnh báo; tỷ lệ từ hiếm vượt → cảnh báo; tên riêng và từ vựng mục tiêu không tính |
| B1+ có viết tắt, từ đệm, câu hỏi lại | Template B1/B2 yêu cầu; kiểm tra đếm và cảnh báo khi thiếu | pytest: B1 hội thoại thiếu câu hỏi lại → cảnh báo; độc thoại không cần câu hỏi lại; A2 không cảnh báo |
| Không bước tiếp theo nào chạy khi chưa `approved` | `lesson approve` lưu hash; `require_approved_script()` dùng chung | pytest: lệnh giả gọi cổng → mã 3 khi draft, khi sửa sau duyệt, khi thiếu file, khi schema sai; mã 0 sau duyệt. Duyệt có cảnh báo mà thiếu `--accept-warnings` → từ chối; còn lỗi → từ chối |
| Kỳ vọng: dưới 5 phút từ brief đến kịch bản đạt kiểm tra | Một lần gọi + tối đa 2 lần sửa; CLI in thời gian | Tay: chạy thật 3 brief (A2 độc thoại, B1 hội thoại, B2 hội thoại), ghi thời gian, số lần sửa, chi phí token vào `implement-report.md`. Ngưỡng: mỗi brief ≤ 300 giây |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Sửa `script.json` (một chữ trong lời thoại) sau khi duyệt | Cổng đóng, báo "kịch bản đã sửa sau khi duyệt, chạy lại `lesson approve`"; `lesson check` cũng hiện trạng thái này | pytest |
| Chạy lại `lesson script` khi đã có kịch bản (nhất là đã duyệt) | Từ chối nếu không có `--force`; không ghi đè thầm lặng công sửa tay | pytest |
| LLM trả lỗi: thiếu khóa, sai khóa, hết hạn mức, `stop_reason` là `refusal` hoặc `max_tokens`, JSON hỏng | Thông báo tiếng Việt rõ nguyên nhân, mã thoát 2, không để lại file dở (ghi nguyên tử); thiếu khóa thì dừng trước khi gọi mạng | pytest với LLM giả ném từng loại lỗi; kiểm tra thư mục không có `script.json` mới |
| Dữ liệu gửi ra Anthropic: SDK/prompt tự gắn gì vào payload? | Chỉ gồm template + nội dung brief + kịch bản đang sửa; không có đường dẫn máy, biến môi trường, tên người duyệt. Prompt nhắc brief không được chứa thông tin nội bộ công ty. Không log khóa hay toàn bộ request | Review code adapter; pytest kiểm tra nội dung tin nhắn gửi cho LLM giả không chứa đường dẫn tuyệt đối |
| Đếm từ: `I'm`, `gonna`, `don't`, số `3`, `Q3`, dấu gạch `follow-up`, tên riêng | `I'm` là một từ và là viết tắt; `gonna` không tính từ hiếm; số không tính từ hiếm; tên người nói và từ viết hoa giữa câu không tính từ hiếm; cùng một bộ tách từ cho mọi số liệu | pytest bảng ca |
| Thiếu biến môi trường → cổng phải đóng | Thiếu `ANTHROPIC_API_KEY`: `script` dừng mã 2. Thiếu/hỏng `approval`: cổng đóng. `NOIDI_CONTENT_DIR` trỏ thư mục không có: báo lỗi, không tạo ngầm ở chỗ khác (riêng `new` được tạo) | pytest |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Structured outputs không hỗ trợ một số từ khóa schema (`minItems` > 1, `maxItems`, `pattern`…) → API 400 | Sinh schema rút gọn cho LLM (bỏ từ khóa không hỗ trợ), kiểm tra đủ bằng `jsonschema` sau; test đơn vị cho hàm rút gọn; kiểm chứng bằng lần chạy thật |
| SDK `anthropic` bản cài khác ví dụ (fallback beta, tham số) | Cooking ghi rõ phiên bản; implement đọc SDK đã cài; lần chạy thật xác nhận |
| `wordfreq` nặng hoặc lỗi cài trên Windows | Điều phối viên cài và chạy thử trước pha implement; lỗi thì quay lại hỏi bạn |
| Từ IT (`deploy`, `standup`, `rollback`) bị tính từ hiếm, cảnh báo nhiều | Từ vựng mục tiêu không tính; ngưỡng trong file cấu hình; `--accept-warnings` có lý do |
| Vòng tự sửa làm kịch bản tệ hơn | Giữ bản có ít lỗi rồi ít cảnh báo nhất, không phải bản cuối |
| Chậm hơn 5 phút với Opus ở effort mặc định | Đo ở lần chạy thật; nếu vượt thì chỉnh effort hoặc model qua biến (không đổi code) và ghi vào report |

## 10. Chia bước lớn

1. Điều phối viên: `uv add anthropic pyyaml wordfreq`, kiểm tra import được.
2. Schema `brief`/`script`, danh mục điểm phát âm, bảng ngưỡng, `lesson new` + test.
3. Template prompt + ghép prompt + test.
4. Bộ kiểm tra (tách từ, số liệu, lỗi, cảnh báo) + test bảng ca.
5. Adapter LLM (Anthropic + giả), vòng sinh/sửa, ghi nguyên tử, `script.md`, `lesson script`/`check` + test.
6. `lesson approve`, `require_approved_script()` + test.
7. `.env.example`, script npm, ADR, cập nhật `docs/context/architecture.md`.
8. Chạy thật 3 brief khi có khóa; ghi report.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: story không có UI (CLI)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (6 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
