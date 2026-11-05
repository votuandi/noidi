---
id: E01-US01
status: implemented
implementer: codex
updated: 2026-11-05
pr: https://github.com/votuandi/noidi/pull/9
---

# Cooking · E01-US01 · Sinh kịch bản từ brief

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit. Không gọi mạng, không gọi API thật.

## 1. Phạm vi

**Làm:** nhóm lệnh `lesson new | script | check | approve` trong pipeline Python; schema `brief`/`script`; template prompt A2/B1/B2 × hội thoại/độc thoại; bộ kiểm tra (lỗi + cảnh báo); adapter Claude + bản giả cho test; vòng tự sửa tối đa 2 lần; `script.md` cho người duyệt; hash duyệt + hàm cổng `require_approved_script()`; biến môi trường; tài liệu.

**Không làm:** TTS, IPA, dịch, bài test, `lesson.json`, UI web, DB, repo nội dung riêng.

## 2. Chuẩn bị (điều phối viên đã làm)

| Loại | Tên | Phiên bản | Ghi chú |
| --- | --- | --- | --- |
| pip | `anthropic` | `==2.1.0` | đã `uv add`, có trong `pipeline/pyproject.toml` + `uv.lock` |
| pip | `pyyaml` | `>=6.0.3` (khóa 6.0.3) | đã cài |
| pip | `wordfreq` | `>=3.1.1` (khóa 3.1.1) | đã cài |
| env | `ANTHROPIC_API_KEY` | `sk-ant-xxx` | chỉ máy local; thêm vào `.env.example` ở bước 8 |
| env | `NOIDI_LLM_MODEL` | `claude-opus-5-5` | mặc định khi trống |
| env | `NOIDI_LLM_EFFORT` | `medium` | `low`/`medium`/`high`/`xhigh`/`max` |
| env | `NOIDI_CONTENT_DIR` | `content/lessons` | tương đối → tính từ gốc repo |
| pip | `openai` | `==3.36.0` | bước 9; đã `uv add` |
| env | `NOIDI_LLM_PROVIDER` | `anthropic` | `anthropic` (mặc định khi trống) hoặc `openai`; bước 9 |
| env | `OPENAI_API_KEY` | `sk-proj-xxx` | bước 9 |
| pip | `google-genai` | `==2.32.0` | bước 10; đã `uv add` |
| env | `GEMINI_API_KEY` | `AIza-xxx` | bước 10; lấy free ở aistudio.google.com |

### Sự thật đã kiểm

- `wordfreq.zipf_frequency(w, "en")` (đã chạy): `i'm` 6.15, `gonna` 5.29, `don't` 6.2, `um` 4.13, `deploy` 3.7, `login` 3.49, `standup` 2.97, `rollback` 2.7, `hotfix` 2.07, `priya` 2.92, `q3` 3.16, `3` 5.91. Hàm tự hạ chữ thường. `wordfreq.tokenize("follow-up")` → `follow`, `up`. Không dùng `wordfreq.tokenize` (tách khác bộ đếm từ của ta); chỉ gọi `zipf_frequency` trên từng token của ta.
- `anthropic.transform_schema(schema: dict) -> dict` được export (`.venv/Lib/site-packages/anthropic/__init__.py:59`, thân ở `anthropic/lib/_parse/_transform.py:54-174`): giữ `type`, `enum`, `description`, `properties`, `required`, `items`, `minItems` chỉ khi 0/1, `format` date-time/date/time; ép `additionalProperties: false`; từ khóa khác (`pattern`, `maxItems`, `minLength`, `minItems` ≥ 2, `uniqueItems`) chuyển vào `description`. Chỉ xử lý `$defs`/`$ref` kiểu `$defs` → **schema kịch bản viết inline, không dùng `$ref`/`definitions`**.
- `client.beta.messages.create(...)` nhận `fallbacks: list | Literal["default"]` (`anthropic/resources/beta/messages/messages.py:134`, kiểu ở `anthropic/types/beta/beta_fallbacks_param.py`), `output_config: {effort, format}` (`anthropic/types/beta/beta_output_config_param.py`), `betas=[...]` có `"server-side-fallback-2026-07-01"` (`anthropic/types/anthropic_beta_param.py:41`). `fallbacks="default"` đi với header `-2026-07-01`.
- `stop_reason` có `end_turn`, `max_tokens`, `refusal`, `model_context_window_exceeded`… (`anthropic/types/beta/beta_stop_reason.py`). Lớp lỗi: `anthropic.AuthenticationError`, `RateLimitError`, `APIStatusError` (có `.status_code`), `APIConnectionError` (cha của `APITimeoutError`) — `anthropic/_exceptions.py`.
- `openai` 3.36.0 (bước 9): `client.responses.create(...)` nhận `instructions`, `input`, `max_output_tokens`, `reasoning`, `store`, `text` (`openai/resources/responses/responses.py:137`). `text.format` = `{"type": "json_schema", "name", "schema", "strict"}` (`openai/types/responses/response_format_text_json_schema_config_param.py`). `ReasoningEffort` nhận `none|minimal|low|medium|high|xhigh|max` (`openai/types/shared/reasoning_effort.py`) — 5 giá trị của `NOIDI_LLM_EFFORT` đều hợp lệ. `response.status` ∈ `completed|failed|in_progress|cancelled|queued|incomplete` (`openai/types/responses/response_status.py`); `response.incomplete_details.reason` ∈ `max_output_tokens|max_messages|content_filter|steered` (`openai/types/responses/response.py:60`); `response.output_text` gộp các `output_text` của item `message` (`response.py:556`); từ chối là content `type == "refusal"` trong item `message` (`openai/types/responses/response_output_refusal.py`); `response.usage.input_tokens/output_tokens` (`usage` có thể `None`). Lớp lỗi `openai.AuthenticationError`, `RateLimitError` (con của `APIStatusError`), `APIConnectionError` (`openai/_exceptions.py`); SDK dùng `httpx2` như `anthropic`.
- `google-genai` 2.32.0 (bước 10): `genai.Client(api_key=...)` (`google/genai/client.py:290`; truyền khóa tường minh vì SDK ưu tiên `GOOGLE_API_KEY` hơn `GEMINI_API_KEY` — `google/genai/_api_client.py:131-141`). `client.models.generate_content(model=, contents=, config=)` (`google/genai/models.py:6172`); `types.GenerateContentConfig` có `system_instruction`, `response_mime_type`, `response_json_schema` (nhận dict JSON Schema, `types.py:4884`), `max_output_tokens`, `thinking_config=types.ThinkingConfig(thinking_level=...)` với `ThinkingLevel` ∈ `MINIMAL|LOW|MEDIUM|HIGH` (`types.py:375`). Kết quả: `response.text` (có thể `None`), `response.prompt_feedback.block_reason`, `response.candidates[0].finish_reason` ∈ `STOP|MAX_TOKENS|SAFETY|RECITATION|BLOCKLIST|PROHIBITED_CONTENT|SPII|OTHER…` (`types.py` `class FinishReason`), `response.usage_metadata.prompt_token_count/candidates_token_count/thoughts_token_count` (`types.py:8605-8621`, có thể `None`). Lỗi: `google.genai.errors.APIError` có `.code` (HTTP) và `.status` (vd `RESOURCE_EXHAUSTED`), con `ClientError`/`ServerError` (`google/genai/errors.py:46-299`); lỗi mạng là `httpx.HTTPError` (SDK dùng `httpx`, `_api_client.py:50`).
- Quy ước lesson schema để dùng lại: slug `^[a-z0-9]+(-[a-z0-9]+)*$` (maxLength 80), id câu `^s[1-9][0-9]*$`, CEFR `A2|B1|B2`, giọng `^en-[A-Z]{2}$`.
- `node scripts/agents/verify.mjs pipeline` chạy `pipeline/.venv/Scripts/python.exe -m pytest` trong `pipeline/`.

