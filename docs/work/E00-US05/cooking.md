---
id: E00-US05
status: implemented
implementer: codex
updated: 2026-11-07
pr: https://github.com/votuandi/noidi/pull/16
---

# Cooking · E00-US05 · Spike: kiểm chứng máy chấm phát âm với giọng của bạn

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** CLI Python `spike` trong project uv riêng `spikes/pronunciation/`: chuẩn hóa bản ghi, chấm bằng Azure Pronunciation Assessment và wav2vec2 local, định dạng kết quả chung theo từ, so với đáp án, sinh báo cáo so sánh; pytest không cần mạng/model.

**Không làm:** chạy dữ liệu thật, ADR, sửa `src/`, `pipeline/`, CI, giao diện.

## 2. Chuẩn bị (điều phối viên đã làm)

| Loại | Tên | Phiên bản |
| --- | --- | --- |
| pip (uv, `.venv` đã sync) | typer, pyyaml, numpy, azure-cognitiveservices-speech, cmudict, torch (CPU index), transformers; dev: pytest | xem `spikes/pronunciation/pyproject.toml` |
| env | `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | đã có trong `.env.local` gốc repo (TTS), không thêm biến |
| model | `facebook/wav2vec2-lv-60-espeak-cv-ft` | đã tải vào cache HuggingFace của máy |

### Đã chuẩn bị và sự thật đã kiểm

File đã có — **không sửa** (sai thì báo Chặn):

| Đường dẫn | Nội dung |
| --- | --- |
| `spikes/pronunciation/pyproject.toml`, `uv.lock` | Project uv, script `spike = "noidi_spike.cli:app"`, package `src/noidi_spike` |
| `spikes/pronunciation/config.yaml` | Ngưỡng chốt trước (pre-registration), chi phí, hạn mức. Mọi ngưỡng/giá đọc từ đây, không hard-code |
| `spikes/pronunciation/data/sentences.json` | 20 câu `s01`–`s20`, mỗi câu `planned_errors[] {index, word, type, note}`; `type ∈ final_consonant\|stress\|choppy\|other`; `choppy` có `index: null` |
| `spikes/pronunciation/tests/fixtures/azure_sample.json` | JSON thật của Azure cho câu "Hi Minh. Do you have a minute to talk about the sign-up form?" (TTS, không phải giọng người dùng) |

Sự thật đã kiểm:

- **Không dùng `AutoProcessor`/tokenizer của model**: `Wav2Vec2PhonemeCTCTokenizer` đòi gói `phonemizer` (không cài). Dùng `Wav2Vec2FeatureExtractor.from_pretrained(id)` + `Wav2Vec2ForCTC.from_pretrained(id).eval()`, nhãn đọc từ `json.load(open(huggingface_hub.hf_hub_download(id, "vocab.json")))` (token → id, 392 mục). Blank CTC là `<pad>` id 0 = `model.config.pad_token_id`. Token đặc biệt `<s> </s> <unk>` bỏ qua khi giải mã.
- Giải mã tham lam: `argmax` từng khung, gộp khung liên tiếp cùng id, bỏ blank; giữ chỉ số khung đầu tiên của mỗi token. 1 khung = `config.oss.frame_sec` (0.02 s). Đầu ra mẫu: `h aɪ m ɪ ŋ d uː j uː h æ v ɐ m ɪ n ɪ t t ə t ɔ k ...`. CPU i5-10400: 5 s audio ≈ 0.9 s suy luận (6 thread), nạp model ≈ 17 s.
- Azure SDK 1.53.0 (`.venv/.../azure/cognitiveservices/speech/speech.py:3762`): `PronunciationAssessmentConfig(reference_text=..., grading_system=PronunciationAssessmentGradingSystem.HundredMark, granularity=PronunciationAssessmentGranularity.Phoneme, enable_miscue=True)`; `cfg.phoneme_alphabet = "IPA"`; `cfg.enable_prosody_assessment()`; `cfg.apply_to(recognizer)`. `SpeechConfig(subscription, region)`, `speech_recognition_language = locale`, `AudioConfig(filename=wav)`, `recognizer.recognize_once()`. JSON: `json.loads(result.properties.get(PropertyId.SpeechServiceResponse_JsonResult))`. Lỗi: `result.reason != ResultReason.RecognizedSpeech` → `result.cancellation_details.error_details` (có thể chứa chi tiết request — chỉ ghi `reason` + 200 ký tự đầu, không bao giờ ghi khóa).
- JSON Azure: `NBest[0].PronunciationAssessment {AccuracyScore, FluencyScore, ProsodyScore, CompletenessScore, PronScore}`; `NBest[0].Words[] {Word (chữ thường, bỏ dấu câu, giữ "sign-up"), Offset, Duration (đơn vị 100 ns), PronunciationAssessment {AccuracyScore, ErrorType, Feedback.Prosody.Break.ErrorTypes[]}, Phonemes[] {Phoneme (IPA), PronunciationAssessment.AccuracyScore}}`. `ErrorType ∈ None|Omission|Insertion|Mispronunciation|UnexpectedBreak|MissingBreak|Monotone`; từ `Insertion` không có trong câu tham chiếu. Độ trễ đo thử: 1.5–1.7 s/câu 5 s.
- `cmudict.dict()` → `dict[str, list[list[str]]]` khóa chữ thường, ARPAbet có số trọng âm (`fixed → [['F','IH1','K','S','T']]`); có `we're`, `can't`, `gonna`, `api`. Cả 20 câu không có từ ngoài từ điển; `sign-up` không có → tách theo `-` rồi nối.
- `.env.local` đọc theo quy ước `pipeline/src/noidi_pipeline/env.py` (bỏ dòng `#`, `KEY=VALUE`, bỏ ngoặc kép, không ghi đè biến có sẵn). Chép logic, không import `pipeline`.

