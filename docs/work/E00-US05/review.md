---
id: E00-US05
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-07
---

# Review · E00-US05 · vòng 2 (vòng 1 ở dưới)

## Tóm tắt

Công cụ đo chạy được và đúng spec ở hầu hết các điểm: một bộ tách từ dùng chung, bỏ từ Insertion của Azure, oov không tính vào báo nhầm, p95 nearest-rank đúng, chi phí đúng công thức, ngưỡng đọc từ `config.yaml` (commit `070e8f5`, trước code), khóa được che trước khi cắt chuỗi, `recordings/` đã gitignore. Việc dời bước đo sang E06-US01 có ghi ở cả story, E06-US01 và ADR, và ADR ghi "Chưa đo" đúng sự thật. Có 3 lỗi mức major. (1) `recognize_once()` có thể cắt các bản "đọc rời" ở khoảng lặng đầu tiên, làm sai đúng phép đo quyết định ở E06-US01. (2) ADR thiếu mục Azure lưu hay không lưu giọng nói, là dòng bắt buộc trong Trọng tâm review của plan. (3) ADR nêu "có điểm trọng âm" làm lý do chọn Azure mà không ghi rủi ro: 9/36 lỗi dự định là trọng âm, nếu Azure không đánh dấu được thì trần phát hiện chỉ còn 75%, dưới mức 80%.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Bảng so sánh: tỷ lệ phát hiện, p95, chi phí 15 phút/ngày, hạn mức miễn phí | đạt một phần (công cụ có; số liệu phát hiện hoãn) | `report.py:11-17` sinh đủ cột; `metrics.py:61-76`; test `test_metrics.py::test_metrics`, `test_report.py`. ADR `docs/adr/0002-may-cham-phat-am.md` mục "Số liệu đã có": chi phí $3,25/$9,75 khớp `config.yaml:38` (5×30/60×1,30); hạn mức F0 có ghi chú trung thực; tỷ lệ phát hiện ghi "Chưa đo"; p95 chỉ dựa trên 3 lần đo bằng TTS, có ghi "cần đo trên 40 bản" |
| Ngưỡng ≥ 80% và p95 ≤ 3 s | không kiểm được, hoãn sang E06-US01 | Ngưỡng ở `config.yaml:4-6`, xét ở `metrics.py:74-75`, không hard-code. Chưa có dữ liệu giọng thật, theo quyết định ngày 2026-11-07 |
| ADR ghi lựa chọn, lý do, dự phòng | đạt, kèm phát hiện #2 và #3 | ADR mục "Quyết định" 1–4, trạng thái "tạm chấp nhận", điều kiện chuyển sang "chấp nhận" |
| Timebox 8 giờ | không kiểm được | Các commit từ 14:53 đến 16:04 ngày 2026-11-07 |
| Kỳ vọng: chạy lại script trên 1 bản ghi, thấy kết quả theo từ | đạt (bằng audio TTS) | `cli.py:106-122`, `format_word_table` `cli.py:26-35`; test `test_cli.py`; điều phối viên đã chạy thật trên TTS (implement-report) |
| Việc dời bước ghi âm được ghi đúng chỗ | đạt | `docs/plan/stories/E00-US05.md` (Thay đổi 2026-11-07); `docs/plan/stories/E06-US01.md:47-52` có đủ 40 bản, người kiểm và các lệnh `prepare/run/report`, cùng điều kiện đổi ADR; ADR mục Bối cảnh và Quyết định 4 |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | ĐẠT (web); pytest spike 25 đạt, offline |
| build | ĐẠT (cả schema, seed, skills, pipeline) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `spikes/pronunciation/src/noidi_spike/azure_provider.py:56` | `recognize_once()` dừng ở "single utterance… determined by listening for silence" (docstring SDK `speech.py:1212`). Bốn bản `error` loại choppy (s04, s09, s12, s15) cố tình "ngắt sau mỗi từ". Nếu khoảng ngắt vượt ngưỡng lặng phân đoạn mặc định, Azure chỉ chấm phần đầu câu. Khi đó các từ sau bị Omission nên bị `flagged`, làm tăng báo nhầm; không có `UnexpectedBreak` ở các từ sau, nên đọc rời không được phát hiện. Phép đo quyết định ở E06-US01 sẽ sai mà không ai thấy. Fixture TTS không có khoảng lặng nên test không bắt được. | Thêm `azure.segmentation_silence_ms` (ví dụ 3000, trong khoảng [100, 5000]) vào `config.yaml` **trước khi có dữ liệu thật**. Gọi `speech_config.set_property(speech.PropertyId.Speech_SegmentationSilenceTimeoutMs, str(...))`, hoặc chuyển sang nhận dạng liên tục rồi gộp `Words`. Thêm kiểm tra: số từ không Omission < 50% số từ tham chiếu thì ghi cảnh báo vào kết quả. Thêm test SDK giả xác nhận property đã đặt. Kiểm tay: dùng audio TTS, chèn 1 s lặng giữa mỗi từ bằng ffmpeg, rồi xem `Words` còn đủ không. | điều phối viên | đã sửa: `config.yaml` `segmentation_silence_ms: 3000`, `azure_provider.py:48`, test `test_segmentation_silence_is_set`. Chưa có cảnh báo "phần lớn Omission", chấp nhận |
| 2 | major | `docs/adr/0002-may-cham-phat-am.md` mục "Hệ quả" | Plan mục 8 (dòng "Dữ liệu SDK tự gắn") yêu cầu ADR ghi Azure xử lý giọng nói ra sao (lưu hay không lưu) theo tài liệu chính thức. ADR chỉ ghi "Chính sách riêng tư (E07-US04) phải nêu…", không trả lời câu hỏi. | Thêm mục "Dữ liệu": chấm thời gian thực có lưu audio/transcript hay không, có bật logging phía dịch vụ không (mặc định tắt), vùng xử lý `southeastasia`, telemetry của SDK. Ghi link tài liệu Microsoft (data privacy của Speech service) và ngày tra. | điều phối viên | đã sửa: ADR mục Hệ quả trích tài liệu Microsoft, có link và ngày tra |
| 3 | major | `docs/adr/0002-may-cham-phat-am.md` mục "Số liệu đã có" (dòng Mức chi tiết) và "Quyết định" 1 | ADR nêu "Có điểm trọng âm và ngữ điệu" làm lý do chọn Azure. Kết quả theo từ của Azure không có loại lỗi trọng âm; `parse_azure_json` chỉ bắt được trọng âm khi Azure trả `Mispronunciation` hoặc `AccuracyScore < 60`. ProsodyScore tính trên cả câu. `sentences.json` có 9/36 lỗi dự định loại `stress`. Nếu Azure không đánh dấu các lỗi này, trần phát hiện là 27/36 = 75%, dưới mức 80%. ADR chưa nêu rủi ro này. | Sửa dòng "Mức chi tiết": nói rõ trọng âm chỉ có ở điểm ngữ điệu cấp câu và điểm âm tiết/âm vị, không có loại lỗi trọng âm cấp từ. Thêm vào "Hệ quả" hoặc Quyết định 4: rủi ro trần 75% và cách xử lý nếu xảy ra (đọc thêm `Syllables[].AccuracyScore`, hoặc báo riêng tỷ lệ cho nhóm không phải trọng âm). | điều phối viên | đã sửa: ADR sửa mức chi tiết, lý do chọn, thêm mục "Rủi ro đã biết" (trần 75%) |
| 4 | minor | `spikes/pronunciation/src/noidi_spike/azure_provider.py:14-16` | Khi số từ lệch, từ tham chiếu không khớp chữ (`sub`) giữ mặc định `omission, flagged=True`. Lệch do cách tách từ (Azure tách hoặc đổi chữ một từ) vì thế bị tính là "phát hiện" hoặc báo nhầm. Khi số từ bằng nhau thì ghép theo vị trí, không so chữ. | Luôn `align` (rẻ). Chỉ coi là `omission` khi thao tác là `del`; với `sub` thì so lỏng (bỏ `'`/`-`) hoặc đánh dấu không chấm được (không flagged, liệt kê như oov). Thêm test với `Word` khác chữ. | điều phối viên | đã sửa: `azure_provider.py:18` chỉ `del` là omission |
| 5 | minor | `spikes/pronunciation/src/noidi_spike/oss_provider.py:46-52` | Âm của từ oov không có âm chuẩn, nên thành `ins` và bị gán cho từ đứng trước. Từ đó bị báo sai: `score_from_tokens('I fixed qzxv', …)` cho `fixed` 50 điểm, `flagged=True`. Test `test_pause_unknown_oov` chỉ kiểm từ oov. Không ảnh hưởng 20 câu hiện tại (không có từ oov), nhưng gặp khi dùng `--text` có tên riêng. | Âm chèn nằm giữa từ k và từ k+2 với từ k+1 là oov thì gán cho từ oov (bị bỏ qua). Thêm test: âm của từ oov không làm từ bên cạnh bị `flagged`. | điều phối viên | đã sửa: `oss_provider.py:59-62`; chạy tay các ca biên (oov cuối câu, hai oov liền nhau, oov đầu câu, từ trước oov bị del hết vẫn flagged) đều đúng; test `test_oov_phones_do_not_penalise_previous_word` |
| 6 | minor | `spikes/pronunciation/config.yaml:23`, `oss_provider.py:61,70` | Luật `score < 70` không đánh dấu được một lỗi thay hoặc chèn âm trong từ ≥ 4 âm vị (điểm ≥ 75–80). 3/4 lỗi loại `other` vì thế không thể phát hiện ở bên OSS: `without` /ð/→/t/ (80), `wednesday` chèn /d/ (≈86), `slack` chèn nguyên âm (80). Đây là lỗi thiết kế luật đã chốt trước, nhưng hiện chưa có dữ liệu thật nên vẫn còn sửa hợp lệ được. | Trước khi ghi âm ở E06-US01, cân nhắc thêm luật kiểu `flag_final_consonant` (`flag_consonant_error`: phụ âm bị thay hoặc có âm chèn thì đánh dấu), commit riêng có ngày. Không thì ghi rõ giới hạn này trong ADR, cạnh câu "không chấm được trọng âm". | điều phối viên | giữ nguyên ngưỡng, đồng ý với phản biện (pre-registration); giới hạn đã ghi ở ADR mục Rủi ro |
| 7 | nit | `spikes/pronunciation/src/noidi_spike/phones.py:28-41`, `oss_provider.py:17-32` | Đã kiểm cách chọn biến thể CMUdict khớp nhất: các từ có lỗi dự định nhiều biến thể (`the`, `updated`, `without`, `required`, `wednesday`) không có biến thể nào trùng với lỗi đó (biến thể của `updated`/`required` đều giữ /d/ cuối, của `without` là TH/DH, không có T). Không che lỗi dự định. | Thêm vào test `test_variant_does_not_hide_dropped_final` một ca lặp qua `sentences.json` để khóa điều kiện này khi đổi câu. | điều phối viên | đã sửa: `test_planned_errors_not_hidden_by_variants` |
| 8 | nit | `.gitignore` | `spikes/pronunciation/results/` chưa gitignore và cũng chưa có quy ước có commit hay không. `raw` chứa văn bản nhận dạng và mốc thời gian giọng của người ghi, không có khóa. | Ghi quy ước trong README: commit `report.md`/`summary.json` làm bằng chứng cho ADR, ignore `results/*/`. | điều phối viên | hoãn sang E06-US01, đồng ý |
| 9 | nit | working tree | `content/lessons/clarify-requirement-b1/script.{json,md}` đang sửa và `audio/` chưa theo dõi. Các thay đổi này không thuộc story (có lẽ sinh ra khi chạy TTS mẫu). | Không commit cùng story; revert hoặc xử lý ở story bài học. | điều phối viên | không còn áp dụng ở diff; working tree vẫn còn thay đổi `content/`, không được commit cùng story |

