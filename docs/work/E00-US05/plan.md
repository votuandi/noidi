---
id: E00-US05
status: approved
updated: 2026-11-07
---

# Plan · E00-US05 · Spike: kiểm chứng máy chấm phát âm với giọng của bạn

## 1. Hiểu story

Trước khi xây shadowing (E05, E06), developer cần biết máy chấm phát âm có bắt được lỗi người Việt hay mắc trên giọng thật của mình không. Spike so **Azure Pronunciation Assessment** với **một máy chấm mã nguồn mở chạy local** (wav2vec2 nhận dạng âm vị + so với từ điển phát âm) trên 40 bản ghi (20 câu × 2 lần: đọc đúng / cố tình sai), đối chiếu với đáp án do người tiếng Anh tốt kiểm. Kết quả: bảng so sánh có số liệu và ADR 0002 chọn nhà cung cấp + phương án dự phòng; E06-US01 dựa vào ADR này để viết adapter `assess()`. Bạn chạy lại được script trên 1 bản ghi của mình và thấy kết quả theo từ.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `pipeline/pyproject.toml` | uv, Python 3.12, `azure-cognitiveservices-speech==1.53.0` (TTS) | Spike dùng cùng phiên bản SDK, nhưng project uv riêng |
| `pipeline/src/noidi_pipeline/env.py` | Đọc `.env.local` ở gốc repo, không ghi đè biến có sẵn | Spike đọc `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` theo cùng quy ước (chép logic, không import chéo project) |
| `content/lessons/*/script.json` | 3 bài (A2, B1, B2), câu có `focus` (ví dụ `final-s`) | Nguồn chọn 20 câu |
| `docs/adr/0001-llm-sinh-kich-ban.md` | Mẫu ADR của repo | ADR 0002 theo cùng khung |
| `.gitignore` | Đã bỏ qua `content/lessons/*/audio/*.wav` | Thêm dòng bỏ qua bản ghi của spike |
| `docs/plan/stories/E06-US01.md` | Interface `assess(audio, referenceText, locale)` cần điểm từ, loại lỗi, âm vị IPA, p95 ≤ 3 s | Định dạng kết quả chuẩn của spike bám theo interface này để E06-US01 dùng lại |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Nhà cung cấp thứ hai? | Mã nguồn mở chạy local (wav2vec2 âm vị + GOP/so khớp âm vị) | Bạn |
| 2 | Ai đánh dấu đáp án? | Bạn đọc theo danh sách lỗi dự định sinh sẵn; một người tiếng Anh tốt nghe lại và sửa file đáp án (thêm lỗi không định mắc, bỏ lỗi định mắc mà lỡ đọc đúng) | Bạn |
| 3 | Lưu bản ghi ở đâu? | Không commit (thư mục `recordings/` bị gitignore); commit danh sách câu, đáp án, kết quả theo từ (JSON), báo cáo | Bạn |
| 4 | Ghi âm thế nào? | App bất kỳ, đặt tên `s07-correct.m4a` / `s07-error.m4a`; script dùng ffmpeg đổi về WAV 16 kHz mono PCM. Không thêm thư viện ghi âm | Bạn |
| 5 | Cài thư viện ở đâu? | Project uv riêng `spikes/pronunciation/` (torch CPU, transformers, Azure SDK 1.53.0, cmudict); CI không chạy spike | Bạn |
| 6 | Sai trọng âm khi bên mã nguồn mở không nghe được? | Tính đủ mọi lỗi cố tình vào tỷ lệ tổng; báo thêm theo loại: âm cuối, trọng âm, đọc rời, âm khác | Bạn |
| 7 | Model mã nguồn mở nào? | `facebook/wav2vec2-lv-60-espeak-cv-ft` (CTC ra IPA). Phát âm chuẩn của câu: CMUdict (gói `cmudict`, thuần Python, không cần `sudo apt`) đổi ARPAbet → IPA; hai phía chuẩn hóa về một bộ âm vị rút gọn (bỏ trọng âm, độ dài) | Suy ra: tránh phụ thuộc hệ thống, cùng hướng g2p/CMUdict trong `03-software-plan.md` |
| 8 | Thế nào là "phát hiện được" một lỗi? | Lỗi theo từ: máy đánh dấu đúng từ đó là sai. Lỗi "đọc rời": máy báo ngắt/trôi chảy kém ở ≥ 1/2 số chỗ nối từ của câu. Quy tắc đánh dấu và ngưỡng ghi sẵn trong file cấu hình **trước khi** chạy dữ liệu thật; báo cáo thêm đường quét ngưỡng để tham khảo | Suy ra: tránh chỉnh ngưỡng theo kết quả |
| 9 | Ngoài tỷ lệ phát hiện có đo báo nhầm không? | Có: tỷ lệ báo nhầm trên các từ đáp án ghi là đúng (chủ yếu ở bản ghi "đọc đúng"). Không có số này thì máy "đánh dấu tất cả là sai" cũng đạt 100% | Suy ra |
| 10 | Đo độ trễ thế nào? | Thời gian tường từ lúc gửi file đã ghi xong đến khi có kết quả, 40 lần mỗi bên, lấy p50/p95. Azure: SDK `recognize_once` với file WAV, region `southeastasia`. Mã nguồn mở: suy luận CPU trên máy bạn (ghi cấu hình máy; model đã nạp sẵn, không tính lần nạp đầu) | Suy ra |
| 11 | Chi phí 15 phút/ngày tính thế nào? | Hai kịch bản: thường (5 phút audio được chấm/ngày trong 15 phút học) và trần (15 phút). Azure theo bảng giá công khai tại ngày chạy (ghi link + ngày); mã nguồn mở theo giá thuê máy chủ CPU tối thiểu chạy được model, cộng chi phí vận hành vì kiến trúc hiện không có server | Suy ra |
| 12 | Hạn mức miễn phí? | Azure: gói F0 (ghi số giờ/tháng, giới hạn đồng thời theo trang chính thức tại ngày chạy). Mã nguồn mở: không có hạn mức, ghi chi phí máy | Suy ra |
| 13 | (Sau implement, 2026-11-07) Bỏ bước ghi 40 bản, kiểm chứng khi có UI ghi âm? | Có. ADR 0002 "tạm chấp nhận" chọn Azure dựa trên số liệu đã đo (độ trễ, giá, mức chi tiết, khớp kiến trúc); phần ghi 40 bản + tỷ lệ phát hiện dời sang AC mới của E06-US01 (trang dev ghi âm + CLI spike). Bước 3–4 của mục 10 không làm trong story này | Bạn |