## 3. Bản đồ thay đổi

Gốc: `spikes/pronunciation/`. Package: `src/noidi_spike/`.

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/noidi_spike/{env,paths,models,text}.py` | tạo | env, đường dẫn, kiểu dữ liệu, tách từ | 1 |
| `src/noidi_spike/phones.py`, `align.py` | tạo | bảng âm vị, căn chuỗi | 2 |
| `src/noidi_spike/azure_provider.py` | tạo | adapter Azure + parse JSON | 3 |
| `src/noidi_spike/oss_provider.py` | tạo | adapter wav2vec2 + chấm từ chuỗi âm | 4 |
| `src/noidi_spike/audio.py`, `labels.py` | tạo | ffmpeg, tên bản ghi, đáp án | 5 |
| `src/noidi_spike/metrics.py`, `report.py` | tạo | chỉ số, báo cáo | 6 |
| `src/noidi_spike/cli.py` | tạo | lệnh Typer | 7 |
| `tests/test_*.py` | tạo | pytest | 1–7 |
| `README.md` (trong spike) | tạo | cách chạy, quy trình ghi âm/đánh dấu | 7 |
| `.gitignore` (gốc repo) | sửa | thêm `spikes/pronunciation/recordings/` | 5 |

## 4. Dữ liệu (file, không DB)

- `data/labels.json` (sinh bởi `labels-init`, người kiểm sửa tay): `{"version":1, "recordings": {"s01-correct": {"errors": [], "checked": false, "notes": ""}, "s01-error": {"errors": [{"index":3,"word":"fixed","type":"final_consonant"}], "checked": false, "notes": ""}}}`. 40 khóa `sNN-correct|error`. `error` lấy từ `planned_errors` (bỏ `note`); `correct` rỗng.
- `results/<provider>/<recording_id>.json`: `AssessResult` dạng JSON, giữ `raw` (Azure: JSON gốc để tính lại; OSS: `{"tokens": [[token, khung], ...]}`).
- `results/summary.json`, `results/report.md`: sinh bởi `report`.

## 5. Hợp đồng nội bộ

```python
# models.py — dataclass(slots=True); to_dict()/from_dict() cho JSON
ErrorType = Literal["none","mispronunciation","omission","oov"]
class PhoneResult: phone: str (IPA); score: float | None
class WordResult:
    index: int; word: str; score: float | None; error_type: ErrorType
    flagged: bool; start_ms: int | None; end_ms: int | None
    phones: list[PhoneResult]; break_before: bool   # ngắt bất thường trước từ này
class AssessResult:
    provider: Literal["azure","oss"]; recording_id: str | None; text: str
    latency_ms: int | None; words: list[WordResult]; overall: dict[str, float]
    error: str | None; raw: dict | None