Đã kiểm, không có lỗi:

- `nearest_rank` (`metrics.py:11-12`) không lệch do số thực với n từ 1 đến 200.
- Bản ghi lỗi hoặc thiếu kết quả không vào p95, được liệt kê ở `failed`.
- `choppy` tính trên `n_words - 1` và bỏ từ đầu.
- Báo nhầm bỏ từ oov và từ có lỗi.
- Đường quét ngưỡng tính lại từ `raw`, không sửa kết quả gốc (`test_threshold_replays_without_mutation`).
- Khóa được thay bằng `[REDACTED]` trước khi cắt 200 ký tự (`azure_provider.py:66`). Chỉ gửi audio và câu tham chiếu.
- `torch`/`transformers` chỉ được import trong `__init__`.

Mốc diff của vòng này: `origin/main..e2c7dae`.

## Kiểm tra UI

Không áp dụng (spike, không có giao diện).

## Phản hồi của điều phối viên (sau vòng 1, mốc e2c7dae)

Đã kiểm chứng từng phát hiện trước khi sửa:

| # | Mức | Kết quả |
| --- | --- | --- |
| Major 1 — `recognize_once` cắt câu đọc rời | major | Đã sửa: `azure.segmentation_silence_ms: 3000` trong `config.yaml` (bổ sung trước khi có dữ liệu thật), đặt `PropertyId.Speech_SegmentationSilenceTimeoutMs`; test `test_segmentation_silence_is_set`. Gọi thật Azure vẫn chạy (1817 ms). Chưa thêm cảnh báo "phần lớn câu bị Omission" — báo nhầm ở bản `correct` trong báo cáo đã lộ ra trường hợp này |
| Major 2 — ADR thiếu chuyện Azure lưu giọng | major | Đã sửa: ADR mục Hệ quả trích tài liệu Data and Privacy for Speech to text (không lưu, xử lý trong bộ nhớ, mã hóa khi truyền) |
| Major 3 — ADR nói Azure "có điểm trọng âm" | major | Đúng. Đã sửa lý do chọn, bảng mức chi tiết, thêm mục Rủi ro (trần 27/36 = 75%) |
| Minor — lệch số từ ở Azure | minor | Đã sửa: khi phải căn, từ khác chữ (`sub`) vẫn ghép theo vị trí, chỉ `del` là omission |
| Minor — âm của từ oov phạt từ trước | minor | Đã sửa + test `test_oov_phones_do_not_penalise_previous_word` |
| Minor — luật điểm < 70 bỏ lỡ lỗi "âm khác" | minor | Không đổi ngưỡng (giữ pre-registration); ghi giới hạn vào ADR mục Rủi ro, đường quét 80–90 cho thấy mức đánh đổi |
| Nit — test khóa biến thể CMUdict | nit | Đã thêm `test_planned_errors_not_hidden_by_variants` |
| Nit — quy ước `results/` | nit | Hoãn: quyết định khi chạy dữ liệu thật ở E06-US01 (`report.md` + `summary.json` commit, kết quả theo bản ghi tùy dung lượng) |
| Nit — thay đổi ngoài story ở `content/` | nit | Không commit cùng story (đã đúng) |

pytest spike 28 test đạt; `node scripts/agents/verify.mjs` đạt 8/8.


## Vòng 2

Mốc diff: `e2c7dae..HEAD`. pytest spike 28 đạt; `verify.mjs` đạt 8/8. Không có phát hiện mới mức blocker, major hay minor. Hồi quy: không thấy, test không bị nới lỏng. Nit mới: test cho nhánh `sub` ở Azure còn thiếu (không chặn).
