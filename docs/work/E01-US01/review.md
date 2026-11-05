---
id: E01-US01
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-05
---

# Review · E01-US01 · vòng 2

## Tóm tắt

Cả 5 AC đều đạt và có test. Không tìm thấy cách nào vượt cổng duyệt: sửa nội dung, sửa tay `status` hay thêm khóa đều làm cổng đóng (mã 3). Ghi file nguyên tử nên không để lại file dở. Thông báo lỗi của cả 3 adapter không chứa chuỗi gốc của SDK hay khóa, và OpenAI gửi `store=False`. Còn **1 major**: `NOIDI_LLM_MODEL` dùng chung cho mọi nhà cung cấp trong khi `.env.example` đặt sẵn `claude-opus-5-5`, nên `lesson script --provider gemini` (hoặc `openai`) mà không kèm `--model` sẽ gửi tên model Claude sang Gemini/OpenAI. Đã tái hiện bằng `generator_from_env("gemini", None)` → `GeminiScriptGenerator claude-opus-5-5`. Các minor chủ yếu là lỗ hổng xử lý biên ít gặp và tài liệu lệch.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Template prompt riêng cho A2, B1, B2 và hội thoại, độc thoại | đạt | `prompts/a2.md`, `b1.md`, `b2.md`, `dialogue.md`, `monologue.md`; ghép ở `prompts.py:22-35`; `test_lesson_prompts.py::test_combinations` (6 tổ hợp, đúng một `# Level:`, đúng `# Form:`, không còn `$`) |
| `script.json` đúng schema: lời thoại theo người nói, 6–10 từ vựng, 3–5 ý chính, câu trọng tâm | đạt | `data/script.schema.json` (`vocab` 6–10, `keyPoints` 3–5, `focus`); kiểm tham chiếu ở `checks.py:67-107`; `test_lesson_checks.py::test_clean`, `::test_issues` (mỗi mã lỗi một ca), `::test_vocab_boundaries_and_focus_ref`; `test_lesson_data.py`. 3 bài mẫu trong `content/lessons/` qua `check_script` với 0 lỗi, 0 cảnh báo (reviewer chạy lại, không ghi file) |
| Cảnh báo khi vượt ngưỡng bảng "Độ dài và tốc độ" | đạt | `data/thresholds.yaml`; `checks.py:109-134` (wpm, sentence-length, duration, rare-words); `test_lesson_checks.py::test_issues[wpm\|duration\|sentence-length\|rare-words]`, `::test_level_exceptions` (A2 13 từ → cảnh báo; B2 30 từ → không) |
| B1+ có viết tắt, từ đệm, câu hỏi lại | đạt | Template `b1.md`/`b2.md`; đếm ở `checks.py:135-145`; `test_lesson_checks.py::test_issues[natural-*]`, `::test_level_exceptions` (độc thoại B1 không cần câu hỏi lại, A2 không cảnh báo). Thiếu thì chỉ cảnh báo và duyệt được bằng `--accept-warnings` (quyết định 6 của plan) |
| Không bước tiếp theo nào chạy khi chưa `approved` | đạt | `approval.py:21-27` (`approval_state`), `:46-62` (`require_approved_script`), `:65-70` (`gate_or_exit` → mã 3); `test_lesson_approval.py::test_gate` (thiếu file, JSON hỏng, sai schema, draft, sửa sau duyệt, sửa tay `status`, đã duyệt), `::test_hash`; `test_lesson_cli.py::test_check_modified`, `::test_warnings_and_errors` |
| Kỳ vọng ≤ 5 phút | đạt (chạy tay) | `implement-report.md`: Gemini 24.8 / 20.6 / 33.9 giây, 0 lần sửa. Claude/OpenAI chưa chạy thật |

### Trọng tâm review (plan §8)