## 3. Bản đồ thay đổi

Gốc package: `pipeline/src/noidi_pipeline/` (viết tắt `P/`).

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `P/paths.py` | tạo | `REPO_ROOT`, `resolve_content_root()` | 1 |
| `P/env.py` | tạo | `load_env_local()` | 1 |
| `P/lesson/__init__.py` | tạo | rỗng | 1 |
| `P/lesson/data/brief.schema.json`, `script.schema.json` | tạo | schema draft-07 | 1 |
| `P/lesson/data/focus.yaml`, `thresholds.yaml`, `brief.template.yaml` | tạo | danh mục, ngưỡng, brief mẫu | 1 |
| `P/lesson/brief.py` | tạo | đọc + kiểm brief | 2 |
| `P/lesson/prompts/*.md`, `P/lesson/prompts.py` | tạo | template + ghép prompt | 3 |
| `P/lesson/checks.py` | tạo | tách từ, số liệu, lỗi/cảnh báo | 4 |
| `P/lesson/generator.py` | tạo | interface + adapter Claude | 5 |
| `P/lesson/workflow.py` | tạo | vòng sinh/sửa, ghi file, `script.md` | 6 |
| `P/lesson/approval.py` | tạo | hash, duyệt, cổng | 7 |
| `P/lesson/cli.py`, `P/cli.py` | tạo / sửa | lệnh `lesson` | 8 |
| `pipeline/pyproject.toml` | sửa | thêm script `lesson` | 8 |
| `package.json`, `.env.example` | sửa | script `lesson`, biến mới | 8 |
| `docs/context/architecture.md` | sửa | mô tả pipeline + biến | 8 |
| `pipeline/tests/lesson_fakes.py`, `pipeline/tests/fixtures/lesson/*`, `pipeline/tests/test_lesson_*.py` | tạo | test | 1–8 |

## 4. Dữ liệu (file)

**`brief.schema.json`** (áp lên YAML đã parse; `additionalProperties: false` mọi cấp): bắt buộc `topic` (slug), `title` (chuỗi ≥ 1, tiếng Việt), `situation` (chuỗi ≥ 10), `cefr`, `speakers` (1–3 mục `{id: enum A|B|C, name: chuỗi ≥ 1, accent: ^en-[A-Z]{2}$, role?: chuỗi}` bắt buộc id/name/accent), `focus` (1–2 slug, `uniqueItems`). Tùy chọn: `wpm` (integer 90–200), `notes` (chuỗi).

**`script.json` / `script.schema.json`** (inline, `additionalProperties: false` mọi cấp, mọi trường bắt buộc trừ `approval`):

```text
id: slug · cefr · form: dialogue|monologue · speakers: như brief (1–3)
lines: ≥ 4 mục {id: ^s[1-9][0-9]*$, speaker: A|B|C, text: ≥ 1}
vocab: 6–10 mục {term: ≥ 1, lineId}
keyPoints: 3–5 chuỗi ≥ 1 (tiếng Anh)
focus: 1–2 mục {point: slug, lineIds: ≥ 1 id câu}
generator: {model: chuỗi, promptVersion: integer ≥ 1, createdAt: date-time, revisions: integer 0–2}
status: draft|approved
approval?: {by: ≥ 1, at: date-time, sha256: ^[0-9a-f]{64}$, acceptedWarnings?: ≥ 1}
```

LLM chỉ sinh 4 khóa `LLM_KEYS = ("lines", "vocab", "keyPoints", "focus")`; code điền phần còn lại.

**`focus.yaml`**: map slug → mô tả tiếng Anh một câu cho prompt, đúng 8 mục: `final-s`, `final-ed`, `final-consonants`, `linking-cv`, `weak-forms`, `th-sounds`, `word-stress`, `v-w`.

**`thresholds.yaml`**:

```yaml
turn_pause_ms: 400
rare_zipf: 3.5
levels:
  A2: {duration_s: [45, 90],  wpm: [110, 130], max_sentence_words: 12,   rare_ratio: 0.03, natural: null}
  B1: {duration_s: [60, 120], wpm: [130, 150], max_sentence_words: 18,   rare_ratio: 0.05, natural: {contractions: 3, fillers: 2, clarifications: 1}}
  B2: {duration_s: [90, 180], wpm: [150, 170], max_sentence_words: null, rare_ratio: 0.08, natural: {contractions: 3, fillers: 2, clarifications: 1}}
```

**`brief.template.yaml`**: brief mẫu hợp lệ (B1, 2 người nói `en-IN`/`en-US`, focus `final-s`, `linking-cv`), mỗi trường có chú thích `#` tiếng Việt; dòng đầu nhắc "Không ghi tên công ty, dự án, thông tin nội bộ thật."

## 5. Hợp đồng CLI

| Lệnh | Mã thoát | Hành vi chính |
| --- | --- | --- |
| `lesson new SLUG [--root DIR]` | 0 / 2 | slug sai mẫu hoặc đã có `brief.yaml` → 2. Tạo thư mục (cả root nếu chưa có), chép `brief.template.yaml`, in đường dẫn + "Điền brief.yaml rồi chạy: lesson script SLUG" |
| `lesson script SLUG [--root] [--force]` | 0 / 1 / 2 | root hoặc thư mục bài không có → 2 (không tạo). Brief lỗi → 2 + từng lỗi. Đã có `script.json` mà không `--force` → 2, thông báo nêu trạng thái (`nháp`/`đã duyệt`). Lỗi LLM → 2, không ghi file. Xong: ghi `script.json` + `script.md`, in báo cáo, `Token: vào X · ra Y`, `Thời gian: N giây`; còn lỗi → 1, ngược lại 0 |
| `lesson check SLUG [--root]` | 0 / 1 / 2 | không có brief/script hoặc JSON hỏng → 2. Không sửa `script.json`; ghi lại `script.md`; in báo cáo + trạng thái duyệt (`nháp` / `đã duyệt bởi X` / `đã sửa sau khi duyệt — chạy lại lesson approve`); còn lỗi → 1 |
| `lesson approve SLUG --by NAME [--accept-warnings LÝ_DO]` | 0 / 1 / 2 | còn lỗi → 1. Còn cảnh báo mà thiếu/rỗng `--accept-warnings` → 1, thông báo `Còn N cảnh báo; duyệt bằng --accept-warnings "<lý do>"`. Đạt → ghi `status: approved` + `approval`, ghi lại `script.md` |

Mọi thông báo lỗi tiếng Việt ra stderr (`typer.echo(..., err=True)`), như `P/cli.py` hiện có. Mã 3 dành cho cổng duyệt (bước 7).

## 6. UI spec

Không có (CLI).

## 7. Các bước thực hiện

### Bước 1 — Đường dẫn, env, dữ liệu tĩnh, schema

- [x] Xong
- **Tạo ra:** `REPO_ROOT: Path` (`Path(__file__).resolve().parents[3]`, cùng cách `P/schema.py`); `resolve_content_root(cli_root: Path | None) -> Path` — thứ tự `cli_root` > env `NOIDI_CONTENT_DIR` (bỏ qua nếu rỗng) > `REPO_ROOT/"content"/"lessons"`; đường dẫn tương đối nối vào `REPO_ROOT`. `load_env_local(path: Path) -> None` — đọc `KEY=VALUE`, bỏ dòng trống/`#`, bỏ cặp nháy bao ngoài, **không ghi đè** biến đã có, file không có thì thôi. `load_json_schema(name: str) -> dict` và `load_yaml_data(name: str) -> dict` (cache, đọc `P/lesson/data/`, UTF-8) đặt trong `P/lesson/brief.py` hoặc module `P/lesson/data_files.py` — chọn một, ghi Ruling.
- Viết các file dữ liệu ở mục 4.
- **Kiểm tra xong bước:** `test_lesson_data.py`: hai schema qua `Draft7Validator.check_schema`; `brief.template.yaml` hợp lệ theo brief schema; `script.schema.json` không chứa `$ref`/`definitions`; `anthropic.transform_schema` chạy được trên subset `LLM_KEYS`; `focus.yaml` đúng 8 khóa; `resolve_content_root` (3 nguồn + tương đối); `load_env_local` không ghi đè. → `node scripts/agents/verify.mjs pipeline` xanh.
- **AC:** 2 (schema)

### Bước 2 — Đọc brief

- [x] Xong
- **File:** `P/lesson/brief.py`
- **Tạo ra:** `@dataclass(frozen=True) class Speaker(id, name, accent, role: str | None)`; `@dataclass(frozen=True) class Brief(slug, topic, title, situation, cefr, speakers: tuple[Speaker, ...], focus: tuple[str, ...], wpm: int | None, notes: str | None)` với thuộc tính `form -> "monologue" nếu 1 người nói, ngược lại "dialogue"`; `class BriefError(Exception)` mang `errors: list[str]`; `load_brief(lesson_dir: Path) -> Brief` (slug = tên thư mục).
- Lỗi gom hết rồi ném một lần: file không có; YAML hỏng; vi phạm schema (dạng `"<đường dẫn>: <message>"`); `speakers[].id` trùng; `focus` ngoài danh mục (nêu danh mục hợp lệ); slug thư mục sai mẫu.
- **Kiểm tra xong bước:** `test_lesson_brief.py` các ca trên + 1 người nói → `form == "monologue"`. Fixture: `pipeline/tests/fixtures/lesson/brief-b1-dialogue.yaml`, `brief-a2-monologue.yaml`.
- **AC:** 1 (dạng suy ra)

### Bước 3 — Template prompt