```

`words` luôn dài đúng `len(tokenize(text))`, `index` = vị trí trong `tokenize(text)` — một bộ tách từ duy nhất cho đáp án và hai bên.

## 6. UI spec

Không có giao diện. Bảng in ra terminal ở bước 7.

## 7. Các bước thực hiện

Kiểm tra mọi bước: `cd spikes/pronunciation && .venv/bin/python -m pytest -q` (offline, không mạng, không nạp model).

### Bước 1 — nền: env, đường dẫn, kiểu, tách từ

- [x] Xong
- **Tạo ra:** `load_env(repo_root: Path) -> None`; `paths.SPIKE_DIR` (thư mục `spikes/pronunciation`, tính từ `__file__`), `REPO_ROOT`, `DATA_DIR`, `RESULTS_DIR`, `RECORDINGS_RAW = recordings/raw`, `RECORDINGS_WAV = recordings/wav`; `load_config() -> dict` (yaml `config.yaml`); `load_sentences() -> dict[str, Sentence]`; các kiểu mục 5; `tokenize(text: str) -> list[str]`: chữ thường, tách khoảng trắng, bỏ ký tự ngoài `[a-z0-9]` ở đầu/cuối mỗi từ, bỏ từ rỗng (giữ `'` và `-` bên trong).
- **Test** `test_text.py`: `"Wait, do you mean this coming Friday or next Friday?"` → 10 từ, `friday` ở 6 và 9; `"I'll drop ... Slack channel."` giữ `i'll`; `"sign-up form?"` → `["sign-up","form"]`; mọi `planned_errors[].index` của `sentences.json` trỏ đúng `word`.
- **AC:** nền cho mọi AC.

### Bước 2 — âm vị và căn chuỗi

- [x] Xong
- **Tạo ra:**
  - `align(ref: Sequence[T], hyp: Sequence[U], equal: Callable[[T,U],bool]) -> list[tuple[Literal["match","sub","del","ins"], int|None, int|None]]` — Levenshtein chi phí 1 cho sub/del/ins, truy vết; hòa thì ưu tiên `match` > `sub` > `del` > `ins`.
  - `ARPA_TO_IPA: dict[str,str]` (39 âm, để hiển thị: AA ɑ, AE æ, AH ʌ (stress 0 → ə), AO ɔ, AW aʊ, AY aɪ, B b, CH tʃ, D d, DH ð, EH ɛ, ER ɝ (stress 0 → ɚ), EY eɪ, F f, G ɡ, HH h, IH ɪ, IY i, JH dʒ, K k, L l, M m, N n, NG ŋ, OW oʊ, OY ɔɪ, P p, R ɹ, S s, SH ʃ, T t, TH θ, UH ʊ, UW u, V v, W w, Y j, Z z, ZH ʒ).
  - `MODEL_TO_ARPA: dict[str, tuple[str,...]]` — token model → âm ARPAbet: `n N, s S, t T, ə AH, l L, a AA, i IY, k K, d D, m M, ɛ EH, ɾ DX, e EY, ɪ IH, p P, o OW, ɐ AH, z Z, ð DH, f F, j Y, v V, b B, ɹ R, r R, ʁ R, ʊ UH, iː IY, w W, ʌ AH, u UW, ɡ G, æ AE, aɪ AY, ʃ SH, h HH, ɔ AO, ɑː AA, ŋ NG, ɚ ER, eɪ EY, uː UW, oʊ OW, ᵻ IH, eː EY, θ TH, aʊ AW, oː OW, ɜ ER, ɑ AA, dʒ JH, əl AH L, ɜː ER, ʒ ZH, tʃ CH, ɔː AO, ɑːɹ AA R, ɔːɹ AO R, oːɹ AO R, ʔ Q, iə IY AH, ɛɹ EH R, ɪɹ IH R, ʊɹ UH R, ɔɪ OY, aɪɚ AY ER, aɪə AY AH, ju Y UW, ɫ L, n̩ AH N, l̩ AH L, ɒ AA, əʊ OW, ɛː EH`. Token khác → `("?",)` và đếm vào `unmapped`.
  - `RefPhone(arpa: str, stress: int | None, word_index: int)`; `reference_phones(words: list[str]) -> list[list[RefPhone] | None]` — CMUdict cách đọc đầu tiên; từ có `-` tách và nối; không có → `None` (oov).
  - `phone_equal(ref: RefPhone, hyp: str) -> bool`: bằng nhau; hoặc cả hai thuộc `{AA, AO}`; hoặc hyp `DX` và ref ∈ `{T, D}`; hoặc ref là nguyên âm stress 0 thuộc `{AH, IH, EH, UH, IY, ER}` và hyp ∈ `{AH, IH, ER}`.
- **Test** `test_phones.py`, `test_align.py`: `reference_phones(["sign-up"])` = S AY N AH P; `phone_equal` cho `ɾ`↔T, AO↔AA, schwa; `align("kitten","sitting")` ra đúng 3 thao tác không match; ref rỗng → toàn `ins`.