| Tình huống | Kết quả | Bằng chứng |
| --- | --- | --- |
| Sửa `script.json` sau khi duyệt | đạt | `test_gate[modified]`, `test_check_modified` (`check` báo "đã sửa sau khi duyệt", không đổi `script.json`) |
| Sửa tay `status` thành `approved` | đạt | `test_gate[manual]` → mã 3, "đã sửa sau khi duyệt". Thêm khóa lạ thì sai schema (`additionalProperties: false`) → cổng đóng |
| Chạy lại `script` khi đã có kịch bản | đạt | `cli.py:115-118`; `test_script_and_force` (nháp và đã duyệt đều mã 2, file giữ nguyên; `--force` → 0) |
| Lỗi LLM, không để file dở | đạt | `workflow.py:133-147` (tạm + `os.replace`, `finally` xóa file tạm); `test_atomic`, `test_generation_error` (cả khi `--force`, file cũ giữ nguyên); 3 adapter: `test_stop`, `test_invalid_output`, `test_sdk_errors`, `test_openai_*`, `test_gemini_*` đều kiểm `"SECRET" not in` thông báo |
| Dữ liệu gửi ra nhà cung cấp | đạt | `prompts.py:32-34` chỉ gửi title/topic/situation/speakers/focus/notes; `test_lesson_workflow.py::test_clean` kiểm không có `tmp_path`/`REPO_ROOT`; OpenAI `store=False` (`generator.py:97`, `test_openai_request`); Gemini truyền khóa tường minh (`generator.py:138`); ADR ghi rõ gói free của Gemini có thể bị dùng nội dung để cải thiện sản phẩm |
| Thiếu biến → đóng | đạt | `generator.py:212-213` kiểm khóa trước khi tạo client (`test_env`, `test_openai_missing_key`, `test_gemini_missing_key`, `test_missing_key_and_env_loading`); root không có → mã 2, không tạo thư mục (`test_missing_root`) |
| Tách từ, đếm | đạt | `test_tokenize` (`I'm`, `I’m`, `follow-up`, `Q3 3`), `test_word_metrics` (`gonna`, tên người nói, `QA`, `Q3`, `3`, từ vựng mục tiêu không hiếm) |
| Thông báo lỗi không lộ khóa | đạt | Mọi `except` đều `from None`, không nối `str(error)`. Typer 0.27.3 mặc định `pretty_exceptions_show_locals=False` (`typer/main.py:480-501`), nên traceback của lỗi không bắt được cũng không in biến cục bộ. Retry của Gemini log ở mức INFO, không có handler nên không in |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | ĐẠT |
| schema | ĐẠT |
| pipeline | ĐẠT |
| build | không chạy lại (implement-report: ĐẠT; diff không đụng app web) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `pipeline/src/noidi_pipeline/lesson/generator.py:214`, `.env.example:31` | `NOIDI_LLM_MODEL` áp cho mọi nhà cung cấp. `.env.example` đặt sẵn `NOIDI_LLM_MODEL=claude-opus-5-5` (comment lại bảo "để trống để dùng mặc định"). Ai chép `.env.example` rồi chạy `lesson script <slug> --provider gemini` (hoặc đặt `NOIDI_LLM_PROVIDER=openai`) sẽ gửi `claude-opus-5-5` sang Gemini/OpenAI và nhận "HTTP 404" khó hiểu. Đã tái hiện: `generator_from_env("gemini", None).model == "claude-opus-5-5"`. Cờ `--provider` (quyết định 16: admin chọn nhà cung cấp) hỏng ngay với cấu hình mẫu | (a) `.env.example`: `NOIDI_LLM_MODEL=` để trống. (b) `generator_from_env`: chỉ dùng `NOIDI_LLM_MODEL` khi không truyền cờ `provider`, hoặc khi cờ trùng `NOIDI_LLM_PROVIDER`; ngược lại dùng `spec.default_model`. (c) Test: env `NOIDI_LLM_PROVIDER=anthropic`, `NOIDI_LLM_MODEL=claude-opus-5-5`, gọi `generator_from_env("gemini")` → model `gemini-3.5-flash`. Cập nhật dòng tương ứng trong `architecture.md` | điều phối viên | đã sửa |
| 2 | minor | `pipeline/tests/test_lesson_cli.py:158-169` (`test_missing_key_and_env_loading`) | Test chỉ xóa `ANTHROPIC_API_KEY`. Nếu shell của dev có sẵn `NOIDI_LLM_PROVIDER=gemini` và `GEMINI_API_KEY` thì test sẽ gọi **API thật** (vi phạm "không gọi API thật trong test"), còn không thì test fail vì sai thông báo. Fixture `isolate_llm_env` chỉ có trong `test_lesson_generator.py` | Chuyển `isolate_llm_env` (xóa `NOIDI_LLM_*`, 3 khóa, `GOOGLE_API_KEY`, `NOIDI_CONTENT_DIR`) sang `conftest.py` thành autouse | điều phối viên | đã sửa |
| 3 | minor | `pipeline/src/noidi_pipeline/lesson/generator.py:64-71, 101-110, 154-163` | Chỉ bắt các lớp con cụ thể. `anthropic.APIResponseValidationError`/`openai.APIResponseValidationError` (lớp con của `APIError`, không phải `APIStatusError`/`APIConnectionError`), `google.genai.errors.UnknownApiResponseError` (một `ValueError`) hay lỗi pydantic khi parse phản hồi sẽ thoát ra thành traceback, với mã 1, trùng mã "còn lỗi kịch bản". Khi lỗi xảy ra ở lần sửa thì mất luôn bản nháp tốt đã có, vì `workflow.py:113` chỉ bắt `GenerationError` | Thêm nhánh cuối `except anthropic.APIError` / `except openai.APIError` / `except (errors.APIError, ValueError)` → `GenerationError` có thông báo chung, không kèm chuỗi gốc | điều phối viên | đã sửa (Gemini chưa có test riêng) |
| 4 | minor | `pipeline/src/noidi_pipeline/lesson/generator.py:137-141` | Client Gemini không đặt `timeout`, mà mặc định của `google-genai` là không giới hạn (`HttpOptions.timeout=None`). Một kết nối treo sẽ làm `lesson script` treo mãi, vượt mục tiêu ≤ 5 phút. Anthropic/OpenAI có timeout mặc định 10 phút | `types.HttpOptions(timeout=180_000, retry_options=...)` (đơn vị ms); thêm assert vào `test_gemini_client_retries_transient_errors` | điều phối viên | đã sửa (chưa assert timeout trong test; xem #13) |
| 5 | minor | `pipeline/src/noidi_pipeline/lesson/cli.py:109` | Help của `--provider` ghi "(anthropic, openai)", thiếu `gemini`, trong khi gemini là nhà cung cấp duy nhất đã chạy thật | Sinh danh sách từ `PROVIDERS`: `", ".join(sorted(PROVIDERS))` | điều phối viên | đã sửa |
| 6 | minor | `pipeline/src/noidi_pipeline/lesson/checks.py:80-83` | `check_script` không so `script["cefr"]` và `script["id"]` với brief/slug. Sửa tay `cefr` (ví dụ B1 → B2) vẫn duyệt được và qua cổng, và bước sau (gói `lesson.json`) sẽ dùng sai trình độ | Thêm lỗi `cefr-mismatch` và `id-mismatch` cạnh `form-mismatch`, kèm 2 ca trong `test_issues` | điều phối viên | đã sửa |
| 7 | minor | `docs/adr/0001-llm-sinh-kich-ban.md` (bảng "Phương án đã cân nhắc", mục "Hệ quả") | Bảng vẫn ghi "OpenAI / Gemini — không chọn" và "Hệ quả" chỉ nêu `ANTHROPIC_API_KEY` hoặc `OPENAI_API_KEY`, mâu thuẫn với hai mục bổ sung của chính ADR | Đổi dòng bảng thành "chỉ dùng OpenAI/Gemini — loại, nay là adapter phụ"; "Hệ quả" liệt kê đủ 3 khóa | điều phối viên | đã sửa |
| 8 | minor | `pipeline/tests/test_lesson_prompts.py:11-22` | Test AC1 chỉ kiểm dấu `# Level:`/`# Form:`, chưa kiểm nội dung đặc trưng: B1/B2 có yêu cầu viết tắt/từ đệm/câu hỏi lại (AC4 ở phía prompt), A2 cấm `gonna`, monologue không đòi câu hỏi lại | Thêm assert: `"gonna" in system` và `"clarification question" in system` với B1/B2 hội thoại; `"Avoid slang" in system` với A2 | điều phối viên | hoãn, đồng ý (cooking chỉ yêu cầu đánh dấu Level/Form) |
| 9 | nit | `pipeline/src/noidi_pipeline/lesson/checks.py:13` (`SENTENCE`) | Tách câu theo `.` nên `Mr. Smith`, `e.g. the` bị cắt thành câu mới: `Smith` thành đầu câu (không được miễn tên riêng), đếm độ dài câu lệch | Chấp nhận được ở mức hiện tại; nếu gặp thật thì thêm danh sách viết tắt không tách | — | giữ nguyên |
| 10 | nit | `pipeline/src/noidi_pipeline/lesson/checks.py:16` (`FILLERS`) | `kind of`, `sort of`, `actually` đếm cả khi dùng nghĩa thường ("a kind of tool"), làm dễ qua ngưỡng từ đệm | Ghi chú trong thresholds hoặc bỏ qua | — | giữ nguyên |
| 11 | nit | `pipeline/src/noidi_pipeline/lesson/workflow.py:108` | `revisions = i` được gán trước lời gọi, nên khi lần sửa lỗi thì `GenerationResult.revisions` tính cả lần hỏng (`generator.revisions` trong file vẫn đúng) | Gán sau khi `complete` thành công | — | giữ nguyên |
| 12 | nit | `pipeline/src/noidi_pipeline/env.py:40-42` | `KEY=value # comment` giữ cả comment trong giá trị | Bỏ qua hoặc cắt ` #` khi giá trị không có nháy | — | giữ nguyên |

| 13 | nit | `pipeline/tests/test_lesson_generator.py` | Vòng 2: bản sửa #3 và #4 chưa có test cho `UnknownApiResponseError` của Gemini và chưa assert `timeout=600_000` | Thêm khi có dịp | — | mới |

Mốc diff vòng 1: `d65c527..ee23e15`. Vòng 2: `ee23e15..HEAD`. Verify vòng 2: pipeline, lint, types, test, schema đều ĐẠT. Không phát hiện hồi quy: `generator_from_env` giữ cờ thắng env, test không bị nới lỏng.

## Kiểm tra UI

Story không có UI (CLI); không chạy Playwright.

## Điều phối viên · xử lý vòng 1

- Major `NOIDI_LLM_MODEL` dùng chung: **đã sửa**. Model trong env chỉ áp dụng khi nhà cung cấp được chọn trùng `NOIDI_LLM_PROVIDER`; `.env.example` để trống `NOIDI_LLM_MODEL`. Test `test_env_model_belongs_to_env_provider`.
- Minor cô lập env trong test: **đã sửa**. `conftest.py` autouse xóa mọi biến LLM, khóa và `NOIDI_CONTENT_DIR`.
- Minor lỗi SDK chung: **đã sửa**. Bắt `anthropic.APIError`, `openai.APIError`, `genai.errors.UnknownApiResponseError` → `GenerationError` (mã 2; ở lần tự sửa thì giữ bản tốt nhất). Test `test_generic_sdk_error_becomes_generation_error`.
- Minor timeout Gemini: **đã sửa**. `HttpOptions(timeout=600_000)`, tức 10 phút như SDK hai bên kia.
- Minor help `--provider`: **đã sửa**, thêm `gemini`.
- Minor `id`/`cefr` không so với brief: **đã sửa**. Thêm lỗi `id-mismatch`, `cefr-mismatch`, có test; 3 bài mẫu vẫn 0 lỗi 0 cảnh báo.
- Minor ADR mâu thuẫn: **đã sửa** dòng bảng phương án.
- Minor test prompt chưa kiểm nội dung đặc trưng: **hoãn**. Cooking chỉ yêu cầu đánh dấu Level/Form; nội dung prompt sẽ được tinh chỉnh khi đo chỉ số "7/10 sửa nhẹ".
- Nit: bỏ qua.
