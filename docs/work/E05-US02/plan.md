---
id: E05-US02
status: approved
updated: 2026-12-19
---

# Plan · E05-US02 · Nghe – nhắc lại từng câu

## 1. Hiểu story

Người học vào bước **Shadowing** của một bài học, chọn chế độ **Nghe – nhắc lại** để luyện nói từng câu theo luồng rảnh tay (mặc định bật): app phát câu mẫu, phát tín hiệu "đến lượt bạn" rồi tự bật ghi âm, tự dừng khi người học im lặng 0.8 giây hoặc quá 2 lần thời lượng câu, cắt khoảng lặng hai đầu trên trình duyệt, gửi chấm phát âm, hiện điểm tổng và màu từng từ, rồi tự chuyển câu tiếp sau 2 giây nếu đạt ngưỡng (hoặc gợi ý thử lại nếu dưới ngưỡng). Câu nghe sót ở bài test và câu trọng tâm (theo đúng thứ tự admin sắp xếp ở tab **Bài test**) được xếp lên đầu; câu dài hơn 12 từ được tách thành cụm ý để luyện từng cụm rồi ghép cả câu. Sau khi làm xong danh sách, người học xem màn hình tổng kết phiên luyện. Trang xem trước bài của admin cũng chạy được bước Shadowing và chấm thật (tính vào hạn mức giây/ngày của admin) nhưng không lưu `speech_attempt`.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/features/shadowing/components/shadowing-step.tsx` | Kiểm tra micro (`MicCheckPanel`), danh sách câu nghe sót ưu tiên, và 4 thẻ chế độ đang gắn nhãn "Sắp có" | Mở chế độ **Nghe – nhắc lại** (`repeat`), gắn giao diện phiên luyện `RepeatSession` |
| `src/features/shadowing/mic-check.ts`, `use-mic-check.ts` | Kiểm tra micro, trả `result` (`noiseDb`, `snrDb`, `label`), `modeAvailability()` (khi dùng loa vẫn mở `repeat`) | Dùng `result.noiseDb` để gợi ý ngưỡng nền cho VAD; mở chế độ `repeat` kể cả khi đang dùng loa |
| `src/features/scoring/recorder.ts` | `createWavRecorder()` ghi âm từ micro qua `AudioWorklet` (fallback `ScriptProcessorNode`) ra WAV 16 kHz mono | Mở rộng hoặc tạo `createVadRecorder()` kế thừa cùng pipeline PCM để vừa đo năng lượng khung thời gian thực (VAD) vừa cắt khoảng lặng trước khi mã hóa WAV |
| `src/lib/scoring/wav.ts` | `encodeWav16kMono()`, `parseWavInfo()`, giới hạn 2 MB / 30 s | Tái sử dụng để mã hóa PCM sau khi cắt khoảng lặng hai đầu |
| `src/lib/scoring/client.ts` | `createClientScoringAdapter()` gọi `/api/speech-token` + `/api/speech-assess`, timeout 8 s, tự làm mới token 1 lần | Mở rộng tùy chọn metadata (`lessonSlug`, `segmentId`, `mode`, `persist`) để route server lưu `speech_attempt` khi ở chế độ người học |
| `src/app/api/speech-assess/route.ts` | Xác thực Origin + phiên + speech token, kiểm WAV, kiểm quota ngày, gọi `PronunciationAdapter`, ghi `speech_usage_log` | Nhận thêm thông tin bài học khi `persist=1` để lưu thẳng kết quả chấm do server tính vào `public.speech_attempt` (client không gửi điểm) |
| `src/features/vocab/use-clip-player.ts` | Phát một khoảng `[startMs, endMs]` từ `<audio>` với `playbackRate` giữ cao độ | Dùng để phát từng câu / từng cụm ý ở tốc độ 1× và 0.75×, hỗ trợ callback khi phát xong để nối tiếp bước ghi âm |
| `src/features/listening/components/lesson-flow.tsx` | Điều phối 7 bước; render `ShadowingStep` với `prioritySegments` và `audioUrl` | Truyền thêm `lesson`, `version`, `mode` (`learner` \| `preview`), `shadowSegmentIds` vào `ShadowingStep` |
| `src/features/player/data.ts`, `src/features/admin/data.ts` | `getLearnLesson()` và `getPreviewLesson()` tải payload bài học (DB hoặc local) | Trích xuất `shadowSegmentIds` theo đúng thứ tự cấu hình (ưu tiên `tests.shadow`, fallback `segments.filter(s => s.shadow)`) |
| `src/features/admin/components/tests-editor.tsx`, `pipeline/src/noidi_pipeline/lesson/tests_workflow.py`, `package.py`, `packages/lesson-schema/lesson.schema.json` | Tab **Bài test** hiện chỉ tick chọn câu shadowing và ép sắp xếp theo thứ tự câu trong bài; `lesson.json` chỉ lưu cờ `segment.shadow: boolean` | Bỏ ép sắp xếp trong `tests_workflow.py`, thêm nút đổi thứ tự lên/xuống trong `ShadowSection`, thêm trường tùy chọn `tests.shadow` vào `lesson.schema.json` và `package.py` để thứ tự đổi trong admin đi tới cả preview lẫn bài đã xuất bản |
| `db/migrations/20261107150000_baseline.sql` | Bảng `public.speech_attempt` đã có sẵn đầy đủ cột (`overall`, `accuracy`, `fluency`, `completeness`, `prosody`, `words`, `raw`, `mode`, `segment_id`) + RLS + pgTAP | Không cần migration DB mới |

## 3. Câu hỏi và quyết định

Người dùng yêu cầu tự quyết theo phương án khuyến nghị, không cần vòng hỏi đáp chi tiết:

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Cách lưu `speech_attempt` sao cho client không thể tự sửa điểm? | Lưu trực tiếp trong `POST /api/speech-assess` khi client gửi kèm `persist=1`, `lessonSlug`, `segmentId`, `mode=repeat`. Server tự kiểm tra bài `published`, `segmentId` hợp lệ rồi ghi kết quả do `PronunciationAdapter` trả về. Trang xem trước admin gửi `persist=0` nên vẫn chấm thật và tính quota nhưng không ghi `speech_attempt`. | Khuyến nghị (theo `architecture.md` về chống sửa điểm ở client) |
| 2 | Lưu thứ tự câu shadowing từ tab **Bài test** thế nào để tương thích bài cũ? | Thêm trường tùy chọn `tests.shadow?: SegmentId[]` vào `packages/lesson-schema/lesson.schema.json`, bỏ ép sắp xếp theo thứ tự câu gốc trong `tests_workflow.py`, đóng gói `tests.shadow` trong `package.py`, và thêm nút Lên/Xuống ở `ShadowSection` của tab **Bài test**. Khi đọc bài cũ chưa có `tests.shadow`, fallback về thứ tự xuất hiện của `segment.shadow === true`. | Khuyến nghị (đáp ứng mục "Bạn tự kiểm tra được" & tương thích ngược DB cũ) |
| 3 | Ngưỡng điểm đạt để tự chuyển câu sau 2 giây là bao nhiêu? | `overall >= 75` được coi là đạt (hiện huy hiệu xanh + đếm ngược 2 giây tự sang câu tiếp, có thể dừng/thử lại). `< 75` gợi ý **Thử lại** và không tự chuyển (vẫn có nút **Câu tiếp** để bỏ qua). | Khuyến nghị (khớp thang màu điểm tốt ≥ 80 / khá ≥ 75 và tránh làm gián đoạn luồng luyện) |
| 4 | Giới hạn 5 lần thử/câu áp dụng thế nào với câu > 12 từ được tách cụm ý? | Mỗi mục luyện (mỗi cụm ý và bước ghép cả câu, hoặc câu đơn ≤ 12 từ) có tối đa 5 lần thử mỗi phiên; mọi lượt chấm thành công đều lưu `speech_attempt` (kèm thông tin cụm trong `raw` nếu là cụm ý). | Khuyến nghị (tránh câu 3 cụm hết lượt trước khi tới bước ghép cả câu) |
| 5 | Hành vi VAD khi người học im lặng hoàn toàn không nói? | Sau thời gian chờ tối đa (`max(4 s, 2 × thời lượng câu)`), tự dừng ghi, không gửi chấm (không tốn quota/lượt thử), hiển thị thông báo thân thiện "Chưa nghe thấy giọng nói" với nút **Thử lại** và **Nghe lại**. | Khuyến nghị (tiết kiệm quota và giữ trải nghiệm rảnh tay rõ ràng) |

## 4. Phạm vi

**Trong phạm vi:**

- Chế độ **Nghe – nhắc lại** (`repeat`) trong bước **Shadowing** trên cả trang học (`/lesson/[slug]/learn`) và trang xem trước admin (`/admin/lessons/[slug]/preview`).
- Xếp hàng câu luyện: câu nghe sót ở bài test lên đầu, tiếp đến câu shadowing trọng tâm theo đúng thứ tự cấu hình ở tab **Bài test**, sau đó các câu còn lại của bài (khử trùng lặp).
- Cho phép đổi thứ tự câu shadowing trong tab **Bài test** (UI + pipeline Python + schema tùy chọn `tests.shadow`) và phản ánh đúng khi mở lại bài.
- Tách cụm ý tự động cho câu > 12 từ (dựa trên dấu câu, liên từ, khoảng nghỉ giữa từ trong `words`), luyện từng cụm rồi ghép cả câu.
- Luồng rảnh tay mặc định bật + công tắc chuyển sang thủ công (bấm ghi/dừng); nút nghe lại 1× và nghe chậm 0.75× trước khi nói.
- Bộ phát hiện giọng nói (VAD) trên trình duyệt: tự dừng sau 0.8 giây im lặng sau khi đã nói hoặc quá 2 lần thời lượng câu (chặn trên 25 giây); cắt khoảng lặng hai đầu (giữ đệm 150 ms) trước khi mã hóa WAV 16 kHz mono và gửi chấm.
- Hiển thị điểm tổng, màu + biểu tượng/nhãn từng từ (không chỉ bằng màu), đếm ngược 2 giây tự chuyển câu khi đạt ngưỡng (`>= 75`), gợi ý thử lại khi dưới ngưỡng; tối đa 5 lần thử mỗi mục/phiên; màn hình tổng kết cuối phiên.
- Lưu `speech_attempt` ở server trong `POST /api/speech-assess` khi `persist=1` (chỉ ở trang học, không lưu ở preview admin); xử lý lỗi mạng/timeout (giữ bản ghi + nút **Chấm lại**) và vượt hạn mức ngày (tạm dừng chấm, vẫn nghe & ghi được).
- Gửi sự kiện đo lường `sentence_recorded` (mode `repeat`) và `step_completed` (step `shadowing`) ở chế độ người học.

**Ngoài phạm vi:**

- Các chế độ shadow đồng thời: Shadow có chữ (`E05-US03`), Shadow không chữ & Shadow cả đoạn (`E05-US04`).
- Lưu file ghi âm lên kho object và giao diện nghe lại/so sánh bản ghi (`E05-US05`).
- Phân tích chi tiết lỗi theo từng âm vị + mẹo sửa tiếng Việt + cập nhật `phoneme_stat` (`E06-US02`, `E06-US03`).

**Anti-goal:** Luồng rảnh tay bị khựng, trễ trên 8 giây/câu hoặc tự nhảy khi người học đang nghe/chưa kịp nói khiến người học phải liên tục chạm chuột, phá vỡ mục tiêu luyện ít nhất 20 câu trong 10 phút.

## 5. Giải pháp

1. **Tầng dữ liệu & thứ tự câu shadowing**:
   - Mở rộng `packages/lesson-schema/lesson.schema.json` thêm `tests.shadow` tùy chọn (mảng `SegmentId` không trùng lặp) và sinh lại `src/lesson.generated.ts`.
   - Sửa `pipeline/src/noidi_pipeline/lesson/tests_workflow.py` (không ép sắp xếp `edits['shadow']` theo thứ tự câu gốc) và `package.py` (đưa `shadow` vào `packed_tests`).
   - Sửa `ShadowSection` trong `src/features/admin/components/tests-editor.tsx` để hiện danh sách câu shadowing theo đúng thứ tự đang lưu kèm nút Lên/Xuống và checkbox chọn/bỏ chọn.
   - Viết hàm thuần `buildRepeatQueue(segments, missedSegmentIds, shadowSegmentIds)` xếp câu nghe sót → câu trọng tâm đúng thứ tự → các câu còn lại, và `splitIntoChunks(segment)` tách câu > 12 từ thành các cụm ý 5–9 từ + bước ghép cả câu.

2. **Tầng âm thanh & VAD trên trình duyệt**:
   - Viết module thuần `src/features/shadowing/vad.ts`: tính RMS theo khung, tự hiệu chỉnh ngưỡng nền, máy trạng thái `waiting_speech → speaking → trailing_silence (≥ 800 ms) → stopped`, giới hạn thời lượng `clamp(2 × durationMs, 4000, 25000)`, và hàm `trimSilence()` cắt khoảng lặng hai đầu giữ đệm 150 ms.
   - Viết `src/features/shadowing/vad-recorder.ts` tái sử dụng `AudioWorklet` (fallback `ScriptProcessorNode`) + `encodeWav16kMono` để phát sự kiện mức âm (hiển thị sóng âm), trạng thái VAD và tự gọi callback khi dừng; kèm tiện ích phát tín hiệu âm thanh ngắn (~120 ms, Web Audio oscillator) cho "đến lượt bạn".

3. **Tầng server lưu `speech_attempt`**:
   - Mở rộng `POST /api/speech-assess` nhận thêm `persist`, `lessonSlug`, `segmentId`, `mode`. Khi `persist === "1"`, kiểm tra bài `published` và `segmentId` thuộc payload bài học rồi ghi thẳng `AssessmentResult` do server tính vào `public.speech_attempt` qua `withUser(user, ...)` và trả kèm `attemptId`.
   - Mở rộng `ClientScoringAdapter.assess()` thêm tham số tùy chọn `persistContext` để truyền các trường này lên route.

4. **Giao diện `RepeatSession`**:
   - Gắn vào `ShadowingStep`: khi chọn chế độ **Nghe – nhắc lại**, mở phiên luyện ngay trong bước Shadowing với thanh tiến độ (câu X/Y, cụm nếu có), công tắc **Rảnh tay / Thủ công**, thẻ câu tiếng Anh (`lang="en"`) kèm huy hiệu nguồn (Nghe sót / Trọng tâm) và bản dịch tiếng Việt thu gọn, nút **Nghe lại 1×** và **Nghe chậm 0.75×**, trạng thái trực quan (Đang phát mẫu / Đến lượt bạn / Đang chấm / Kết quả), vùng điểm & từng từ có màu + biểu tượng/nhãn, đếm ngược 2 giây khi đạt ngưỡng, nút **Thử lại** (hiển thị `Lần N/5`), **Chấm lại** khi lỗi mạng/timeout, và màn hình **Tổng kết phiên**.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tạo route mới `POST /api/speech-attempt` nhận điểm từ client | Vi phạm nguyên tắc chống sửa điểm trong `architecture.md`: client có thể gọi thẳng API để ghi điểm 100 giả mà không qua máy chấm. |
| Dùng thư viện VAD ngoài (ONNX / Silero VAD WASM) | Nặng hàng MB bundle, tăng độ trễ khởi động lần đầu và cần thêm thư viện mới; bài toán shadowing từng câu trong môi trường đã kiểm micro chỉ cần RMS VAD thích ứng gọn nhẹ (< 2 KB) chạy ngay ở 0 ms. |
| Chỉ lưu thứ tự câu shadowing trong `tests.json` mà không đưa vào `lesson.schema.json` | Khi xuất bản bài lên DB, thứ tự admin đã đổi sẽ bị mất; thêm trường tùy chọn `tests.shadow` vừa giữ tương thích ngược vừa đồng bộ từ local tới DB. |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Không thêm bảng/migration DB mới; dùng bảng `public.speech_attempt` hiện có (`mode = 'repeat'`, `audio_path = null`, `words` lưu mảng `WordScore`, `raw` lưu metadata gọn gồm `provider`, `locale`, `referenceText`, `latencyMs`, `audioSeconds`, `chunkIndex`, `chunkTotal`).
  - `packages/lesson-schema/lesson.schema.json`: thêm trường tùy chọn `tests.shadow` (`array` các `SegmentId`, `uniqueItems: true`).
- **API / server:**
  - `POST /api/speech-assess`: giữ nguyên hợp đồng cũ; bổ sung các trường FormData tùy chọn `persist` (`"1"` \| `"0"`), `lessonSlug`, `segmentId`, `mode` (`"repeat"`). Khi `persist === "1"`, kiểm tra `lessonSlug` (published), `segmentId` (tồn tại trong `lesson_content.payload` của phiên bản đang học) và ghi `speech_attempt` trong cùng flow chấm điểm; lỗi validate trả 400/404 trước khi gọi máy chấm.
  - `getLearnLesson` (`src/features/player/data.ts`) & `getPreviewLesson` (`src/features/admin/data.ts`): trả thêm `shadowSegmentIds: string[]`.
- **UI:**
  - `ShadowingStep`: thẻ chế độ **Nghe – nhắc lại** chuyển từ "Sắp có" sang nút **Bắt đầu luyện** (kể cả khi micro ở trạng thái "Đang dùng loa", vì không phải chế độ nói đồng thời); khi đang luyện hiển thị `RepeatSession`.
  - `RepeatSession` có các trạng thái rõ ràng: `idle` / `playing` / `cue` / `recording` / `scoring` / `result` / `no_speech` / `error` / `quota_exceeded` / `summary`.
  - `TestsEditor` (`ShadowSection`): hiển thị câu đã chọn theo đúng thứ tự với nút Lên / Xuống (vùng chạm ≥ 44 px) để đổi thứ tự.
- **Dịch vụ ngoài, biến môi trường:** Không thêm dịch vụ hay biến môi trường mới; dùng lại `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `NOIDI_SPEECH_FAKE` (test/dev) đã có từ E06-US01.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Luồng rảnh tay mặc định bật; tắt được để bấm ghi/dừng thủ công | State `handsFree` khởi tạo `true`, công tắc bật/tắt ngay trên thanh điều khiển; khi tắt sẽ không tự ghi và không tự chuyển câu, hiện nút Ghi / Dừng thủ công | Unit (`repeat-session` state machine) + E2E Playwright |
| Phát hiện giọng nói (VAD) chạy trên trình duyệt; cắt khoảng lặng hai đầu trước khi gửi chấm | `src/features/shadowing/vad.ts` phát hiện tiếng nói, tự dừng sau 0.8 s im lặng hoặc 2× thời lượng câu; `trimSilence()` cắt đầu/đuôi giữ đệm 150 ms trước khi `encodeWav16kMono` | Unit (`vad.test.ts`: im lặng 0.8 s, quá 2× thời lượng, không nói gì, cắt đầu/đuôi giữ đệm) |
| Câu dài trên 12 từ được chia thành cụm ý, luyện từng cụm rồi cả câu | `splitIntoChunks()` trong `src/features/shadowing/chunks.ts` chia câu > 12 từ thành cụm 5–9 từ tại dấu câu / liên từ / khoảng nghỉ, gắn bước ghép cả câu cuối cùng | Unit (`chunks.test.ts`: câu ≤ 12 từ giữ nguyên, câu > 12 từ chia cụm đúng timestamp + bước full) + UI kiểm tra |
| Mỗi câu thử tối đa 5 lần mỗi phiên; lưu mọi `speech_attempt` | Đếm `attempts` theo từng mục trong phiên (chặn ở 5, khóa nút Thử lại kèm nhãn `5/5`); mọi lần chấm ở trang học gửi `persist=1` để server lưu `speech_attempt` | Unit (`speech-assess` route test kiểm tra insert `speech_attempt` khi `persist=1` và không insert khi `persist=0`) + E2E |
| Có nút nghe lại câu gốc ở tốc độ 0.75× trước khi nói | Nút **Nghe chậm 0.75×** gọi `useClipPlayer.play(..., { playbackRate: 0.75 })` với `preservesPitch = true`; tạm dừng auto-record trong lúc nghe chậm | Unit + UI kiểm tra |
| (Kỳ vọng / Journey) Câu nghe sót & câu trọng tâm theo thứ tự admin đứng đầu; preview admin chấm thật không lưu `speech_attempt` | `buildRepeatQueue()` ưu tiên nghe sót → `shadowSegmentIds` đúng thứ tự → câu còn lại; `TestsEditor` cho đổi thứ tự; `mode="preview"` gửi `persist=0` | Unit (`queue.test.ts`, pytest `tests_workflow`/`package`) + E2E + kiểm tay |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/speech-assess` bằng phiên của mình kèm điểm giả hoặc `lessonSlug` là bài `draft`/`archived`, hoặc `segmentId` không tồn tại | Server bỏ qua mọi trường điểm từ client (luôn lấy điểm từ `PronunciationAdapter`), từ chối bài chưa `published` (404) và `segmentId` không thuộc bài (400) trước khi gọi máy chấm | Unit test `src/app/api/speech-assess/route.test.ts` |
| Người học đổi tab, rời trang hoặc bấm Tắt rảnh tay / Nghe chậm 0.75× giữa lúc đang đếm ngược 2 giây hoặc đang phát mẫu / ghi âm | Hủy timer đếm ngược, dừng `<audio>` và giải phóng `MediaStream` / `AudioContext` sạch sẽ, không gọi `assess` sau khi unmount hoặc bị hủy | Unit test máy trạng thái + kiểm tra dọn tài nguyên khi unmount |
| Người học giữ im lặng hoàn toàn ở chế độ rảnh tay | Sau thời gian chờ tối đa, VAD tự dừng, không gửi WAV trống lên `/api/speech-assess` (không trừ quota, không tính vào 5 lần thử), hiện thông báo thân thiện + nút Thử lại | Unit test `vad.test.ts` + UI test |
| Vượt hạn mức chấm phát âm ngày (429) hoặc mất mạng / timeout > 8 giây | Timeout/mất mạng: giữ nguyên WAV đã thu, tắt tự chuyển, hiện nút **Chấm lại** dùng lại WAV cũ. Hết hạn mức: dừng gọi chấm, vẫn cho nghe mẫu (1× / 0.75×) và ghi âm luyện tập | Unit test `client.test.ts` + UI test |
| Dữ liệu gửi lên Azure Speech trong `POST /api/speech-assess` khi bật `persist=1` | Không gửi `user_id`, `lessonSlug`, `segmentId`, cookie hay header nhận dạng người dùng lên Azure; các trường `persist` chỉ dùng nội bộ sau khi chấm xong | Kiểm tra `src/app/api/speech-assess/route.ts` & `src/lib/scoring/azure.ts` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Trình duyệt chặn tự phát `<audio>` hoặc `AudioContext` khi vào chế độ rảnh tay | Phiên luyện chỉ bắt đầu sau cú bấm **Bắt đầu luyện** của người học (user gesture), mở khóa `AudioContext` và `<audio>` ngay trong sự kiện click đó |
| Môi trường ồn khiến VAD không phát hiện được khoảng im lặng 0.8 s | Tự hiệu chỉnh ngưỡng nền từ `mic-check` / 150 ms đầu + luôn có giới hạn cứng `2 × thời lượng câu` (tối đa 25 s) để đảm bảo tự dừng |
| Đổi thứ tự câu shadowing trên bài cũ trong DB chưa có `tests.shadow` | Fallback an toàn về thứ tự các `segment` có `shadow: true`; bài mới đóng gói luôn có `tests.shadow` |

## 10. Chia bước lớn

1. **Schema, pipeline & admin đổi thứ tự câu shadowing**: cập nhật `lesson.schema.json` + sinh kiểu, bỏ ép sort trong `tests_workflow.py`, đóng gói `tests.shadow` trong `package.py`, thêm nút Lên/Xuống trong `TestsEditor`, bổ sung unit test + pytest.
2. **Logic thuần shadowing (`queue`, `chunks`, `vad`)**: viết và test đầy đủ `buildRepeatQueue`, `splitIntoChunks`, `vad` (RMS, 0.8 s im lặng, 2× thời lượng, `trimSilence`).
3. **Server & client chấm điểm kèm lưu `speech_attempt`**: mở rộng `POST /api/speech-assess` (`persist=1` lưu `speech_attempt`, xác thực bài published & `segmentId`), cập nhật `createClientScoringAdapter`, truyền `shadowSegmentIds` từ `getLearnLesson` / `getPreviewLesson` qua `LessonFlow`.
4. **Bộ ghi âm VAD + giao diện `RepeatSession`**: xây `vad-recorder.ts`, tín hiệu âm thanh "đến lượt bạn", `RepeatSession` (rảnh tay/thủ công, 0.75×, tô màu từ có nhãn/icon, giới hạn 5 lần, Chấm lại, tổng kết phiên) và tích hợp vào `ShadowingStep`.
5. **Kiểm thử tổng thể & UI**: chạy `verify.mjs`, kiểm tra UI bằng Playwright (375 / 768 / 1280 px) với `NOIDI_SPEECH_FAKE=1`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (cả Người học và Admin)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có sẵn từ E06-US01
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