### Bước 3 — Azure

- [x] Xong
- **Dùng:** `tokenize`, `align`, kiểu mục 5, `config["azure"]`.
- **Tạo ra:** `parse_azure_json(j: dict, text: str, cfg: dict) -> tuple[list[WordResult], dict[str,float]]` (thuần, có test) và `assess_azure(wav: Path, text: str, cfg: dict, recording_id: str | None = None) -> AssessResult`.
- **Làm gì:** bỏ từ `ErrorType == "Insertion"`; còn lại gán tuần tự vào `tokenize(text)`; nếu số lượng lệch thì `align` theo chuỗi từ (equal = so chữ) và từ không khớp coi là `omission`. `error_type` = `ErrorType.lower()` nếu là `mispronunciation|omission`, ngược lại `none`. `flagged = ErrorType in cfg.flag_error_types or AccuracyScore < cfg.word_score_threshold`. `break_before = cfg.break_error_type in Feedback.Prosody.Break.ErrorTypes`. `start_ms = Offset // 10_000`, `end_ms = (Offset+Duration) // 10_000`. Phones lấy `Phoneme` + `AccuracyScore`. `overall` = 5 điểm của `NBest[0].PronunciationAssessment`. `latency_ms` đo bằng `time.perf_counter()` quanh **riêng** `recognize_once()` (tạo recognizer trước). Mọi ngoại lệ hoặc không nhận dạng → `AssessResult(error=..., words=[], latency_ms=None)`; không ném ra ngoài; chuỗi lỗi không chứa giá trị `AZURE_SPEECH_KEY`. Thiếu `AZURE_SPEECH_KEY`/`REGION` → `error="thiếu AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION"`. Chỉ gửi audio + câu tham chiếu.
- **Test** `test_azure.py` (dùng fixture): 13 từ, không từ nào flagged, `overall["AccuracyScore"] == 90`; biến thể chèn một từ `Insertion` vào giữa → vẫn 13 từ, chỉ số không trượt; biến thể đổi `minute` thành `Mispronunciation` → flagged; `AccuracyScore` 55 → flagged; `UnexpectedBreak` ở `talk` → `break_before`; adapter với SDK giả ném lỗi chứa khóa → `error` không chứa khóa.
- **AC:** bảng so sánh (Azure), kết quả theo từ.

### Bước 4 — mã nguồn mở

- [x] Xong
- **Dùng:** `reference_phones`, `phone_equal`, `align`, `MODEL_TO_ARPA`, `ARPA_TO_IPA`.
- **Tạo ra:** `score_from_tokens(text: str, tokens: list[tuple[str,int]], cfg: dict) -> tuple[list[WordResult], dict[str,float]]` (thuần; `tokens` = (token model, khung đầu)) và `class OssScorer: __init__(cfg)` (nạp model một lần, `import torch, transformers` **bên trong** `__init__` để test không nạp), `assess(wav: Path, text: str, recording_id=None) -> AssessResult`.
- **Làm gì:** đổi token → chuỗi ARPAbet (token nhiều âm thì mọi âm cùng khung). `align(ref_flat, hyp, phone_equal)`. Âm chèn gán cho từ của âm chuẩn đứng trước (đầu câu → từ đầu). Mỗi từ: `score = 100 × match / (len(ref) + ins)`; `error_type`: toàn `del` → `omission`, có lỗi → `mispronunciation`, không → `none`, oov → `oov` (`score=None`, `flagged=False`). `flagged = score < cfg.word_score_threshold or (cfg.flag_final_consonant and âm chuẩn cuối là phụ âm và thao tác trên nó là del/sub)`. Thời điểm từ = khung match/sub đầu → cuối (+1 khung) × `frame_sec`; từ toàn del → `None`. `break_before` = khoảng từ `end_ms` từ trước (có thời điểm gần nhất) đến `start_ms` ≥ `pause_ms`. Phones: âm chuẩn đổi IPA, `score` 100 nếu match, 0 nếu khác. `overall = {"AccuracyScore": trung bình score từ không oov, "unmapped": số token "?"}`. `assess`: đọc WAV 16 kHz mono bằng `wave` + numpy (float32 /32768), sai định dạng → `error`; `latency_ms` đo từ đọc file đến xong `score_from_tokens`; ngoại lệ → `error`.
- **Test** `test_oss.py` (tokens dựng tay, không model): câu `"I fixed the bug"` với chuỗi đúng → không flagged; bỏ `t` cuối `fixed` → `fixed` flagged dù score ≥ 70; khoảng lặng 400 ms trước `bug` → `break_before`; token lạ → `unmapped == 1`; từ oov (`"I fixed qzxv"`) → `oov`, không flagged.

