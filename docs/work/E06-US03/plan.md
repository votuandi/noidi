---
id: E06-US03
status: approved
updated: 2026-12-20
---

# Plan · E06-US03 · Mẹo sửa lỗi bằng tiếng Việt

## 1. Hiểu story

Sau khi người học đọc một câu tiếng Anh và được chấm phát âm, nếu hệ thống phát hiện lỗi đặc trưng của người Việt khớp với một luật **Đã duyệt** trong `/admin/error-rules` (ví dụ thiếu âm cuối `/s/` trong *works*), kết quả chấm sẽ hiện thẻ **"Lỗi: thiếu âm cuối /s/ trong *works*"**. Người học bấm vào thẻ để đọc giải thích ngắn (tối đa 2 câu), xem mẹo đặt lưỡi và môi, nghe cặp từ tối thiểu (*work – works*), luyện 3 câu ngắn ngay trong thẻ có chấm điểm, rồi quay lại câu ban đầu để thử lại. Nếu không khớp luật nào, giao diện chỉ hiện thông tin từ/âm vị như hiện có và không bịa giải thích. Phía admin tiếp tục quản trị nội dung luật ở `/admin/error-rules` và thấy số lần khớp trong 7 ngày cập nhật thật từ các lượt chấm của người học.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/lib/scoring/error-rules.ts` | Kiểu `VnErrorRuleRecord`, `MatchedErrorRule`, validator, hàm ánh xạ thuần `matchErrorRules(assessment, rules, { threshold, limit })`, kiểm tra `isValidErrorRuleAudioPath` | Tái sử dụng trực tiếp ở server để ánh xạ kết quả chấm sang luật đã duyệt |
| `db/seed/vn-error-rules.json` & `db/scripts/seed-error-rules.mjs` | Đã có 22 luật khởi đầu phủ đủ âm cuối (`/s,z,t,d,k,v,l/`), cụm phụ âm, `/θ,ð/`, `/ʃ–s/`, `/ʒ,dʒ,tʃ/`, `/ɹ–l/`, nguyên âm dài–ngắn, trọng âm từ; `audioPath` đang `null` | Đáp ứng ≥ 20 luật đã duyệt; bổ sung script sinh/nạp audio cho các slot còn trống khi có TTS |
| `db/migrations/20261219223000_vn_error_rules_admin.sql` | Bảng `vn_error_rule` (RLS: người học đọc `approved`, admin đọc/ghi tất cả) và `vn_error_rule_match_log` (ẩn danh, không có `user_id`, chỉ admin SELECT) | Không cần migration mới; ghi log lượt khớp bằng `system()` giống `speech_usage_log` |
| `src/features/admin/error-rules.ts` | DAL admin đọc `vn_error_rule` kèm `matches_7d` từ `vn_error_rule_match_log` trong 7 ngày qua | Tự động phản ánh số lần khớp thật ngay khi `/api/speech-assess` ghi log |
| `src/app/api/speech-assess/route.ts` | Xác thực Origin + phiên + speech token, kiểm quota & in-flight, chấm phát âm, lưu `speech_attempt` (nếu `persist=1`) | Bổ sung ánh xạ luật `approved`, trả `matchedErrorRules` trong kết quả và ghi log `vn_error_rule_match_log` (khi không phải chấm drill) |
| `src/lib/scoring/types.ts` & `src/lib/scoring/client.ts` | `AssessmentResult`, `AssessOptions`, `createBrowserScoringClient` | Mở rộng kiểu `MatchedErrorRuleView` trên `AssessmentResult` và tùy chọn `purpose?: "sentence" \| "drill"` |
| `src/features/scoring/components/pronunciation-feedback.tsx` | Hiển thị điểm tổng, chip từ, thẻ chi tiết âm vị, tối đa 2 lỗi ưu tiên | Gắn danh sách thẻ mẹo sửa lỗi (`ErrorRuleTips`) ngay dưới kết quả, truyền callback thử lại câu gốc |
| `src/features/shadowing/components/repeat-session.tsx` & `src/app/dev/scoring/scoring-dev-client.tsx` | Hai màn hình gọi `/api/speech-assess` và render `PronunciationFeedback` | Truyền ngưỡng trình độ & callback quay lại thử lại câu gốc để kiểm tra được ngay trên cả trang học lẫn `/dev/scoring` |
| `src/features/scoring/recorder.ts` | `createWavRecorder` ghi WAV 16 kHz mono trên trình duyệt | Tái sử dụng để ghi âm và chấm 3 câu luyện ngắn ngay trong thẻ mẹo |
| `src/lib/tts/error-rule-tts.ts` | `synthesizeErrorRuleAudio` (Azure TTS hoặc Fake TTS khi `NOIDI_TTS_FAKE=1`) | Dùng cho script `db:seed:error-rules:audio` sinh audio mẫu cho 22 luật seed |

## 3. Câu hỏi và quyết định

*(Người dùng yêu cầu tự chọn theo phương án khuyến nghị, không mở vòng hỏi đáp phụ trước khi trình plan.)*

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Ánh xạ luật và ghi log thực hiện ở đâu? | Thực hiện ở server ngay trong `POST /api/speech-assess` (truy vấn thẳng `vn_error_rule where status = 'approved'`), trả kèm `matchedErrorRules` trong `AssessmentResult`. Không cache cũ để sửa luật ở admin thấy ngay ở lần chấm kế tiếp. | Khuyến nghị (theo kiến trúc repo) |
| 2 | Chấm 3 câu luyện ngắn (drill) trong thẻ có tạo thẻ lỗi lồng nhau và cộng `matches_7d` không? | Gửi `purpose=drill` tới `POST /api/speech-assess`: vẫn kiểm speech token, in-flight và trừ quota giây/ngày ở server, nhưng **không** ánh xạ luật đệ quy và **không** ghi `vn_error_rule_match_log`. | Khuyến nghị (tránh phồng thống kê & lồng UI) |
| 3 | Giới hạn bao nhiêu thẻ lỗi hiển thị mỗi câu? | Tối đa 2 thẻ lỗi khớp theo `priority` tăng dần rồi `lowestScore` tăng dần (đồng bộ với nguyên tắc tối đa 2 lỗi ưu tiên của E06-US02). | Suy ra từ E06-US02 & `matchErrorRules` |
| 4 | Audio của cặp từ tối thiểu & 3 câu luyện ở 22 luật seed hiện đang `null` xử lý thế nào? | Bổ sung script `npm run db:seed:error-rules:audio` sinh audio `.mp3` vào kho `lessons/error-rules/...` (Azure TTS hoặc Fake TTS khi `NOIDI_TTS_FAKE=1`) và cập nhật DB. Trên UI, nếu slot chưa có audio thì vẫn hiển thị chữ/IPA và nhãn "Chưa có audio mẫu", không hiện nút hỏng. | Khuyến nghị (đáp ứng AC2 & graceful fallback) |
| 5 | Ngưỡng điểm khớp luật theo trình độ lấy từ đâu? | Gửi tùy chọn `level` (`A2` \| `B1` \| `B2` \| `default`) hoặc lấy từ bài học khi `persist=1`, server tra `getActiveSpeechColorThresholds()` để truyền `threshold` vào `matchErrorRules`, giúp khớp đồng bộ với màu hiển thị trên UI. | Khuyến nghị (đồng bộ E06-US02) |

## 4. Phạm vi

**Trong phạm vi:**

- Server helper đọc luật `status = 'approved'` tường minh, ánh xạ bằng `matchErrorRules`, chuyển `audioPath` hợp lệ sang URL `/media/lessons/...`, và ghi log ẩn danh vào `vn_error_rule_match_log` (không có `user_id`, tối đa 1 dòng mỗi luật trong 1 lượt chấm câu).
- Cập nhật `POST /api/speech-assess`, `AssessmentResult`, `createBrowserScoringClient` hỗ trợ `purpose` (`"sentence"` | `"drill"`), `level` tùy chọn và trả `matchedErrorRules`.
- UI thẻ mẹo sửa lỗi (`ErrorRuleTips` + `ErrorRuleDrillItem`) gắn vào `PronunciationFeedback`:
  - Tiêu đề thẻ dạng `Lỗi: <tên lỗi> trong <từ>` (ví dụ `Lỗi: thiếu âm cuối /s/ trong works`).
  - Mở thẻ: giải thích ngắn (≤ 2 câu), mẹo đặt lưỡi/môi, cặp từ tối thiểu kèm phát audio từng từ & cặp A–B, 3 câu luyện ngắn có phát audio mẫu + ghi âm WAV + chấm điểm ngay trong thẻ, nút **Quay lại câu ban đầu và thử lại**.
  - Không khớp luật nào → không hiện khối thẻ mẹo, chỉ hiện thông tin âm vị hiện có.
- Nối callback **Quay lại câu ban đầu và thử lại** trong `RepeatSession` và `/dev/scoring`.
- Script `db/scripts/seed-error-rules-audio.mjs` (`npm run db:seed:error-rules:audio`) sinh audio cho cặp từ & 3 câu luyện của bộ luật seed (hỗ trợ Azure TTS và `NOIDI_TTS_FAKE=1`).
- Kiểm thử unit (mapper server, API route, UI component) và kiểm thử tích hợp/E2E (bao gồm kịch bản "works" bỏ `/s/`, luyện 3 câu drill, admin sửa giải thích → lần chấm sau hiện nội dung mới, admin thấy `matches_7d` tăng).

**Ngoài phạm vi:**

- Không thay đổi màn hình quản trị `/admin/error-rules` (đã hoàn thành ở E06-US05; màn hình đó đã sẵn cột `matches_7d` đọc từ `vn_error_rule_match_log`).
- Không làm thống kê tiến bộ 4 tuần hay bảng lỗi hay mắc nhất của từng người học trên trang `/progress` (thuộc Epic E07).
- Không tạo thêm migration DB mới vì `vn_error_rule` và `vn_error_rule_match_log` đã đủ schema và RLS.
- Không gọi LLM sinh giải thích tự do khi không khớp luật.

**Anti-goal:** Hiện giải thích bịa khi không khớp luật nào, để lộ luật `draft` chưa duyệt ra giao diện người học, hoặc để việc luyện drill làm hỏng tiến độ câu gốc / lách hạn mức chấm phát âm / làm phồng thống kê khớp 7 ngày.

## 5. Giải pháp

Mở rộng trực tiếp luồng chấm phát âm hiện có thay vì tạo API riêng: sau khi `POST /api/speech-assess` nhận `AssessmentResult` từ adapter chấm điểm, nếu `purpose !== "drill"`, server truy vấn danh sách luật đã duyệt (`where status = 'approved'`) qua `withUser(user, ...)`, chạy `matchErrorRules` với `threshold` theo trình độ, ánh xạ các đường dẫn audio hợp lệ qua `lessonMediaUrl()`, ghi nhận các `rule_id` duy nhất vừa khớp vào `vn_error_rule_match_log` qua `system()` (best-effort, ẩn danh), rồi trả `matchedErrorRules` ngay trong `result`. Nhờ truy vấn trực tiếp bảng nhỏ có sẵn index, mọi chỉnh sửa nội dung luật ở `/admin/error-rules` có hiệu lực tức thì ở lần chấm kế tiếp.

Ở phía client, `PronunciationFeedback` hiển thị danh sách thẻ mẹo sửa lỗi ngay khi `result.matchedErrorRules` có phần tử. Bấm vào thẻ sẽ mở phần hướng dẫn tiếng Việt (giải thích, khẩu hình, cặp từ tối thiểu phát audio bằng `HTMLAudioElement` 1 luồng tại một thời điểm) và khu vực luyện 3 câu ngắn dùng lại `createWavRecorder` + `createBrowserScoringClient` với `purpose: "drill"`. Mỗi câu luyện hiển thị điểm tổng và các từ tô màu ngay tại chỗ mà không làm mất trạng thái câu ban đầu; bấm **Quay lại câu ban đầu và thử lại** sẽ đóng thẻ và kích hoạt lại lượt thử câu gốc.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tải toàn bộ danh sách `vn_error_rule` xuống client rồi chạy `matchErrorRules` ở trình duyệt | Phải thêm endpoint đọc luật + endpoint ghi log riêng (dễ bị client spam giả số lần khớp `matches_7d`), và cần cơ chế đồng bộ cache khi admin sửa luật |
| Chấm 3 câu drill qua route riêng `/api/error-rule-drill` | Nhân đôi logic xác thực token, kiểm WAV, khóa in-flight và giới hạn giây/ngày của `/api/speech-assess` |
| Dùng LLM tạo mẹo khi không khớp luật nào | Vi phạm thẳng AC4 ("Không khớp luật nào thì chỉ hiện thông tin âm vị, không bịa giải thích") và tăng độ trễ/chi phí |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** Không đổi schema DB. Đọc `public.vn_error_rule` (`status = 'approved'`) qua `withUser`; ghi ẩn danh `(rule_id)` vào `public.vn_error_rule_match_log` qua `system()`.
- **API / server:**
  - `src/lib/scoring/error-rules-server.ts` (`server-only`): `matchApprovedErrorRulesForAssessment(user, result, { threshold, limit })` và `recordErrorRuleMatches(ruleIds)`.
  - `POST /api/speech-assess`: nhận thêm `purpose` (`"sentence"` mặc định | `"drill"`) và `level` (`"default" | "A2" | "B1" | "B2"` tùy chọn). Khi `purpose === "sentence"` (không lỗi): trả `result.matchedErrorRules` (tối đa 2 luật, kèm `audioUrl` đã chuẩn hóa) và ghi log `vn_error_rule_match_log`. Khi `purpose === "drill"`: trả `matchedErrorRules: []` và không ghi log.
  - Script `db/scripts/seed-error-rules-audio.mjs`: sinh và nạp audio `.mp3` cho cặp từ tối thiểu + 3 câu luyện của các luật chưa có audio (dùng Azure TTS hoặc `NOIDI_TTS_FAKE=1`).
- **UI:**
  - `src/features/scoring/components/error-rule-tips.tsx` (`"use client"`):
    - Trạng thái đóng: danh sách 1–2 thẻ nút bấm `Lỗi: <titleVi> trong <từ>` (vùng chạm ≥ 44 px, icon + nhãn rõ ràng).
    - Trạng thái mở: giải thích ngắn, khung mẹo khẩu hình, danh sách cặp từ tối thiểu có nút Nghe từng từ / nghe cả cặp, 3 câu luyện ngắn có nút Nghe mẫu + Ghi âm/Dừng + điểm & màu từng từ + nút Thử lại, nút **Quay lại câu ban đầu và thử lại**.
    - Trạng thái biên: hết quota / lỗi chấm / thiếu quyền micro trong drill hiện thông báo gọn trong thẻ; thiếu audio hiện nhãn "Chưa có audio mẫu".
  - `src/features/scoring/components/pronunciation-feedback.tsx`: render `<ErrorRuleTips />` khi `result.matchedErrorRules?.length > 0`; không render gì thêm khi rỗng.
  - `src/features/shadowing/components/repeat-session.tsx` & `src/app/dev/scoring/scoring-dev-client.tsx`: truyền `levelKey` vào `assess(..., { level })` và truyền `onRetrySentence` vào `PronunciationFeedback`.
- **Dịch vụ ngoài, biến môi trường:** Không thêm biến môi trường mới. Tái sử dụng `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `NOIDI_SPEECH_FAKE`, `NOIDI_TTS_FAKE` đã có trong `.env.example`.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| ≥ 20 luật **đã duyệt** phủ đủ nhóm âm vị (âm cuối `/s,z,t,d,k,v,l/`, cụm phụ âm, `/θ,ð/`, `/ʃ–s/`, `/ʒ,dʒ/`, `/r–l/` đầu từ, nguyên âm dài–ngắn, trọng âm từ) | Bộ 22 luật trong `db/seed/vn-error-rules.json` (nạp `approved` qua `db:seed:error-rules`) + kiểm tra đủ độ phủ từng nhóm âm vị | Unit (`error-rules-seed.test.ts` mở rộng kiểm đủ từng nhóm âm vị AC1) |
| Mỗi luật có tên lỗi, giải thích ≤ 2 câu, mẹo khẩu hình, cặp từ tối thiểu, 3 câu luyện có audio | Validator bắt buộc đủ trường; script `db:seed:error-rules:audio` sinh audio cho cặp từ + 3 câu luyện; UI phát audio và xử lý đẹp nếu audio chưa có | Unit (`error-rules-seed.test.ts` + test script audio với `NOIDI_TTS_FAKE=1`), E2E/Playwright |
| Kết quả chấm ánh xạ sang luật theo âm vị và vị trí (đầu, giữa, cuối từ) | `POST /api/speech-assess` gọi `matchErrorRules` với `threshold` theo trình độ và trả `matchedErrorRules` (tối đa 2) + ghi `vn_error_rule_match_log` | Unit (`route.test.ts`, `error-rules-server.test.ts`), E2E ("works" thiếu `/s/` → thấy thẻ lỗi) |
| Không khớp luật nào thì chỉ hiện thông tin âm vị, không bịa giải thích | `matchedErrorRules` rỗng → `PronunciationFeedback` không hiện thẻ mẹo, chỉ hiện từ & âm vị | Unit (`pronunciation-feedback.test.tsx`, `route.test.ts`) |
| Nội dung luật do người có chuyên môn duyệt (`status = 'approved'`) | Truy vấn lọc tường minh `where status = 'approved'`; sửa luật ở admin có hiệu lực ở lần chấm kế tiếp; `matches_7d` tăng trong admin | Unit (`error-rules-server.test.ts`), E2E (sửa `explainVi` trong admin → lần chấm sau hiện nội dung mới & `matches_7d` tăng) |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Admin chấm phát âm ở trang học hoặc `/dev/scoring` khi có luật `status = 'draft'` khớp điều kiện (RLS SELECT cộng dồn OR cho phép admin đọc cả `draft`) | Câu SQL lọc tường minh `where status = 'approved'` nên **không bao giờ** trả luật `draft` ra thẻ mẹo người học | Unit (`error-rules-server.test.ts` xác nhận truy vấn có điều kiện `status = 'approved'`) + DB/E2E test |
| Client tự gọi `POST /api/speech-assess` bằng phiên của mình với `purpose=drill` hoặc lặp lại để lách hạn mức giây/ngày hoặc làm phồng `matches_7d` | Vẫn kiểm Origin, phiên, speech token, in-flight và trừ quota giây/ngày ở server; `purpose=drill` không ghi `vn_error_rule_match_log` và không trả `matchedErrorRules` | Unit (`src/app/api/speech-assess/route.test.ts`) |
| Dữ liệu `audioPath` trong DB chứa đường dẫn độc hại (`../`, URL ngoài) | `isValidErrorRuleAudioPath()` lọc bỏ và trả `audioUrl: null`, không tạo đường dẫn ra ngoài `error-rules/*.mp3` | Unit (`error-rules-server.test.ts`) |
| Một câu có 2 từ cùng khớp 1 luật (ví dụ *works* và *reports* đều thiếu `/s/`) | Gộp vào 1 thẻ luật (giữ đầy đủ `evidence` các từ khớp) và chỉ ghi 1 dòng cho `rule_id` đó trong `vn_error_rule_match_log` | Unit (`error-rules-server.test.ts`) |
| Người học đang nghe cặp từ tối thiểu hoặc audio câu mẫu rồi bấm ghi âm câu drill (hoặc đóng thẻ / chuyển câu) | Dừng mọi audio đang phát và hủy recorder sạch sẽ (release micro track), không rò rỉ âm thanh hay ghi đè trạng thái câu gốc | Unit (`error-rule-tips.test.tsx`) + kiểm tra UI Playwright |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Lỗi DB khi đọc luật hoặc ghi `vn_error_rule_match_log` làm hỏng luôn kết quả chấm phát âm chính | Bọc đọc luật và ghi log trong `try/catch` riêng biệt sau khi đã có `AssessmentResult`; lỗi phụ trả `matchedErrorRules: []` và không chặn response 200 |
| Người học ghi âm câu drill trên trình duyệt chưa cấp quyền micro hoặc dùng trong môi trường không có `AudioWorklet` | Bắt lỗi `createWavRecorder` gọn trong từng câu drill, hiện thông báo tiếng Việt cụ thể, giữ nguyên kết quả câu ban đầu |
| Audio mẫu của 22 luật seed chưa được sinh trong môi trường không có `AZURE_SPEECH_KEY` | Cung cấp script `npm run db:seed:error-rules:audio` hỗ trợ cả Azure TTS thật lẫn `NOIDI_TTS_FAKE=1` cho local/e2e; UI hiển thị trạng thái "Chưa có audio mẫu" khi `audioUrl === null` |

