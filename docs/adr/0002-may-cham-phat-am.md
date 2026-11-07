# ADR 0002 · Máy chấm phát âm

- Trạng thái: **tạm chấp nhận** — chờ kiểm chứng bằng bản ghi giọng thật ở [E06-US01](../plan/stories/E06-US01.md)
- Ngày: 2026-11-07
- Story: E00-US05

## Bối cảnh

Shadowing (E05) và phản hồi phát âm (E06) cần một máy chấm cho điểm theo từ và âm vị trên câu tham chiếu đã biết, đủ nhạy với lỗi người Việt hay mắc (bỏ âm cuối, sai trọng âm, đọc rời, /ð/ → /d/), độ trễ p95 không quá 3 s, và chi phí chịu được với người học 15 phút mỗi ngày. Kiến trúc hiện không có server riêng: Next.js trên Vercel cộng Supabase (từ 2026-11-07 là Postgres tự quản lý, ADR 0003 — không đổi kết luận ở đây).

Spike so hai bên:

1. **Azure Pronunciation Assessment** (Speech SDK 1.53.0, `en-US`, HundredMark, granularity Phoneme, miscue, prosody, âm vị IPA).
2. **Mã nguồn mở chạy local:** `facebook/wav2vec2-lv-60-espeak-cv-ft` nhận dạng chuỗi âm vị, căn với CMUdict bằng Levenshtein, suy ra lỗi theo từ và khoảng ngắt.

Công cụ đo nằm trong `spikes/pronunciation/`. Bộ 20 câu có lỗi dự định ở `data/sentences.json`. Ngưỡng đánh dấu được chốt và commit trước khi có dữ liệu thật, trong `config.yaml`.

**Bước ghi 40 bản bằng giọng thật đã được dời** theo quyết định của người vận hành ngày 2026-11-07: kiểm chứng sẽ làm khi có giao diện ghi âm trên trình duyệt (trang dev của E06-US01). Vì vậy quyết định dưới đây dựa trên số liệu đã đo được, chưa có tỷ lệ phát hiện lỗi trên giọng người Việt.

## Số liệu đã có

| Tiêu chí | Azure | Mã nguồn mở (wav2vec2) |
| --- | --- | --- |
| Tỷ lệ phát hiện lỗi cố tình (≥ 80%) | **Chưa đo** — dời sang E06-US01 | **Chưa đo** — dời sang E06-US01 |
| Độ trễ (câu 5 s, đã ghi xong → có kết quả) | 1,52–1,66 s (3 lần, region `southeastasia`, từ máy local qua SDK Python) | 0,8–0,9 s suy luận trên CPU i5-10400 6 thread, model nạp sẵn; nạp model mất khoảng 17 s |
| p95 ≤ 3 s | Có khả năng đạt; cần đo trên 40 bản | Đạt trên máy local; trên máy chủ 4 vCPU chưa đo |
| Chi phí / người học / tháng | $3,25 (5 phút audio chấm/ngày) · $9,75 (15 phút/ngày) theo $1,30/giờ = STT $1,00 + tính năng nâng cao $0,30 (Azure Retail Prices API, southeastasia, 2026-11-07) | Khoảng $0,22 (ước tính máy chủ CPU khoảng $22/tháng chia cho 100 người học); chưa tính công vận hành |
| Hạn mức miễn phí | F0: 5 giờ audio STT/tháng; trang giá không ghi chấm phát âm có nằm trong gói miễn phí | Không áp dụng (tự chạy) |
| Mức chi tiết | Điểm từ, âm tiết, âm vị (IPA); lỗi sai/thiếu/thừa; ngắt bất thường, đơn điệu; điểm trôi chảy, ngữ điệu. **Không có loại lỗi trọng âm theo từ** — sai trọng âm chỉ được tính khi làm từ bị Mispronunciation hoặc AccuracyScore < 60 | Đúng/sai theo âm vị và từ, khoảng ngắt; **không chấm được trọng âm và ngữ điệu** |
| Chạy trong kiến trúc hiện tại | SDK JS chạy trong trình duyệt với token ngắn hạn cấp từ route Next.js — khớp kiến trúc | Cần một máy chủ suy luận riêng (model 1,2 GB, torch), không chạy được trên Vercel serverless |

Thử trên audio TTS 5 s ("Hi Minh. Do you have a minute to talk about the sign-up form?"): Azure không đánh dấu từ nào. Bên mã nguồn mở chỉ đánh dấu `minh`, là tên riêng tiếng Việt và không phải lỗi thật.

## Quyết định