### Bước 5 — bản ghi và đáp án

- [x] Xong
- **Tạo ra:** `parse_recording_name(name: str) -> tuple[str, Literal["correct","error"]] | None` (regex `^(s\d{2})-(correct|error)\.(wav|m4a|mp3|ogg|webm|aac|flac)$`, không phân biệt hoa thường phần đuôi); `expected_ids(sentences) -> list[str]` (40 id); `prepare(raw_dir, wav_dir) -> PrepareReport{converted, invalid_names, unknown_sentences, missing}` — ffmpeg `-y -loglevel error -i src -ac 1 -ar 16000 -c:a pcm_s16le dst`, `FileNotFoundError` của ffmpeg → báo lỗi rõ; `init_labels(sentences, path, force=False)` (không ghi đè nếu đã có, trừ `force`); `load_labels(path) -> dict`.
- Thêm `spikes/pronunciation/recordings/` vào `.gitignore` gốc (gần dòng `content/lessons/*/audio/*.wav`).
- **Test** `test_audio.py`, `test_labels.py`: tên hợp lệ/không hợp lệ (`s7-correct.m4a`, `s07-ok.m4a`); `s21-error.m4a` → `unknown_sentences`; thiếu file → `missing` liệt kê đủ; `init_labels` sinh 40 khóa, `s04-error` có lỗi `choppy` `index: null`; không ghi đè khi đã có.

### Bước 6 — chỉ số và báo cáo

- [x] Xong
- **Tạo ra:** `evaluate(results: dict[str, AssessResult], labels: dict, sentences, cfg, provider: str, word_threshold: float | None = None) -> dict` và `render_report(summaries: dict[str, dict], cfg, generated_at: str) -> str`.
- **Quy tắc (giữ đúng):**
  - Lỗi theo từ được phát hiện ⇔ từ cùng `index` có `flagged`. Lỗi `choppy` phát hiện ⇔ `số từ break_before (trừ từ đầu) / (n_từ − 1) ≥ cfg.choppy.min_break_fraction`.
  - Báo nhầm: từ không có trong `errors` của bản ghi đó, không oov, mà `flagged`. Tỷ lệ = báo nhầm / tổng từ không lỗi không oov; tính chung và riêng cho bản `correct`.
  - Bản ghi có `error` hoặc thiếu kết quả: không tính vào tỷ lệ, đếm `failed` + liệt kê id.
  - `word_threshold` khác `None` → tính lại `flagged` với ngưỡng điểm đó (giữ luật loại lỗi/phụ âm cuối) — dùng cho đường quét.
  - p50/p95: nearest-rank (`ceil(p×n)`) trên `latency_ms` các bản thành công.
  - Chi phí/người/tháng: Azure `phút × days / 60 × usd_per_audio_hour`; OSS `server_usd_month / learners_per_server` (không đổi theo phút).
  - Trả về: `detected, total, rate, by_type{type:{detected,total,rate}}, false_positive{count,total,rate,correct_only_rate}, latency{p50,p95,n}, cost{"5":..,"15":..}, free_tier, failed[], oov_words, unmapped_tokens, pass{detection: bool, latency: bool}`.
- **Báo cáo** `report.md` (tiếng Việt): tiêu đề, thời điểm sinh, số bản ghi/`checked` của đáp án; **Bảng so sánh** cột `Nhà cung cấp | Phát hiện lỗi cố tình | Báo nhầm | p50 | p95 | Chi phí/người/tháng (5 phút/ngày) | (15 phút/ngày) | Hạn mức miễn phí | Đạt ngưỡng` — tỷ lệ ghi kèm số tuyệt đối `34/40 (85%)`, độ trễ giây 2 chữ số, tiền `$3.25`; bảng **Theo loại lỗi** (Âm cuối, Trọng âm, Đọc rời, Âm khác); bảng **Quét ngưỡng (tham khảo)** từ `cfg.sweep`; mục **Ghi chú**: bản ghi lỗi, từ oov, token không ánh xạ, `checked: false` còn bao nhiêu (≠ 0 → dòng cảnh báo "Đáp án chưa được người kiểm xác nhận").
- **Test** `test_metrics.py`, `test_report.py`: bộ dữ liệu giả 2 bản ghi → rate, by_type, báo nhầm đúng số; choppy 3/4 chỗ ngắt → phát hiện, 1/4 → không; p95 của `[100..2000 bước 100]` = 1900; chi phí Azure 5 phút = 3.25; bản ghi `error` vào `failed`; report có đủ tiêu đề cột và cảnh báo `checked`.
- **AC:** bảng so sánh, ngưỡng.