## 10. Chia bước lớn

1. **Mở rộng kiểu & server helper ánh xạ luật:** thêm `MatchedErrorRuleView` vào `src/lib/scoring/types.ts`, tạo `src/lib/scoring/error-rules-server.ts` (đọc luật `approved`, chuẩn hóa `audioUrl`, ghi log ẩn danh) + unit test.
2. **Tích hợp vào `POST /api/speech-assess` & browser client:** nhận `purpose` và `level`, gọi helper ánh xạ khi `purpose === "sentence"`, ghi `vn_error_rule_match_log`, cập nhật `createBrowserScoringClient` + unit test.
3. **Bổ sung kiểm độ phủ 22 luật seed & script sinh audio:** mở rộng `error-rules-seed.test.ts` kiểm đủ mọi nhóm âm vị của AC1; tạo `db/scripts/seed-error-rules-audio.mjs` + npm script `db:seed:error-rules:audio` + unit test.
4. **Xây dựng UI thẻ mẹo sửa lỗi & luyện 3 câu ngắn:** thêm chuỗi tiếng Việt trong `src/content/shadowing.ts`, tạo `src/features/scoring/components/error-rule-tips.tsx`, tích hợp vào `PronunciationFeedback`, `RepeatSession` và `/dev/scoring` + unit test component.
5. **Kiểm thử E2E & kiểm tra UI Playwright:** thêm test Playwright xác minh luồng "works" bỏ `/s/` → mở thẻ → luyện 3 câu có chấm điểm → quay lại thử lại, và admin sửa giải thích → lần chấm sau hiện nội dung mới + `matches_7d` tăng; chụp ảnh 375 / 768 / 1280 px.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có sẵn, không thêm mới
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