- [x] Xong
- **File:** `P/lesson/prompts/common.md`, `a2.md`, `b1.md`, `b2.md`, `dialogue.md`, `monologue.md`, `revise.md`; `P/lesson/prompts.py`
- **Tạo ra:** `PROMPT_VERSION = 1`; `build_prompt(brief: Brief) -> tuple[str, str]` (system, user); `build_revision_prompt(brief: Brief, previous: dict, issues: list[Issue]) -> tuple[str, str]` (system giống `build_prompt`, user = `revise.md` + JSON cũ + danh sách vấn đề `- [code] message`).
- Template viết **tiếng Anh**, thay biến bằng `string.Template.substitute` (`$name`). Dòng đầu mỗi file trình độ đúng `# Level: A2` / `# Level: B1` / `# Level: B2`; dạng `# Form: dialogue` / `# Form: monologue`. system = `common` + trình độ + dạng nối bằng dòng trống.
- Nội dung bắt buộc: **common** — vai người viết kịch bản luyện nghe cho người Việt đi làm ngành công nghệ; tên người và công ty hư cấu, không thông tin nội bộ; mỗi `lines[]` là một lượt nói; 6–10 `vocab` có `term` xuất hiện nguyên văn trong câu `lineId`; 3–5 `keyPoints` phủ cả bài; `focus` liệt kê 5–8 câu (gộp các điểm) chứa điểm phát âm, kèm mô tả từ `focus.yaml`; mục tiêu `$target_words_min`–`$target_words_max` từ (= `duration_s × wpm / 60`, làm tròn) và `$max_sentence_rule`. **a2** — câu ngắn đơn giản, từ thông dụng, viết tắt phổ biến (I'm, don't) được phép, không slang (gonna), ít từ đệm. **b1** — bắt buộc viết tắt + giảm âm (I'm, gonna, wanna), từ đệm (um, you know, I mean), ít nhất một câu hỏi lại khi là hội thoại. **b2** — như b1, thêm ngập ngừng, tự sửa câu, nói chen, câu dài tự nhiên. **dialogue** — 2–3 người nói đổi lượt, ai cũng nói, có hỏi lại/xác nhận. **monologue** — một người (cập nhật standup, bản tin ngắn), không cần hỏi lại.
- user = tình huống từ brief: `title`, `topic`, `situation`, người nói (`id`, `name`, `accent`, `role`), `focus`, `notes`. Không đưa đường dẫn, biến môi trường hay slug thư mục tuyệt đối.
- **Kiểm tra xong bước:** `test_lesson_prompts.py`: 6 tổ hợp (A2/B1/B2 × 1/2 người nói) — system chứa đúng `# Level: X`, `# Form: Y`, không chứa `# Level:` khác; số từ mục tiêu B1 = 140–280 khi `wpm` trống; `wpm: 135` đổi số từ; mô tả focus có trong prompt; không còn `$` chưa thay.
- **AC:** 1, 4

### Bước 4 — Bộ kiểm tra

- [x] Xong
- **File:** `P/lesson/checks.py`
- **Tạo ra:** `@dataclass(frozen=True) class Issue(level: Literal["error","warning"], code: str, message: str, path: str)`; `@dataclass class CheckReport(issues: list[Issue], metrics: dict)` có `errors`, `warnings`, `score -> (len(errors), len(warnings))`; `tokenize(text: str) -> list[Token]` (`Token(text, lower, sentence_start: bool)`); `check_script(script: dict, brief: Brief) -> CheckReport`.
- Tách từ: đổi `’` thành `'`; regex `[A-Za-z0-9]+(?:'[A-Za-z]+)*`; câu tách bằng `(?<=[.!?])\s+`; token đầu câu `sentence_start=True`. Một bộ tách dùng cho mọi số liệu.
- **Lỗi** (code): `schema` (theo `script.schema.json`; có lỗi schema thì trả luôn, bỏ các kiểm tra sau), `speakers-mismatch` (khác brief), `form-mismatch`, `line-id-order` (không đúng `s1..sN`), `ref-speaker`, `ref-line` (vocab/focus trỏ id lạ), `vocab-not-in-line` (so khớp không phân biệt hoa thường, theo ranh giới từ, sau khi chuẩn hóa `’`), `focus-mismatch` (tập `point` ≠ brief.focus), `focus-lines-count` (số id khác nhau gộp các điểm ngoài 5–8).
- **Cảnh báo:** `wpm` (brief.wpm ngoài khoảng); `duration` (dự kiến ngoài khoảng); `sentence-length` (mỗi câu vượt, nêu `sN` + số từ); `rare-words`; `speaker-silent` (người nói không có lượt); khi `natural` khác null: `natural-contractions`, `natural-fillers`, `natural-clarifications` (chỉ hội thoại).
- Công thức: `target_wpm = brief.wpm or round(sum(wpm)/2)`; `estimated_duration_ms = round(words / target_wpm * 60000) + turn_pause_ms × số lần đổi người nói`. Từ hiếm: token không chứa chữ số, không thuộc tên riêng (tên người nói hạ thường ∪ token viết hoa chữ đầu mà không đầu câu, trừ `i` và `i'…`), không thuộc từ của các `vocab.term`, `zipf_frequency(lower, "en") < rare_zipf`; tỷ lệ = số token hiếm / tổng số token.
- Viết tắt: token có `n't` cuối, hoặc `'m|'re|'ve|'ll|'d` cuối, hoặc thuộc `{it's, that's, what's, there's, here's, let's, he's, she's, who's, where's}`, hoặc thuộc `{gonna, wanna, gotta, kinda, sorta, lemme, gimme}`. Từ đệm (không phân biệt hoa thường, theo ranh giới từ): `um, uh, erm, hmm, you know, i mean, kind of, sort of, basically, actually` + đầu câu `well,` `so,` `okay,` `right,`. Câu hỏi lại: câu kết thúc `?` chứa một trong `sorry, pardon, say that again, repeat, you mean, did you say, come again, could you clarify, just to confirm, so you're saying, you said`.
- `metrics` gồm đúng khóa: `word_count, target_wpm, estimated_duration_ms, longest_sentence_words, rare_ratio, rare_words` (≤ 15 từ, theo thứ tự xuất hiện, không trùng), `contractions, fillers, clarifications`.
- **Kiểm tra xong bước:** `test_lesson_checks.py` — fixture `script-b1-dialogue.json` (khớp `brief-b1-dialogue.yaml`, **qua sạch**: 0 lỗi 0 cảnh báo) và `script-a2-monologue.json` (sạch). Ca biến thể dựng bằng sửa bản sao trong test: mỗi code lỗi/cảnh báo ở trên xuất hiện đúng một ca; bảng tách từ (`I'm`→1 token, viết tắt; `gonna` không hiếm; `Q3`, `3` không hiếm; `follow-up`→2; tên người nói và `QA` giữa câu không hiếm; từ trong `vocab.term` không hiếm); A2 câu 13 từ → `sentence-length`; B2 câu 30 từ → không cảnh báo; độc thoại B1 thiếu câu hỏi lại → không cảnh báo; A2 thiếu từ đệm → không cảnh báo.
- **AC:** 2, 3, 4

### Bước 5 — Adapter LLM

- [x] Xong
- **File:** `P/lesson/generator.py`
- **Tạo ra:** `class GenerationError(Exception)` (thông báo tiếng Việt); `class ScriptGenerator(Protocol): model: str; def complete(self, system: str, user: str) -> tuple[dict, dict]` (phần LLM của kịch bản, usage `{"input_tokens", "output_tokens"}`); `llm_output_schema() -> dict` = `anthropic.transform_schema({"type": "object", "properties": {k: script_schema["properties"][k] for k in LLM_KEYS}, "required": list(LLM_KEYS), "additionalProperties": False})`; `class AnthropicScriptGenerator(model: str, effort: str, client: anthropic.Anthropic | None = None)`; `generator_from_env() -> AnthropicScriptGenerator` — `ANTHROPIC_API_KEY` trống → `GenerationError("Thiếu ANTHROPIC_API_KEY. Thêm vào .env.local ở gốc repo.")` **trước** khi tạo client; model `NOIDI_LLM_MODEL or "claude-opus-5-5"`; effort `NOIDI_LLM_EFFORT or "medium"`, ngoài 5 giá trị → `GenerationError`.
- Lời gọi (đúng tham số):

  ```python
  client.beta.messages.create(
      model=self.model, max_tokens=16000,
      betas=["server-side-fallback-2026-07-01"], fallbacks="default",
      output_config={"effort": self.effort, "format": {"type": "json_schema", "schema": llm_output_schema()}},
      system=system, messages=[{"role": "user", "content": user}],
  )
  ```

  Không gửi `temperature`/`thinking`/`top_p`. Kết quả: `stop_reason == "refusal"` → `GenerationError("Model từ chối viết kịch bản này …")`; `"max_tokens"`/`"model_context_window_exceeded"` → `GenerationError` nêu bị cắt; khác `end_turn` → `GenerationError`. Lấy block `type == "text"` đầu tiên, `json.loads` (hỏng → `GenerationError`). Bắt lỗi SDK theo thứ tự `AuthenticationError` → `RateLimitError` → `APIStatusError` (nêu `status_code`) → `APIConnectionError`, mỗi loại một thông báo tiếng Việt; không đưa khóa hay toàn bộ request vào thông báo/log.
- **Kiểm tra xong bước:** `test_lesson_generator.py` với client giả (đối tượng có `beta.messages.create` ghi lại kwargs, trả `SimpleNamespace(stop_reason, content=[SimpleNamespace(type="text", text=...)], usage=SimpleNamespace(input_tokens, output_tokens))` hoặc ném lỗi; lỗi SDK dựng bằng `anthropic.APIConnectionError(request=httpx.Request("POST", "https://x"))`, lỗi status dựng với `httpx.Response`): kwargs có `fallbacks == "default"`, beta đúng, schema không có `pattern`; từng `stop_reason`; JSON hỏng; 4 loại lỗi SDK; thiếu khóa; effort sai.
- **AC:** 2 · **Trọng tâm review:** lỗi LLM, thiếu biến

### Bước 6 — Vòng sinh/sửa, ghi file, `script.md`

- [x] Xong
- **File:** `P/lesson/workflow.py`
- **Dùng:** `build_prompt`, `build_revision_prompt`, `check_script`, `ScriptGenerator.complete`.
- **Tạo ra:** `@dataclass class GenerationResult(script: dict, report: CheckReport, revisions: int, usage: dict, revision_errors: list[str])`; `generate_script(brief: Brief, generator: ScriptGenerator, *, max_revisions: int = 2, now: Callable[[], datetime] = <UTC now>) -> GenerationResult`; `write_json_atomic(path: Path, data: dict) -> None`; `write_text_atomic(path: Path, text: str) -> None`; `render_markdown(script: dict, brief: Brief, report: CheckReport, state: str) -> str`.
- `generate_script`: lắp kịch bản = `{"id": brief.slug, "cefr", "form", "speakers"` (từ brief, giữ `role` nếu có) `, **phần LLM, "generator": {"model", "promptVersion": PROMPT_VERSION, "createdAt": ISO-8601 UTC đuôi Z, "revisions": i}, "status": "draft"}`. Còn vấn đề và chưa hết lượt → gọi `build_revision_prompt` với phần LLM của **bản tốt nhất** + vấn đề của nó. Giữ bản có `score` nhỏ nhất (bằng nhau giữ bản sau); không còn vấn đề thì dừng. Lời gọi đầu lỗi → ném `GenerationError`; lời gọi sửa lỗi → dừng vòng, giữ bản tốt nhất, thêm thông báo vào `revision_errors`. `usage` cộng dồn.
- Ghi nguyên tử: file tạm cùng thư mục, UTF-8, `json.dumps(..., ensure_ascii=False, indent=2) + "\n"`, `os.replace`.
- `script.md` (tiếng Việt): `# Kịch bản · <slug> · <title>`; dòng `Trình độ … · <hội thoại|độc thoại> · Trạng thái: <state>`; `## Lời thoại` mỗi lượt `**s1 · A (Priya):** text`, câu trọng tâm thêm ` _(trọng tâm: final-s)_`; `## Từ vựng mục tiêu` (`term` — `sN`); `## Ý chính` (danh sách đánh số); `## Báo cáo kiểm tra` (bảng số liệu + danh sách lỗi/cảnh báo, hoặc `Đạt kiểm tra.`).
- **Kiểm tra xong bước:** `test_lesson_workflow.py` với `FakeGenerator(responses: list[dict | Exception])` trong `pipeline/tests/lesson_fakes.py` (ghi lại `(system, user)` mỗi lần): sạch ngay → 1 lần gọi, `revisions == 0`; lần 1 có cảnh báo, lần 2 sạch → 2 lần gọi, user lần 2 chứa code cảnh báo; 3 lần đều tệ → đúng 3 lần gọi, giữ bản ít vấn đề nhất; lần đầu ném lỗi → ném; lần sửa ném lỗi → giữ bản trước; mọi `system`/`user` không chứa `str(tmp_path)` hay `REPO_ROOT`; `write_json_atomic` không để file tạm; `render_markdown` có các tiêu đề trên.
- **AC:** 2, 3 · **Trọng tâm review:** dữ liệu gửi ra ngoài, không để file dở

### Bước 7 — Duyệt và cổng

- [x] Xong
- **File:** `P/lesson/approval.py`
- **Tạo ra:** `content_hash(script: dict) -> str` — SHA-256 hex của `json.dumps({k: v for k, v in script.items() if k not in ("status", "approval")}, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")`; `approval_state(script: dict) -> Literal["draft", "approved", "modified"]` (`approved` chỉ khi `status == "approved"`, có `approval`, hash khớp; `status == "approved"` mà hash lệch/thiếu `approval` → `modified`); `approve(script: dict, by: str, accepted_warnings: str | None, now: datetime) -> dict` (bản mới, không sửa tại chỗ); `class ScriptNotApproved(Exception)`; `require_approved_script(lesson_dir: Path) -> dict` — ném `ScriptNotApproved` khi: không có `script.json` ("Chưa có script.json — chạy lesson script trước"), JSON hỏng, sai schema, `draft` ("Kịch bản chưa được duyệt — chạy lesson approve"), `modified` ("Kịch bản đã sửa sau khi duyệt — chạy lại lesson approve"); `gate_or_exit(lesson_dir: Path) -> dict` — in thông báo ra stderr và `raise typer.Exit(3)`.
- Docstring của `require_approved_script` ghi: mọi lệnh sau bước kịch bản (E01-US02 trở đi) phải gọi `gate_or_exit` đầu tiên.
- **Kiểm tra xong bước:** `test_lesson_approval.py`: hash không đổi khi đổi `status`/`approval`, đổi khi sửa một ký tự `lines[0].text`; một lệnh Typer giả định nghĩa trong test gọi `gate_or_exit` → mã 3 với: thiếu file, JSON hỏng, sai schema, draft, sửa sau duyệt, `status` sửa tay thành `approved` không có `approval`; mã 0 sau `approve`.
- **AC:** 5 · **Trọng tâm review:** sửa sau duyệt, thiếu biến → cổng đóng

### Bước 8 — CLI, đóng gói, tài liệu

- [x] Xong
- **File:** `P/lesson/cli.py` (tạo), `P/cli.py` (sửa), `pipeline/pyproject.toml`, `package.json`, `.env.example`, `docs/context/architecture.md`
- **Làm gì:** `app = typer.Typer(help="Sinh và duyệt kịch bản bài học.", no_args_is_help=True)` với 4 lệnh theo mục 5; `--root` kiểu `Path | None`. Hàm cấp module `make_generator() -> ScriptGenerator` gọi `load_env_local(REPO_ROOT / ".env.local")` rồi `generator_from_env()` — test monkeypatch `make_generator`. `GenerationError`/`BriefError` → stderr + `typer.Exit(2)`. Thời gian đo bằng `time.monotonic()`.
- `P/cli.py`: thêm `app.add_typer(lesson_app, name="lesson")` (import `from .lesson.cli import app as lesson_app`); giữ nguyên lệnh `validate`.
- `pyproject.toml` `[project.scripts]`: thêm `lesson = "noidi_pipeline.lesson.cli:app"`.
- `package.json` `scripts`: thêm `"lesson": "uv --directory pipeline run lesson"` ngay sau `pipeline:test`.
- `.env.example`: thêm khối sau khối Sentry — comment `# Anthropic: pipeline sinh kịch bản (chỉ máy local, không dùng trong app). Không bao giờ đặt tiền tố NEXT_PUBLIC_.` rồi 3 biến LLM; comment `# Thư mục bài của pipeline (tương đối tính từ gốc repo).` rồi `NOIDI_CONTENT_DIR`.
- `architecture.md`: dòng `pipeline/` thêm `lesson new | script | check | approve` (brief.yaml → script.json bằng Claude, cổng duyệt `gate_or_exit`), thư mục `content/lessons/`; mục "Bí mật và môi trường" thêm 4 biến; nhắc ADR `docs/adr/0001-llm-sinh-kich-ban.md`.
- **Kiểm tra xong bước:** `test_lesson_cli.py` (CliRunner trên `noidi_pipeline.lesson.cli.app`, `--root tmp_path`): `new` tạo brief, lần hai → 2, slug sai → 2; `script` với `FakeGenerator` → 0, có `script.json` + `script.md`, stdout có `Thời gian:`; chạy lại không `--force` → 2 và file giữ nguyên (cả khi đã duyệt); `--force` → 0; `GenerationError` → 2 và không có `script.json`; root không tồn tại → 2 và không bị tạo; `check` sau sửa tay → báo `đã sửa sau khi duyệt`, `script.json` không đổi; `approve` khi còn cảnh báo không cờ → 1, có cờ → 0 và `acceptedWarnings` được lưu; còn lỗi → 1; `noidi lesson --help` chạy qua app gốc. → `node scripts/agents/verify.mjs pipeline` xanh.
- **AC:** 1–5

### Bước 9 — Adapter OpenAI (đổi phạm vi)

- [x] Xong
- **File:** `P/lesson/generator.py` (sửa), `pipeline/tests/test_lesson_generator.py` (sửa), `.env.example`, `docs/context/architecture.md`
- **Dùng:** `ScriptGenerator`, `GenerationError`, `llm_output_schema()`, `LLM_KEYS`, `EFFORTS` trong `generator.py`.
- **Tạo ra:** `class OpenAIScriptGenerator(model: str, effort: str, client: openai.OpenAI | None = None)` thỏa `ScriptGenerator`; `generator_from_env() -> ScriptGenerator` (đổi kiểu trả về).
- Lời gọi (đúng tham số):

  ```python
  client.responses.create(
      model=self.model, instructions=system, input=user, max_output_tokens=16000,
      reasoning={"effort": self.effort}, store=False,
      text={"format": {"type": "json_schema", "name": "lesson_script", "schema": llm_output_schema(), "strict": True}},
  )
  ```

  Không gửi `temperature`/`top_p`. Xử lý: có content `type == "refusal"` trong output → `GenerationError` từ chối (cùng câu với Claude, thay chữ "Model"); `status == "incomplete"` với `reason == "content_filter"` → từ chối; `reason` khác → bị cắt; `status` khác `completed` → `GenerationError`; `output_text` rỗng → `GenerationError`; rồi `json.loads` + kiểm đúng 4 khóa như adapter Claude. Usage lấy `input_tokens`/`output_tokens`, `usage is None` → 0. Lỗi SDK theo thứ tự `AuthenticationError` (thông báo nêu `OPENAI_API_KEY`) → `RateLimitError` → `APIStatusError` → `APIConnectionError`, thông báo nêu "OpenAI" thay "Claude". Phần dùng chung (kiểm JSON + 4 khóa) tách thành một hàm private dùng cho cả hai adapter.
- `generator_from_env()`: `provider = (NOIDI_LLM_PROVIDER or "anthropic").strip().lower()`; ngoài `anthropic`/`openai` → `GenerationError("NOIDI_LLM_PROVIDER phải là anthropic hoặc openai.")`. `anthropic`: giữ nguyên. `openai`: `OPENAI_API_KEY` trống → `GenerationError("Thiếu OPENAI_API_KEY. Thêm vào .env.local ở gốc repo.")` trước khi tạo client; model `NOIDI_LLM_MODEL or "gpt-6.1-sol"`; cùng kiểm `NOIDI_LLM_EFFORT`.
- `.env.example`: trong khối Anthropic, thêm trước `ANTHROPIC_API_KEY` dòng `NOIDI_LLM_PROVIDER=anthropic` (comment: `# anthropic (mặc định) hoặc openai.`), sau `ANTHROPIC_API_KEY` thêm `OPENAI_API_KEY=sk-proj-xxx`; sửa comment đầu khối thành nhắc cả hai nhà cung cấp. `architecture.md`: mục pipeline và "Bí mật và môi trường" nêu `NOIDI_LLM_PROVIDER`, `OPENAI_API_KEY`, model mặc định từng nhà cung cấp.
- **Kiểm tra xong bước:** `test_lesson_generator.py` thêm, với client giả có `responses.create` ghi kwargs và trả `SimpleNamespace(status, incomplete_details, output=[SimpleNamespace(type="message", content=[SimpleNamespace(type="output_text"|"refusal", text=..., refusal=...)])], output_text, usage)`: kwargs có `store is False`, `text.format.strict is True`, `name == "lesson_script"`, schema không có `pattern`; refusal; `incomplete` + `content_filter`; `incomplete` + `max_output_tokens`; `failed`; text rỗng; JSON hỏng; thiếu khóa; 4 lỗi SDK (dựng bằng `httpx2`); `generator_from_env` chọn đúng lớp và model mặc định theo provider; provider lạ → lỗi; thiếu `OPENAI_API_KEY` không tạo client. → `node scripts/agents/verify.mjs pipeline` xanh.
- **AC:** 2 · **Trọng tâm review:** lỗi LLM, dữ liệu gửi ra ngoài (`store=False`), thiếu biến

### Bước 10 — Adapter Gemini (đổi phạm vi)

- [x] Xong
- **File:** `P/lesson/generator.py`, `pipeline/tests/test_lesson_generator.py`, `.env.example`, `docs/context/architecture.md`
- **Dùng:** `ScriptGenerator`, `GenerationError`, `llm_output_schema()`, hàm private kiểm JSON + 4 khóa (bước 9), bảng `PROVIDERS`/`Provider(key_env, default_model, factory)` và `generator_from_env(provider=None, model=None)` đã có trong `generator.py` (điều phối viên thêm sau bước 9 — đọc trước khi sửa).
- **Tạo ra:** `class GeminiScriptGenerator(model: str, effort: str, client: genai.Client | None = None)`; khi `client is None` tạo `genai.Client(api_key=os.environ["GEMINI_API_KEY"])`. Thêm `"gemini": Provider("GEMINI_API_KEY", "gemini-3.5-flash", GeminiScriptGenerator)` vào `PROVIDERS`.
- Lời gọi: `client.models.generate_content(model=self.model, contents=user, config=types.GenerateContentConfig(system_instruction=system, response_mime_type="application/json", response_json_schema=llm_output_schema(), max_output_tokens=16000, thinking_config=types.ThinkingConfig(thinking_level=LEVEL)))`, `LEVEL` = `LOW` cho `low`, `MEDIUM` cho `medium`, `HIGH` cho `high|xhigh|max`.
- Xử lý: `prompt_feedback.block_reason` có giá trị → từ chối (câu như Claude, thay "Gemini"); không có candidate → `GenerationError`; `finish_reason` `MAX_TOKENS` → bị cắt; thuộc `SAFETY|RECITATION|BLOCKLIST|PROHIBITED_CONTENT|SPII` → từ chối; khác `STOP` → `GenerationError`; `response.text` rỗng/`None` → `GenerationError`; rồi hàm kiểm JSON + 4 khóa. Usage: `input_tokens = prompt_token_count or 0`, `output_tokens = (candidates_token_count or 0) + (thoughts_token_count or 0)`. Lỗi: `errors.APIError` với `code in (401, 403)` hoặc `code == 400` mà `status == "INVALID_ARGUMENT"` và chuỗi lỗi có `API_KEY` → thông báo nêu `GEMINI_API_KEY`; `code == 429` → `"Hết hạn mức Gemini (gói free giới hạn lượt/phút và lượt/ngày). Chờ rồi chạy lại, xem hạn mức tại aistudio.google.com/rate-limit."`; `APIError` khác → nêu `code`; `httpx.HTTPError` → không kết nối được Gemini. Không đưa chuỗi lỗi gốc của SDK vào thông báo.
- `.env.example`: thêm `GEMINI_API_KEY=AIza-xxx` sau `OPENAI_API_KEY`; comment của `NOIDI_LLM_PROVIDER` liệt kê `anthropic (mặc định), openai, gemini`. `architecture.md`: thêm Gemini, model mặc định, cờ `--provider/--model`.
- **Kiểm tra xong bước:** test với client giả có `models.generate_content` ghi kwargs, trả `SimpleNamespace(text, prompt_feedback, candidates=[SimpleNamespace(finish_reason=...)], usage_metadata)`: config có `response_json_schema` không chứa `pattern`, `response_mime_type == "application/json"`, `system_instruction == system`; ánh xạ effort; block_reason; `MAX_TOKENS`; `SAFETY`; text rỗng; JSON hỏng; lỗi khóa, 429, 500 (dựng `errors.ClientError(code, {"error": {"code": code, "status": ..., "message": "SECRET"}})`), `httpx.ConnectError`; thông báo không chứa `SECRET`; `generator_from_env("gemini")` thiếu `GEMINI_API_KEY` → lỗi trước khi tạo client, có khóa → `GeminiScriptGenerator` model `gemini-3.5-flash`; lỗi provider lạ liệt kê cả `gemini`. → `node scripts/agents/verify.mjs pipeline` xanh.
- **AC:** 2 · **Trọng tâm review:** lỗi LLM, thiếu biến, dữ liệu gửi ra ngoài

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca |
| --- | --- | --- | --- |
| AC1 template riêng | unit | `test_lesson_prompts.py` | 6 tổ hợp, đánh dấu Level/Form |
| AC2 schema + tham chiếu | unit | `test_lesson_data.py`, `test_lesson_checks.py` | fixture sạch; mỗi code lỗi |
| AC3 cảnh báo ngưỡng | unit | `test_lesson_checks.py` | duration, sentence-length, wpm, rare-words |
| AC4 nói tự nhiên B1+ | unit | `test_lesson_checks.py`, `test_lesson_prompts.py` | thiếu viết tắt/từ đệm/hỏi lại; độc thoại; A2 |
| AC5 cổng duyệt | unit | `test_lesson_approval.py`, `test_lesson_cli.py` | mã 3 mọi trạng thái chưa duyệt |
| Kỳ vọng ≤ 5 phút | tay | `implement-report.md` | điều phối viên chạy thật (mục 9) |
| Sửa sau duyệt | unit | `test_lesson_approval.py`, `test_lesson_cli.py` | hash lệch → mã 3; `check` báo |
| Chạy lại `script` | unit | `test_lesson_cli.py` | không `--force` → 2, file giữ nguyên |
| Lỗi LLM, không file dở | unit | `test_lesson_generator.py`, `test_lesson_cli.py` | refusal, max_tokens, JSON hỏng, 4 lỗi SDK |
| Dữ liệu gửi ra ngoài | unit | `test_lesson_workflow.py`, `test_lesson_generator.py` | prompt không chứa đường dẫn; kwargs không có khóa |
| Tách từ | unit | `test_lesson_checks.py` | bảng ca |
| Adapter Gemini (bước 10) | unit | `test_lesson_generator.py` | config, finish_reason, lỗi SDK, provider |
| Adapter OpenAI (bước 9) | unit | `test_lesson_generator.py` | kwargs, refusal, incomplete, lỗi SDK, chọn provider |
| Thiếu biến → đóng | unit | `test_lesson_generator.py`, `test_lesson_cli.py` | thiếu khóa → 2; root lạ → 2 |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs pipeline
node scripts/agents/verify.mjs lint types test schema
```

Ngoài sandbox (điều phối viên, cần `ANTHROPIC_API_KEY` trong `.env.local`): `npm run lesson -- new <slug>` cho 3 brief (A2 độc thoại, B1 hội thoại, B2 hội thoại) trong `content/lessons/`, điền brief, `npm run lesson -- script <slug>`; ghi vào `implement-report.md` thời gian (ngưỡng ≤ 300 giây mỗi brief), số lần sửa, token vào/ra, số lỗi/cảnh báo cuối.

## 10. Không được làm

- Không sửa `P/schema.py`, `packages/lesson-schema/**`, app Next.js, `supabase/**`.
- Không thêm thư viện ngoài 5 gói ở mục 2; không chạy `uv add`/`uv sync`.
- Không gọi API Anthropic thật trong test; không đọc `.env.local` thật trong test.
- Không ghi khóa API, nội dung request đầy đủ vào log/stdout.

## 11. Câu hỏi còn mở

(không có)