### Bước 7 — CLI và README

- [x] Xong
- **Dùng:** mọi hàm trên.
- **Lệnh Typer** (`cli.py`, `app = typer.Typer()`; `load_env(REPO_ROOT)` ở callback):
  - `labels-init [--force]`.
  - `prepare` → in số file đã đổi, tên sai, câu lạ, danh sách thiếu; tên sai hoặc câu lạ → exit 1.
  - `run --provider azure|oss [--only <id>]... [--force]` → chạy mọi WAV trong `recordings/wav/` (hoặc `--only`), lưu `results/<provider>/<id>.json`; bỏ qua file đã có trừ `--force`; OSS nạp model một lần và chạy 1 lần làm nóng không tính; in tiến độ một dòng/bản ghi.
  - `run --provider X --file <đường dẫn> (--text "<câu>" | --sentence sNN)` → file không phải WAV 16 kHz mono thì chuẩn hóa vào thư mục tạm; in bảng kết quả theo từ và không lưu. Thiếu cả `--text` và `--sentence` → exit 2.
  - `report` → đọc `results/`, `data/labels.json`, ghi `results/summary.json` + `results/report.md`, in đường dẫn.
- **Bảng in theo từ** (`format_word_table(result: AssessResult) -> str`, chữ thuần): cột `# | Từ | Điểm | Lỗi | Ngắt trước | Âm vị (IPA:điểm)`, dòng cuối điểm tổng + độ trễ; `error` → in lỗi, exit 1.
- **README.md**: cài (`uv sync`), quy trình ghi âm (tên `sNN-correct|error.<đuôi>` vào `recordings/raw/`, đọc theo cột `note` của `sentences.json`), người kiểm sửa `data/labels.json` và đặt `checked: true`, thứ tự lệnh, lệnh chạy lại 1 bản ghi, ghi chú dữ liệu gửi Azure (audio + câu tham chiếu) và bản ghi không commit.
- **Test** `test_cli.py` (`typer.testing.CliRunner`, monkeypatch provider giả): `run --file x.wav --sentence s01` in bảng có `fixed`; thiếu `--text/--sentence` → exit 2; `prepare` với tên sai → exit 1.
- **AC:** Kỳ vọng "chạy lại script trên 1 bản ghi và thấy kết quả theo từ".

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca |
| --- | --- | --- | --- |
| Bảng so sánh, ngưỡng | unit | `test_metrics.py`, `test_report.py` | bước 6 |
| Chạy lại 1 bản ghi theo từ | unit | `test_cli.py` | `run --file` |
| Lệch chỉ số từ (dấu câu, viết tắt, Insertion) | unit | `test_text.py`, `test_azure.py` | bước 1, 3 |
| Từ ngoài CMUdict | unit | `test_oss.py` | oov |
| Sai định dạng/tên bản ghi | unit | `test_audio.py` | bước 5 |
| Azure lỗi mạng/429, không lộ khóa | unit | `test_azure.py` | SDK giả ném lỗi |
| Chỉ gửi audio + câu | review | `azure_provider.py` | — |
| Ngưỡng chốt trước | review git | `config.yaml` commit trước kết quả | — |

## 9. Lệnh xác minh cuối

```bash
cd spikes/pronunciation && .venv/bin/python -m pytest -q     # mọi test xanh, < 10 s, không mạng
node scripts/agents/verify.mjs lint types test                # web không đổi, vẫn xanh
```

Ngoài sandbox (điều phối viên): `.venv/bin/spike run --provider oss --file <wav TTS mẫu> --text "..."` và `--provider azure` trên cùng file để thấy bảng thật.

## 10. Không được làm

- Không sửa file ở mục 2 (pyproject, uv.lock, config.yaml, sentences.json, fixture), không thêm thư viện, không `uv add`.
- Không đụng `src/`, `pipeline/`, `packages/`, CI, `.env*`.
- Không hard-code ngưỡng/giá; không import `torch`/`transformers` ở cấp module.
- Không ghi khóa Azure ra log/kết quả; không commit gì trong `recordings/`.

## 11. Câu hỏi còn mở

(không có)