## 4. Phạm vi

**Trong phạm vi:**

- Project `spikes/pronunciation/` (uv riêng): danh sách 20 câu + lỗi dự định, chuẩn hóa bản ghi bằng ffmpeg, adapter Azure, adapter mã nguồn mở, định dạng kết quả chung theo từ, chấm so đáp án, báo cáo so sánh.
- Lệnh chạy lại trên 1 bản ghi bất kỳ (`--file` + câu tham chiếu) in bảng kết quả theo từ.
- pytest cho phần logic không cần mạng/model (đổi ARPAbet → IPA, so khớp âm vị, tính chỉ số, tách lỗi theo loại) với dữ liệu giả.
- Chạy thật 40 bản ghi × 2 bên, commit kết quả JSON + `report.md`.
- ADR `docs/adr/0002-may-cham-phat-am.md`: lựa chọn, lý do, số liệu, phương án dự phòng, hệ quả cho E06-US01.
- Cập nhật `docs/context/architecture.md` (một dòng về `spikes/` và quyết định chấm phát âm).

**Ngoài phạm vi:**

- Interface `assess()` trong `src/lib/scoring/`, `/api/speech-token`, ghi âm trên trình duyệt (E06-US01, E05).
- Giao diện, DB, admin.
- Chấm ngữ điệu câu, chấm tự do không có câu tham chiếu.
- Tinh chỉnh model mã nguồn mở (fine-tune) — spike chỉ dùng model có sẵn.
- Chạy spike trong CI.

**Anti-goal:** Kết luận "đạt ngưỡng" dựa trên con số không đáng tin — ngưỡng chỉnh sau khi xem kết quả, bỏ qua báo nhầm, hoặc đáp án chỉ là lỗi dự định chưa được người khác nghe lại.

## 5. Giải pháp