1. **Chọn Azure Pronunciation Assessment làm nhà cung cấp mặc định**, tạm thời. Lý do:
   - Khớp kiến trúc không có server.
   - Có điểm ngữ điệu, ngắt nghỉ và điểm âm tiết; bên mã nguồn mở không có. Azure không báo lỗi trọng âm riêng (xem Rủi ro).
   - Độ trễ đo được dưới ngưỡng.
   - Khóa Azure đã có sẵn (dùng cho TTS).
   - Chi phí dự tính chịu được ở giai đoạn beta.
2. **Phương án dự phòng:**
   - Nếu Azure không đạt ngưỡng ở bước kiểm chứng: thử SpeechSuper hoặc Speechace (API chấm phát âm chuyên cho người học) qua cùng adapter.
   - Máy chấm wav2vec2 local là phương án dự phòng thứ hai, khi cần tránh gửi giọng ra ngoài hoặc khi chi phí Azure vượt dự tính. Phương án này cần thêm một máy chủ suy luận và không chấm được trọng âm.
3. **Mọi lời gọi đi qua `assess(audio, referenceText, locale)`** (E06-US01). Định dạng kết quả chung theo từ của spike (`spikes/pronunciation/src/noidi_spike/models.py`) là bản mẫu cho định dạng đó.
4. **Điều kiện chuyển "chấp nhận":** ở E06-US01, ghi 40 bản (20 câu × đọc đúng/cố tình sai) qua trang dev, người tiếng Anh tốt kiểm `labels.json`, rồi chạy `spike run --provider azure` và `spike report` với ngưỡng đã chốt trong `config.yaml`. Đạt cả hai điều kiện (phát hiện ≥ 80% và p95 ≤ 3 s) thì đổi trạng thái ADR này. Không đạt thì quyết định lại trước khi bắt đầu E06-US02.

## Rủi ro đã biết khi kiểm chứng

- **Trọng âm:** 9/36 lỗi dự định là sai trọng âm. Nếu Azure không đánh dấu được loại này, trần phát hiện là 27/36 = 75%, dưới ngưỡng 80%. Khi đó dùng bảng **Theo loại lỗi** của báo cáo để quyết định: đạt 80% ở các loại còn lại và chấp nhận chấm trọng âm riêng (điểm âm tiết), hay đổi nhà cung cấp.
- **Luật chấm OSS:** từ có ≥ 4 âm vị chỉ sai một âm vẫn được ≥ 75 điểm, trên ngưỡng 70. Vì vậy phần lớn lỗi loại "âm khác" (`without`, `wednesday`, `slack`) không thể bị phát hiện ở bên OSS. Ngưỡng giữ nguyên để không chỉnh theo dữ liệu; đường quét ngưỡng 80–90 trong báo cáo cho thấy mức đánh đổi.
- **Câu đọc rời:** `recognize_once()` dừng ở khoảng lặng; spike đặt `Speech_SegmentationSilenceTimeoutMs = 3000` (`config.yaml`) để nhận đủ câu. App thật cũng cần đặt giá trị tương đương.

## Phương án đã cân nhắc

| Phương án | Lý do không chọn làm mặc định |
| --- | --- |
| wav2vec2 + CMUdict tự chạy | Cần server riêng ngoài kiến trúc Vercel + Supabase; không có trọng âm/ngữ điệu; tự chịu vận hành |
| SpeechSuper / Speechace | Chưa có khóa, phải đăng ký xin trial; là ứng viên đầu tiên nếu Azure không đạt |
| LLM nghe audio (Gemini) | Không có điểm âm vị chuẩn, kết quả không ổn định giữa các lần |

## Hệ quả

- E06-US01 viết adapter Azure trước và thêm việc kiểm chứng ở mục Quyết định 4. Trang dev ghi âm của E06-US01 cần lưu được bản ghi theo tên `sNN-correct|error` để chạy CLI spike.
- Dữ liệu gửi Azure gồm audio giọng nói và câu tham chiếu. Theo tài liệu [Data and Privacy for Speech to text](https://learn.microsoft.com/legal/cognitive-services/speech-service/speech-to-text/data-privacy-security) (tra 2026-11-07), nhận dạng thời gian thực và chấm phát âm chỉ xử lý audio trong bộ nhớ máy chủ Azure, không lưu dữ liệu, và dữ liệu được mã hóa khi truyền. Giọng nói vẫn có thể là dữ liệu cá nhân, nên chính sách riêng tư (E07-US04) phải nêu Azure xử lý giọng nói của người học. Đọc lại trang này khi kiểm chứng, vì đoạn nói riêng về chấm phát âm mới thấy ở bản mirror docs.microsoft.com.
- Độ trễ đo ở đây dùng SDK Python từ máy local. SDK JS trong trình duyệt có thể khác, nên E06-US01 đo lại p95.
- Giá Azure và giá máy chủ có thể đổi; tra lại khi kiểm chứng.
- `spikes/pronunciation/` giữ lại làm công cụ kiểm chứng. CI không chạy nó.
