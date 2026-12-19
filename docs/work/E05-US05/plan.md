---
id: E05-US05
status: approved
updated: 2026-12-19
---

# Plan · E05-US05 · Nghe lại và so sánh bản ghi

## 1. Hiểu story

Sau khi nói lại một câu trong bài shadowing và nhận kết quả chấm, người học có thể bấm **So sánh** để nghe xen kẽ câu gốc và giọng nói của chính mình kèm hai dạng sóng đặt trên – dưới, dễ dàng đổi thứ tự phát (`Gốc → Bạn` / `Bạn → Gốc`), bật lặp lại và bấm vào từng từ để nghe riêng từ đó ở cả hai bản. Hệ thống tự động lưu lại **bản ghi đầu tiên** và **bản tốt nhất** của mỗi câu (mặc định giữ 30 ngày cho tới khi E07-US04 thêm cài đặt riêng tư) để người học nghe so tiến bộ giữa các lần tập. Ở trang xem trước bài học, admin vẫn dùng được nút **So sánh** với bản ghi tạm trong phiên của mình mà không lưu file hay ghi DB.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/features/shadowing/components/repeat-session.tsx` | Luồng Nghe – nhắc lại (`createRepeatController`, `RepeatSession`), đã giữ `lastWav` / `lastWavUrl` cục bộ sau khi ghi và hiển thị `PronunciationFeedback` ở `phase === "result"` | Nơi gắn nút **So sánh** và bảng so sánh (`ComparePanel`), truyền `lastWavBytes`, `lastWavUrl`, `savedRecordings`, tạm dừng `autoCountdown` khi mở |
| `src/features/scoring/components/pronunciation-feedback.tsx` | Hiển thị điểm tổng, chip từ có màu/icon, thẻ chi tiết từ, nghe từng từ riêng lẻ | Chia sẻ logic `matchReferenceWords` và `classifyWordByThreshold` từ `src/features/scoring/feedback.ts` |
| `src/app/api/speech-assess/route.ts` | Chấm phát âm và lưu `speech_attempt` với `audio_path = null` khi `persist=1` | Mở rộng để kiểm `profile.recording_retention_days`, lưu WAV lên kho `recordings` cho bản đầu tiên và bản tốt nhất, xóa file bản tốt nhất cũ khi có bản tốt hơn, trả `savedRecordings` kèm signed URL |
| `src/features/player/data.ts` | Tải dữ liệu trang `/lesson/[slug]/learn`, hiện đã đọc `speech_attempt` để tính `previousSpeechScores` | Mở rộng truy vấn đọc thêm `audio_path`, `audio_expires_at`, `words`, `created_at` để trả `initialSavedRecordings` (first & best còn hạn) kèm signed URL |
| `src/lib/storage/recordings.ts` & `src/lib/storage/objects.ts` | `recordingPath()`, `createRecordingSignedUrl()`, `putObject()`, `deleteObject()`, route `/media/recordings/[...path]` | Dùng nguyên hạ tầng lưu trữ và URL ký ≤ 1 giờ hiện có; không viết cơ chế storage mới |
| `db/migrations/20261107150000_baseline.sql` | Bảng `speech_attempt` đã có cột `audio_path` (ràng buộc `^<user_id>/...wav$`), bảng `profile` chưa có cột retention | Thêm migration nhỏ: `profile.recording_retention_days` (default 30) và `speech_attempt.audio_expires_at` (index cho cron E07-US04) |
| `src/features/shadowing/components/shadowing-step.tsx` & `src/features/listening/components/lesson-flow.tsx` | Truyền props từ trang học và trang admin preview vào `RepeatSession` | Truyền thêm `initialSavedRecordings` cho chế độ `learner`; chế độ `preview` để rỗng |
| `src/content/shadowing.ts` | Toàn bộ chuỗi giao diện tiếng Việt cho shadowing | Thêm cụm chữ `compare` cho bảng so sánh |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Vị trí và cách hiển thị khung So sánh khi bấm nút **So sánh**? | Hiện bảng `ComparePanel` mở ngay trong thẻ kết quả của `RepeatSession` (thay vì modal đè toàn màn hình), đồng thời dừng đếm ngược tự chuyển câu và phát ngay 1 lượt `Gốc → Bạn`. Khi điểm `< 75`, nút **So sánh** dùng tone nổi bật (`blue`) để khuyến khích người học bấm. | Đề xuất (người dùng yêu cầu tự theo suggestion) |
| 2 | Cách tính và hiển thị hai dạng sóng không cần thêm thư viện ngoài? | Viết module thuần `src/features/shadowing/waveform.ts`: đọc thẳng PCM 16-bit WAV cho bản ghi vừa nói (`extractWavPeaks`), dùng `AudioContext.decodeAudioData` (có cache `AudioBuffer` theo URL) cho câu gốc và bản ghi đã lưu; nếu decode thất bại thì fallback dạng sóng đều vẫn chạy thanh tiến trình mượt. Vẽ 2 hàng SVG trên (câu gốc, `azure`) – dưới (giọng bạn, `tangerine`) với 56 cột biên độ. | Đề xuất (tuân thủ quy tắc không thêm thư viện ngoài) |
| 3 | Phạm vi giữ "bản ghi đầu tiên và bản tốt nhất" của mỗi câu khi một câu dài bị tách thành nhiều cụm (chunk)? | Gom theo khóa mục luyện `itemKey` (`s1-full` hoặc `s1-chunk-0`), khớp hoàn toàn với cách `previousSpeechScores` đang tách trong `src/features/player/data.ts`. Tối đa 2 file WAV được giữ trên kho `recordings` cho mỗi `(user_id, lesson_id, itemKey)`: bản đầu tiên và bản điểm cao nhất. | Suy ra từ `src/features/player/data.ts` |
| 4 | Lưu file ở server như thế nào để vừa giữ đúng `first`/`best` vừa không lãng phí storage? | Trong `POST /api/speech-assess` (`persist=1`): chỉ upload WAV lên kho `recordings` khi `recording_retention_days > 0` VÀ lượt mới là bản đầu tiên (chưa có bản nào có `audio_path` còn hạn) HOẶC điểm `overall >= best.overall`. Khi có bản tốt nhất mới và bản tốt nhất cũ khác bản đầu tiên, đặt `audio_path = null, audio_expires_at = null` cho bản cũ trong DB rồi xóa file cũ ở storage (best-effort). Lượt điểm thấp hơn bản tốt nhất vẫn so sánh ngay bằng Blob URL cục bộ trong phiên mà không tốn dung lượng server. | Đề xuất (tối ưu storage & tuân thủ bất biến 2 file/câu) |
| 5 | Hành vi khi bấm vào từ bị bỏ sót (`omission`) hoặc từ thừa (`insertion`) trong bảng So sánh? | Từ `omission` không có đoạn âm thanh người học → chỉ phát đoạn câu gốc và hiện ghi chú nhỏ "Từ này bạn chưa đọc nên chỉ phát câu gốc". Từ `insertion` không có đoạn câu gốc → chỉ phát đoạn giọng bạn và hiện ghi chú nhỏ. | Đề xuất |

## 4. Phạm vi

**Trong phạm vi:**

- Migration DB: thêm `profile.recording_retention_days` (`integer not null default 30 check (recording_retention_days in (0, 7, 30, 90))`) và `speech_attempt.audio_expires_at` (`timestamptz`) + index + test pgTAP + cập nhật `src/lib/db/types.ts`.
- Server lưu bản ghi `first` & `best` trong `POST /api/speech-assess` (chỉ khi `persist=1` và `recording_retention_days > 0`), xóa file `best` cũ khi có bản tốt hơn, trả `savedRecordings` kèm signed URL (TTL ≤ 1 giờ).
- Tải `initialSavedRecordings` (chỉ bản còn hạn `audio_expires_at is null or audio_expires_at > now()`) trong `src/features/player/data.ts` cho trang `/lesson/[slug]/learn`.
- Module thuật toán thuần: `waveform.ts` (trích đỉnh sóng từ WAV PCM 16-bit và `Float32Array`), `compare.ts` (điều phối thứ tự phát, lặp, ghép timestamp từ gốc/từ người học, chọn bản ghi so tiến bộ).
- Component `ComparePanel` gắn vào `RepeatSession`: nút **So sánh**, phát lần lượt `Gốc → Bạn` (khoảng nghỉ 250 ms), nút **Đổi thứ tự**, nút **Lặp**, 2 hàng dạng sóng đồng bộ tiến trình phát, dòng từ bấm để nghe riêng từ đó ở cả hai bản, và bộ chọn bản ghi (`Vừa ghi` / `Bản đầu tiên` / `Bản tốt nhất`) khi có lịch sử.
- Admin xem trước (`/admin/lessons/[slug]/preview`): dùng đầy đủ nút **So sánh** với bản ghi tạm trong phiên, không gọi lưu DB/storage.
- Unit test (Vitest) cho `waveform.ts`, `compare.ts`, logic lưu `first`/`best` trong `speech-assess` route, và component `ComparePanel` / `RepeatSession`; pgTAP test cho migration mới.

**Ngoài phạm vi:**

- Giao diện cài đặt chọn thời hạn lưu (0/7/30/90 ngày), cron xóa bản ghi quá hạn, tải về dữ liệu và xóa tài khoản — thuộc [E07-US04](../../plan/stories/E07-US04.md).
- Mẹo sửa lỗi phát âm tiếng Việt theo từng âm vị — thuộc E06-US03.
- Báo cáo chấm sai — thuộc E06-US04.
- So sánh ở chế độ Shadow đồng thời / Shadow cả đoạn — chưa triển khai ở E05-US03/E05-US04.

**Anti-goal:** Bảng so sánh phát chồng hai luồng âm thanh lên nhau (gây ù/rối tai), hoặc làm rò rỉ/cho phép đọc bản ghi của người học khác, hoặc vô tình lưu bản ghi khi admin xem trước / khi `recording_retention_days = 0`.

## 5. Giải pháp

Mở rộng theo đúng luồng dữ liệu hiện có của `RepeatSession` và `POST /api/speech-assess`:

1. **Tầng dữ liệu & lưu trữ (`db/migrations/`, `src/lib/scoring/recordings.ts`, `src/app/api/speech-assess/route.ts`, `src/features/player/data.ts`):**
   - Thêm cột `recording_retention_days` (mặc định 30) trên `public.profile` và `audio_expires_at` trên `public.speech_attempt`.
   - Viết helper server `src/lib/scoring/recordings.ts` gom toàn bộ nghiệp vụ: đọc cấu hình retention của user, quyết định có lưu WAV hay không (`first` hoặc `overall >= best`), upload WAV qua `putObject("recordings", recordingPath(userId, ...))`, cắt tỉa `best` cũ (update DB `audio_path = null, audio_expires_at = null` + `deleteObject` best-effort), và tổng hợp `{ first, best }` kèm signed URL qua `createRecordingSignedUrl`.
   - Khi `persist=1` (chế độ `learner`), `POST /api/speech-assess` gọi helper này trong cùng ngữ cảnh `withUser(user, ...)` và trả `savedRecordings` trong JSON response. Ở chế độ `preview` (`persist=0`), hoàn toàn không ghi storage hay DB.

2. **Tầng âm thanh & dạng sóng (`src/features/shadowing/waveform.ts`, `src/features/shadowing/compare.ts`):**
   - `extractWavPeaks(wavBytes, barCount)`: đọc header `data` chunk của WAV PCM 16-bit mono, lấy mẫu trực tiếp thành mảng `barCount` giá trị chuẩn hóa `[0.08..1]` (nhanh, thuần JS, không phụ thuộc Web Audio API, dễ unit test).
   - `extractAudioBufferPeaks(channelData, barCount, startRatio, endRatio)`: trích đỉnh sóng cho đoạn `[startMs, endMs]` của `AudioBuffer` câu gốc hoặc bản ghi đã lưu; cache `AudioBuffer` theo URL ở client.
   - `buildCompareSteps(order, refRange, userRange)`: sinh danh sách bước phát tuần tự (1 hoặc 2 bước tùy có đủ timestamp hay không), đảm bảo luôn dừng audio kia trước khi phát audio tiếp theo, có khoảng nghỉ ngắn 250 ms giữa hai bản, hỗ trợ đổi thứ tự và lặp vô hạn cho đến khi dừng hoặc rời trang (`visibilitychange` / unmount / đổi câu).

3. **Tầng UI (`src/features/shadowing/components/compare-panel.tsx`, tích hợp vào `repeat-session.tsx`):**
   - Ở `phase === "result"`, thêm nút **So sánh** ngay trong vùng kết quả (khi điểm `< PASS_SCORE` dùng nút nổi bật).
   - `ComparePanel` hiển thị gọn gàng, rõ ràng: thanh điều khiển (`Phát`/`Dừng`, `Gốc → Bạn` / `Bạn → Gốc`, `Lặp`, `Đóng`), bộ chọn nguồn giọng người học (`Vừa ghi` / `Bản đầu tiên` / `Bản tốt nhất` nếu có), 2 hàng dạng sóng có nhãn tên, thời lượng và thanh tiến trình đồng bộ rAF, cùng hàng từ bấm được (kèm nút "Cả câu" để quay lại so sánh cả câu).

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Dùng thư viện `wavesurfer.js` để vẽ dạng sóng | Vi phạm quy tắc tránh thêm thư viện ngoài không cần thiết; bundle nặng và cần quản lý lifecycle WebAudio phức tạp hơn nhu cầu 2 hàng thanh biên độ gọn nhẹ |
| Lưu mọi lần thử lên kho `recordings` rồi chỉ hiển thị `first`/`best` | Lãng phí dung lượng object storage và tăng chi phí bandwidth không cần thiết; bản ghi hiện tại đã có sẵn trong RAM trình duyệt (`Blob URL`) |
| Mở bảng So sánh trong một trang/route riêng | Phá vỡ nhịp luyện tập của `RepeatSession`, làm mất `lastWavUrl` khi admin xem trước (không lưu server) |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Migration mới `db/migrations/<ts>_speech_recordings_retention.sql`:
    - `alter table public.profile add column recording_retention_days integer not null default 30 check (recording_retention_days in (0, 7, 30, 90));`
    - `alter table public.speech_attempt add column audio_expires_at timestamptz;`
    - Constraint `speech_attempt_audio_expires_check`: `audio_path is not null or audio_expires_at is null`.
    - Index `speech_attempt_audio_expires_idx on public.speech_attempt (audio_expires_at) where audio_path is not null and audio_expires_at is not null`.
- **API / server:**
  - `POST /api/speech-assess`: giữ nguyên contract cũ, bổ sung xử lý lưu WAV khi `persist=1` và `recording_retention_days > 0`, trả thêm trường tùy chọn `savedRecordings?: { first: SavedRecordingView | null; best: SavedRecordingView | null }` trong JSON 200.
  - `src/features/player/data.ts`: bổ sung `savedSpeechRecordings: Record<string, SavedRecordingPair>` (chỉ bản còn hạn, URL ký bằng `createRecordingSignedUrl(userId, audioPath)`).
  - Route `/media/recordings/[...path]` đã tồn tại, chỉ phục vụ khi chữ ký HMAC hợp lệ và còn hạn (≤ 1 giờ), `Cache-Control: private, no-store`.
- **UI:**
  - `RepeatSession` (`phase === "result"`): thêm nút **So sánh**; khi bấm thì hủy đếm ngược tự chuyển câu và mở `ComparePanel`.
  - `ComparePanel`:
    - Trạng thái: `idle` | `playing_ref` | `pause_between` | `playing_user` | `error`.
    - Điều khiển: Phát/Dừng, Đổi thứ tự (`Gốc → Bạn` / `Bạn → Gốc`), Lặp (`aria-pressed`), Đóng.
    - Nguồn giọng của bạn: `Vừa ghi` (luôn có sau khi ghi), `Bản đầu tiên` (kèm điểm), `Bản tốt nhất` (kèm điểm) — chỉ hiện thanh chọn khi có ít nhất 1 bản đã lưu khác bản hiện tại.
    - 2 hàng dạng sóng trên (Câu gốc, màu `azure`) – dưới (Giọng của bạn, màu `tangerine`), có thanh tiến trình và nhãn trạng thái `aria-live="polite"`.
    - Dòng chọn phạm vi: chip `Cả câu` + các chip từ bấm được (có màu + icon trạng thái phát âm); bấm 1 từ phát riêng đoạn từ đó ở cả hai bản.
- **Dịch vụ ngoài, biến môi trường:** Không cần dịch vụ ngoài hay biến môi trường mới (dùng `AUTH_SECRET` và `STORAGE_DRIVER` / `STORAGE_DIR` đã có).

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Phát lần lượt gốc → người học, có nút đổi thứ tự và lặp | `ComparePanel` + `compare.ts` phát tuần tự hai audio (nghỉ 250 ms), có nút đổi thứ tự (`Gốc → Bạn` ↔ `Bạn → Gốc`) và nút lặp (`aria-pressed`), hiển thị 2 hàng dạng sóng trên – dưới đồng bộ tiến trình | Unit test (`compare.test.ts`, `waveform.test.ts`, `compare-panel.test.tsx`) + kiểm tra UI bằng Playwright (375 / 768 / 1280 px) |
| Bấm vào từ phát đúng đoạn của từ trong cả hai bản (dùng timestamp từ kết quả chấm) | Dùng `matchReferenceWords` lấy `[s, e]` câu gốc và `WordScore.startMs` / `endMs` của bản ghi người học; bấm từ phát đúng cặp khoảng thời gian (có đệm nhẹ 40 ms cho câu gốc, kẹp trong biên) | Unit test (`compare.test.ts`, `compare-panel.test.tsx`) |
| Giữ bản ghi đầu tiên và bản tốt nhất của mỗi câu để so tiến bộ, nếu người học cho phép lưu (mặc định 30 ngày trước khi có E07-US04) | Cột `profile.recording_retention_days` (default 30) & `speech_attempt.audio_expires_at`; `POST /api/speech-assess` lưu WAV cho `first` & `best`, xóa `best` cũ khi có bản tốt hơn, không lưu khi retention = 0 hoặc `preview`; `data.ts` tải bản còn hạn kèm signed URL | Unit test (`recordings.test.ts`, `speech-assess/route.test.ts`) + pgTAP test migration/RLS (`npm run db:check`) |
| Admin xem trước dùng được nút So sánh với bản ghi của chính mình (không lưu) | `RepeatSession` ở `mode="preview"` giữ `lastWavBytes` / `lastWavUrl` cục bộ để mở `ComparePanel`, gửi `persist=0` nên không ghi DB hay kho `recordings` | Unit test (`repeat-session.test.tsx`) + kiểm tra UI ở `/admin/lessons/[slug]/preview` |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/speech-assess` hoặc đoán URL `/media/recordings/<other_user_id>/...` bằng phiên của mình | `POST /api/speech-assess` luôn dùng `user.id` từ phiên server để tạo `recordingPath(user.id, ...)` và ký URL; `/media/recordings` kiểm chữ ký HMAC khớp path + hạn; RLS chặn đọc/ghi `speech_attempt` của user khác | Unit test `speech-assess/route.test.ts` + pgTAP RLS test |
| Người học đặt `recording_retention_days = 0` (hoặc admin ở chế độ `preview`) | Không gọi `putObject`, `audio_path` và `audio_expires_at` đều `null`; không tạo file mới trong `.storage/recordings/` | Unit test `recordings.test.ts` + `speech-assess/route.test.ts` |
| Người học bấm đổi thứ tự, đổi từ, tắt panel hoặc chuyển tab giữa lúc đang phát so sánh | Hủy ngay timer nghỉ 250 ms và dừng cả 2 `HTMLAudioElement`, không bao giờ phát chồng 2 audio hay tiếp tục lặp sau khi unmount/ẩn tab | Unit test `compare-panel.test.tsx` |
| Bản ghi cũ bị lỗi mạng khi xóa file trên storage (`deleteObject` thất bại) sau khi đã lưu bản tốt nhất mới | Không làm fail request chấm phát âm (200 OK vẫn trả kết quả + bản tốt nhất mới); DB đã cập nhật `audio_path = null` cho bản cũ | Unit test `recordings.test.ts` |
| Dữ liệu timestamp từ bị thiếu (`startMs/endMs = null`, `omission` hoặc `insertion`) | Không crash hay tua `NaN`; phát bản còn lại có timestamp hợp lệ và hiện ghi chú rõ ràng cho người học | Unit test `compare.test.ts` + `compare-panel.test.tsx` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Trình duyệt (đặc biệt Safari/mobile) chặn `audio.play()` khi chuyển từ bản 1 sang bản 2 sau `setTimeout(250 ms)` hoặc lỗi decode `AudioBuffer` | Tạo `AudioElement` dùng chung ổn định, bắt lỗi `.play().catch(...)` để hiển thị thông báo nhẹ thay vì kẹt trạng thái; fallback dạng sóng nếu `decodeAudioData` lỗi |
| Hai request chấm điểm sát nhau gây race condition khi chọn `first`/`best` | `POST /api/speech-assess` đã có `createInFlightCoordinator(1)` khóa 1 lượt/người tại một thời điểm, kết hợp sắp xếp xác định `created_at ASC, id ASC` và `overall DESC, created_at DESC, id DESC` |
| Thay đổi DB schema cần sinh lại `src/lib/db/types.ts` và chạy pgTAP | Chạy `npm run db:reset`, `npm run db:types`, `npm run db:check` (với Postgres local) trong Pha 3c |

## 10. Chia bước lớn

1. **DB & Types:** Tạo migration thêm `profile.recording_retention_days` và `speech_attempt.audio_expires_at`, thêm pgTAP test, chạy `db:reset` + `db:types`.
2. **Server lưu & đọc bản ghi:** Viết `src/lib/scoring/recordings.ts`, tích hợp vào `POST /api/speech-assess` và `src/features/player/data.ts`, cập nhật `src/lib/scoring/types.ts` và `src/lib/scoring/client.ts` + unit test.
3. **Logic dạng sóng & so sánh thuần:** Viết `src/features/shadowing/waveform.ts` và `src/features/shadowing/compare.ts` + unit test đầy đủ.
4. **UI So sánh & tích hợp:** Thêm copy vào `src/content/shadowing.ts`, tạo `src/features/shadowing/components/compare-panel.tsx`, tích hợp vào `RepeatSession`, `ShadowingStep`, `LessonFlow`, trang `/lesson/[slug]/learn` + unit test.
5. **Xác minh & kiểm tra UI:** Chạy `verify.mjs`, `verify.mjs db`, và kiểm tra UI thực tế bằng Playwright ở 375 / 768 / 1280 px.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có sẵn, không cần thêm
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