Một CLI Python nhỏ (Typer, như pipeline) trong `spikes/pronunciation/` với các lệnh: `prepare` (ffmpeg → `recordings/wav/`), `run --provider azure|oss` (40 bản ghi hoặc một `--file`), `score` (so kết quả với `data/labels.json`), `report` (sinh `results/report.md`). Mỗi bên trả về cùng một định dạng `WordResult` (từ, điểm 0–100, loại lỗi, thời điểm, âm vị IPA + điểm nếu có) và độ trễ đo được — gần với interface `assess()` của E06-US01 để code adapter sau này viết lại bằng TypeScript dễ dàng.

Azure: `PronunciationAssessmentConfig` (HundredMark, granularity Phoneme, `enable_miscue=True`, prosody bật), locale `en-US`, phoneme alphabet IPA. Mã nguồn mở: wav2vec2 nhận dạng chuỗi âm vị IPA có thời điểm (CTC), căn với chuỗi âm vị chuẩn của câu bằng khoảng cách sửa (Levenshtein có truy vết), suy ra lỗi theo từ (thiếu âm cuối, thay âm) và khoảng lặng giữa từ cho "đọc rời"; trọng âm không chấm được → ghi rõ là bỏ lỡ.

Đáp án: `data/sentences.json` (do cooking chốt 20 câu + lỗi dự định) → bạn ghi âm → người kiểm sửa `data/labels.json`. Ngưỡng đánh dấu cố định trong `config.yaml` commit trước khi chạy dữ liệu thật.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| SpeechSuper / Speechace | Bạn chọn mã nguồn mở; ADR nêu chúng là ứng viên nếu cả hai bên không đạt |
| Gemini nghe audio | Không có điểm âm vị chuẩn, kết quả không ổn định giữa các lần |
| Đo Azure qua SDK JS trong trình duyệt | Gần thực tế hơn nhưng cần trang ghi âm và token — là việc của E06-US01; SDK Python cùng dịch vụ, chênh độ trễ ghi vào ADR như rủi ro |
| espeak-ng + phonemizer cho phát âm chuẩn | Khớp nhãn model tốt hơn nhưng cần `sudo apt install`; CMUdict + bảng đổi có test là đủ cho spike |
| Gộp vào `pipeline/` | Torch làm nặng môi trường và CI pipeline |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** không có DB. File: `data/sentences.json` (id, lesson, segment, text, lỗi dự định: chỉ số từ, loại `final_consonant|stress|choppy|other`, mô tả), `data/labels.json` (đáp án sau kiểm, theo bản ghi), `results/<provider>/<recording>.json`, `results/summary.json`, `results/report.md`.
- **API / server:** không có. CLI local.
- **UI:** không có.
- **Dịch vụ ngoài, biến môi trường:** Azure Speech — `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` đã có trong `.env.local` (dùng cho TTS), không thêm biến. HuggingFace Hub tải model lần đầu (không cần khóa). Thêm `NOIDI_SPIKE_OSS_MODEL` (tùy chọn, mặc định id model ở mục 3) vào `.env.example` nếu cooking giữ biến này.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Bảng so sánh: tỷ lệ phát hiện lỗi cố tình, p95, chi phí 15 phút/ngày, hạn mức miễn phí | `report` sinh `results/report.md` từ kết quả + đáp án; chi phí và hạn mức lấy từ `config.yaml` (giá có link nguồn, ngày tra) | pytest với kết quả giả: tỷ lệ, p95, chi phí đúng công thức; tay: đọc `report.md` |
| Ngưỡng ≥ 80% phát hiện, p95 ≤ 3 s | Báo cáo đánh dấu Đạt/Không đạt từng bên cho cả hai ngưỡng, kèm tỷ lệ báo nhầm và bảng theo loại lỗi | pytest cho hàm đánh giá ngưỡng; tay |
| ADR ghi lựa chọn, lý do, phương án dự phòng | `docs/adr/0002-may-cham-phat-am.md` viết sau khi có số liệu | Tay: đọc ADR, số khớp `report.md` |
| Timebox 8 giờ | Ghi giờ đã dùng vào ADR; quá timebox thì dừng và kết luận với dữ liệu đang có | Tay |
| Kỳ vọng: chạy lại script trên 1 bản ghi, thấy kết quả theo từ | `run --provider azure --file <wav/m4a> --text "<câu>"` (hoặc `--sentence s07`) in bảng: từ, điểm, loại lỗi, âm vị | pytest cho định dạng bảng với kết quả giả; tay với một bản ghi thật |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Từ bị lệch chỉ số khi so với đáp án (dấu câu, `don't`, số, từ thiếu/thừa do miscue) | Tách từ một chỗ duy nhất, dùng chung cho đáp án và kết quả cả hai bên; Azure miscue (Omission/Insertion) căn theo từ tham chiếu, không làm trượt chỉ số | pytest với câu có dấu câu, viết tắt, và kết quả có Insertion |
| Từ không có trong CMUdict (tên riêng như "Linh") | Bên mã nguồn mở bỏ qua từ đó khi chấm và ghi `oov`; không tính vào báo nhầm/bỏ lỡ; báo cáo nêu số từ bị bỏ qua | pytest |
| Bản ghi sai định dạng (stereo 48 kHz, m4a) hoặc lệch tên file | `prepare` đổi đúng 16 kHz mono PCM; tên không khớp mẫu → báo lỗi rõ, liệt kê bản ghi còn thiếu so với 40 | pytest cho kiểm tên; tay cho ffmpeg |
| Azure lỗi mạng / hết hạn mức F0 (429) | Ghi lỗi vào kết quả bản ghi đó, không tính vào p95 như thành công; báo cáo nêu số lần lỗi; không in khóa ra log | pytest với adapter giả ném lỗi |
| Dữ liệu SDK tự gắn khi gửi ra Azure | Chỉ gửi audio + câu tham chiếu; không log khóa, không gửi định danh người dùng; ADR ghi Azure xử lý giọng nói ra sao (lưu/không lưu) theo tài liệu chính thức | Review code adapter; ADR có mục dữ liệu |
| Ngưỡng bị chỉnh sau khi xem kết quả | `config.yaml` commit trước lần chạy thật (commit riêng, có thời điểm trước commit kết quả) | Review lịch sử git |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Model mã nguồn mở nặng, chạy chậm trên CPU WSL | Đo đúng thực tế, ghi cấu hình máy; nếu p95 > 3 s thì đó là kết quả spike, không phải lỗi |
| Bảng âm vị IPA của model và CMUdict không khớp | Bộ âm vị rút gọn + bảng đổi có test; báo cáo tỷ lệ âm vị không ánh xạ được |
| 40 bản ghi ít, tỷ lệ dao động lớn | Báo kèm số lỗi tuyệt đối (ví dụ 34/40) để người đọc thấy cỡ mẫu |
| Đáp án lệch vì người kiểm bận / không có | Phụ thuộc người thật — bước thủ công nằm ngoài code; nếu không có người kiểm, ADR ghi rõ rủi ro |
| Độ trễ SDK Python khác SDK JS trong trình duyệt | Ghi vào ADR; E06-US01 có AC p95 riêng để đo lại |
| Giá/hạn mức Azure thay đổi | Ghi ngày tra + link trong `config.yaml` và ADR |
| Cả hai bên không đạt 80% | ADR vẫn chọn bên tốt hơn kèm điều kiện, nêu SpeechSuper/Speechace là bước tiếp theo |

## 10. Chia bước lớn

1. Cooking: chốt 20 câu + lỗi dự định (phủ đủ 4 loại lỗi, từ 3 bài), quy tắc đánh dấu và ngưỡng, định dạng file, bảng đổi âm vị.
2. Implement (Codex): project `spikes/pronunciation/`, các lệnh `prepare | run | score | report`, pytest; commit `config.yaml` trước khi có dữ liệu thật. Điều phối viên cài gói (`uv sync`, tải model) vì sandbox Codex không có mạng.
3. ~~**Bước thủ công của bạn:** ghi 40 bản; người kiểm sửa `data/labels.json`.~~ Dời sang E06-US01 (quyết định 13).
4. ~~Chạy thật 2 bên, `score`, `report`; commit kết quả.~~ Dời sang E06-US01.
5. Viết ADR 0002 (tạm chấp nhận) + cập nhật `architecture.md`.
6. PR, review.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: story không có UI
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có (Azure trong `.env.local`), model tải công khai
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (6 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
