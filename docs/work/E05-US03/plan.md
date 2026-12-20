---
id: E05-US03
status: approved
updated: 2026-12-20
---

# Plan · E05-US03 · Shadow có chữ, đồng thời

## 1. Hiểu story

Người học vào bước **Shadowing** của một bài học, xác nhận đang đeo tai nghe (nếu kiểm tra micro ở E05-US01 báo "Đang dùng loa" thì chế độ bị khóa), chọn chế độ **Shadow có chữ**, chọn tốc độ (gợi ý **0.75×** cho lần đầu), nghe đếm ngược 3 giây rồi nói đuổi theo audio trên từng đoạn dài 15–30 giây trong khi chữ sáng theo từng từ. Hết đoạn, bản ghi liên tục của cả đoạn được gửi chấm phát âm với văn bản tham chiếu của đoạn và hiển thị điểm tổng (kèm Trôi chảy, Ngữ điệu) cùng kết quả chi tiết theo từng câu trong đoạn; khi đạt ngưỡng, người học có thể tăng dần tốc độ `0.75× → 0.9× → 1×` hoặc chuyển sang đoạn tiếp theo. Ở phía Admin, trang bài học có nút **Xem đoạn shadow** mở màn hình xem danh sách đoạn tự chia (thời gian, các câu) và cho phép kéo/chuyển ranh giới sang câu bên cạnh rồi lưu lại.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/features/shadowing/components/shadowing-step.tsx` | Kiểm tra micro (`MicCheckPanel`), danh sách 4 chế độ; `repeat` đã mở, `shadowText` đang gắn nhãn "Sắp có" và khóa khi `availability.shadowText.locked` | Mở nút **Bắt đầu luyện** cho `shadowText` khi không bị khóa loa; chuyển sang `ShadowTextSession` khi chọn |
| `src/features/shadowing/mic-check.ts`, `use-mic-check.ts` | `modeAvailability(result)` đã khóa `shadowText` khi `result?.issues.includes("speaker")`; theo dõi `devicechange` | Tái sử dụng trực tiếp để chặn bắt đầu khi "Đang dùng loa" |
| `src/features/scoring/recorder.ts` | `createWavRecorder()` ghi âm liên tục qua `AudioWorklet` (fallback `ScriptProcessorNode`) ra WAV 16 kHz mono | Dùng để ghi âm liên tục cả đoạn 15–30 giây (tới ~40 s ở 0.75×) |
| `src/lib/scoring/wav.ts` | `parseWavInfo()` hiện chặn `MAX_ASSESS_AUDIO_SECONDS = 30`, `MAX_ASSESS_WAV_BYTES = 2 MB` (~65 s) | Hỗ trợ giới hạn 45 s cho chế độ `shadow_text` (vẫn nằm gọn trong 2 MB) để đoạn 30 s ở 0.75× (~40 s) không bị từ chối |
| `src/app/api/speech-assess/route.ts`, `src/lib/scoring/client.ts`, `src/lib/scoring/types.ts` | Hiện chỉ cho `mode = "repeat"` và `MAX_REFERENCE_TEXT_LEN = 500` | Mở rộng hỗ trợ `mode = "shadow_text"`, `MAX_REFERENCE_TEXT_LEN = 1200` (cho đoạn 30 s), kiểm tra danh sách `passageSegmentIds` hợp lệ và lưu `speech_attempt` (`mode = 'shadow_text'`) |
| `src/features/player/controls.ts` | `PlayerLesson`, `PlayerSegment`, `PlayerWord`, `segmentsFromPayload()` | Đọc thêm `shadowPassages` từ payload bài học nếu admin đã tùy chỉnh |
| `src/features/player/data.ts`, `src/features/admin/data.ts` | `getLearnLesson()` và `getPreviewLesson()` trả payload cho trang học và preview | Trả thêm `shadowPassages` (nếu có trong payload / file local) vào `LessonFlow` → `ShadowingStep` |
| `src/app/admin/lessons/system/[slug]/page.tsx`, `src/app/admin/lessons/[slug]/page.tsx`, `src/app/admin/lessons/[slug]/preview/actions.ts` | Trang bài hệ thống và bài sản xuất; `saveTranscript` gọi RPC `save_lesson_content` tăng phiên bản `lesson_content` | Thêm nút **Xem đoạn shadow** dẫn tới `/admin/lessons/[slug]/shadow-passages` (hỗ trợ `?source=db`), lưu ranh giới đoạn qua RPC `save_lesson_content` (DB) hoặc file `shadow-passages.json` (local) |
| `packages/lesson-schema/lesson.schema.json`, `pipeline/src/noidi_pipeline/lesson/package.py` | Định nghĩa JSON Schema gói bài và bước đóng gói `lesson.json` | Thêm trường tùy chọn `shadowPassages` vào schema (sinh lại `lesson.generated.ts`) và đọc `shadow-passages.json` khi đóng gói |
| `src/content/shadowing.ts`, `src/content/admin.ts` | Toàn bộ chuỗi giao diện tiếng Việt cho shadowing và admin | Bổ sung copy cho chế độ Shadow có chữ và màn hình Xem đoạn shadow |

## 3. Câu hỏi và quyết định

Người dùng yêu cầu tự chốt theo phương án khuyến nghị, không cần hỏi đáp:

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Lưu ranh giới đoạn shadow mà admin chỉnh ở đâu để hoạt động cho cả bài DB lẫn bài sản xuất local? | Thêm trường tùy chọn `shadowPassages?: SegmentId[][]` vào `packages/lesson-schema/lesson.schema.json`. Ở nguồn DB, lưu bằng RPC `public.save_lesson_content()` sẵn có (tạo phiên bản `lesson_content` mới, kiểm `requireAdmin` + `validateLesson`). Ở nguồn local, lưu vào `content/lessons/<slug>/shadow-passages.json` (khi `NOIDI_ADMIN_PIPELINE=1`) và `package.py` tự gộp vào `lesson.json` khi đóng gói. Bài cũ không có `shadowPassages` tự chia theo thuật toán 15–30 s. | Khuyến nghị (không cần migration DB, tái sử dụng RPC sẵn có, tương thích ngược) |
| 2 | Xử lý thời lượng audio và độ dài văn bản tham chiếu thế nào khi đoạn 30 s phát ở tốc độ 0.75× (kéo dài tới 40 s)? | Với `mode === "shadow_text"`, `POST /api/speech-assess` cho phép `maxSeconds = 45` (vẫn < 2 MB = 65 s) và `referenceText` tối đa 1.200 ký tự, timeout 15 s; `mode === "repeat"` vẫn giữ 30 s và 500 ký tự. | Khuyến nghị (tránh lỗi 400 giả khi shadow đoạn 25–30 s ở 0.75×) |
| 3 | Lưu `speech_attempt` cho một đoạn nhiều câu như thế nào mà không cần đổi schema DB? | Lưu 1 dòng `speech_attempt` với `mode = 'shadow_text'`, `segment_id = passageSegmentIds[0]` (thỏa mãn check `^s[1-9][0-9]*$`), điểm tổng + `words` do server tính, và `raw` ghi thêm `{ passageIndex, passageSegmentIds, speed }`. Không lưu file audio lên kho recordings ở story này (E05-US05 chỉ cho `repeat`). | Khuyến nghị (khớp `speech_attempt` và `SHADOW_MODES` trong `catalog.ts`) |
| 4 | Ngưỡng điểm để gợi ý tăng tốc độ `0.75× → 0.9× → 1×` là bao nhiêu? | `overall >= 75` (thống nhất với ngưỡng đạt ở E05-US02). Khi đạt ≥ 75 ở `0.75×`, hiện nút nổi bật **Tăng lên 0.9×**; đạt ≥ 75 ở `0.9×`, hiện **Tăng lên 1×**. Người học vẫn tự chọn được cả 3 tốc độ bất kỳ lúc nào. | Khuyến nghị (nhất quán toàn epic E05) |
| 5 | Xác nhận đeo tai nghe trước khi bắt đầu Shadow có chữ hoạt động ra sao? | Nếu E05-US01 báo `"speaker"` → khóa cứng nút **Shadow có chữ**, không vào được phiên. Nếu E05-US01 đã đo không phải `"speaker"` → mở vào phiên với xác nhận đeo tai nghe sẵn sàng. Nếu chưa chạy E05-US01 → yêu cầu đánh dấu xác nhận "Tôi đang đeo tai nghe" (kèm nút quay lại kiểm tra micro) mới bật nút **Bắt đầu đoạn**. | Khuyến nghị (đáp ứng cả AC3 lẫn bước 1 của User journey) |

## 4. Phạm vi

**Trong phạm vi:**

- Thuật toán chia bài học thành các đoạn 15–30 giây theo ranh giới câu (`autoBuildShadowPassages`), hàm kiểm tra/chuẩn hóa ranh giới tùy chỉnh (`resolveShadowPassages`) và thao tác dịch ranh giới sang câu bên cạnh (`movePassageBoundary`).
- Mở rộng `lesson.schema.json` với trường tùy chọn `shadowPassages` + cập nhật `package.py` đọc `shadow-passages.json` nếu có.
- Màn hình admin `/admin/lessons/[slug]/shadow-passages` (hỗ trợ `?source=db` và local) cùng nút **Xem đoạn shadow** trên trang bài hệ thống (`/admin/lessons/system/[slug]`) và trang bài sản xuất (`/admin/lessons/[slug]`): hiển thị danh sách đoạn (thời gian bắt đầu/kết thúc, thời lượng, các câu), nút kéo/chuyển ranh giới giữa hai đoạn liền kề, nút đặt lại tự chia và nút lưu.
- Chế độ **Shadow có chữ** (`shadowText`) trong `ShadowingStep` (cả trang học lẫn preview admin):
  - Khóa cứng khi E05-US01 báo "Đang dùng loa" (`speaker`).
  - Xác nhận đeo tai nghe, chọn đoạn, chọn tốc độ `0.75×` (gợi ý lần đầu) / `0.9×` / `1×`.
  - Đếm ngược 3 giây → phát audio đoạn giữ cao độ + ghi âm liên tục đồng thời + tô sáng từng từ theo rAF + tự cuộn mượt trong khung.
  - Kết thúc đoạn → dừng ghi âm, gửi WAV 16 kHz mono + văn bản tham chiếu cả đoạn lên `POST /api/speech-assess` (`mode = "shadow_text"`).
  - Hiển thị điểm tổng đoạn (kèm Trôi chảy, Ngữ điệu và chênh lệch so với lần trước của cùng đoạn) + phân tách và hiển thị kết quả chi tiết theo từng câu trong đoạn (điểm câu + từng từ có màu và biểu tượng/nhãn).
  - Gợi ý tăng tốc độ `0.75× → 0.9× → 1×` khi đạt ngưỡng `>= 75`; nút lặp lại đoạn và chuyển đoạn tiếp theo; màn hình tổng kết phiên.
  - Xử lý lỗi mạng/timeout (giữ bản ghi + nút **Chấm lại**) và hết hạn mức ngày; gửi sự kiện `sentence_recorded` (`mode: "shadow_text"`) ở chế độ người học.

**Ngoài phạm vi:**

- Shadow không chữ và Shadow cả bài liền mạch (`E05-US04`).
- Lưu file ghi âm của chế độ shadow đồng thời lên kho recordings và đối chiếu sóng âm 2 rãnh (`E05-US05` đã xử lý cho `repeat`).
- Lưu tiến độ từng đoạn shadow vào bảng riêng trong DB (tiến độ từng đoạn trong phiên giữ ở state phiên, mỗi lượt chấm lưu `speech_attempt`).

**Anti-goal:** Audio phát và chữ sáng lệch nhịp hoặc ghi âm bị mất đầu/đuôi, hoặc đoạn chia quá ngắn/quá dài bị server từ chối vì giới hạn 30 s ở tốc độ 0.75× khiến người học không thể hoàn tất trọn vẹn một đoạn shadow 20 giây.

## 5. Giải pháp

1. **Module thuần chia đoạn và ánh xạ điểm từng câu (`src/features/shadowing/passages.ts`)**:
   - `autoBuildShadowPassages(segments)`: gom các câu liên tiếp theo ranh giới câu sao cho mỗi đoạn dài 15–30 s (ưu tiên ~20–25 s), tự cân bằng đoạn cuối nếu ngắn < 15 s mà có thể mượn câu từ đoạn trước để cả hai nằm trong 15–30 s.
   - `resolveShadowPassages(segments, customIds?)`: kiểm tra `customIds` phủ đúng, liên tiếp toàn bộ `segments` (không thiếu, không thừa, không đảo thứ tự); hợp lệ thì dùng, không thì fallback `autoBuildShadowPassages`.
   - `movePassageBoundary(passages, boundaryIndex, direction)`: dịch ranh giới giữa đoạn `i` và `i + 1` sang trái (`pull_next`: kéo câu đầu đoạn `i + 1` lên cuối đoạn `i`) hoặc phải (`push_prev`: đẩy câu cuối đoạn `i` xuống đầu đoạn `i + 1`), bảo đảm không tạo đoạn rỗng.
   - `splitPassageAssessmentBySentence(segments, result)`: đối chiếu `result.words` từ máy chấm với danh sách câu của đoạn theo thứ tự từ chuẩn hóa, tách ra `SentenceAssessment[]` gồm điểm câu, số lỗi, và mảng `WordScore[]` riêng từng câu.
   - `nextRecommendedSpeed(currentSpeed, overallScore)`: khi `overallScore >= 75`, trả về `0.9` (từ `0.75`) hoặc `1` (từ `0.9`), ngược lại `null`.

2. **Schema & lưu ranh giới đoạn cho Admin**:
   - Thêm `shadowPassages` tùy chọn vào `packages/lesson-schema/lesson.schema.json`, chạy `npm run schema:generate`.
   - Cập nhật `pipeline/src/noidi_pipeline/lesson/package.py` để gộp `shadow-passages.json` (nếu tồn tại và hợp lệ) vào `lesson.json`.
   - Thêm route `/admin/lessons/[slug]/shadow-passages` + server action `saveShadowPassages` (kiểm `requireAdmin`, kiểm `validateLesson`, ghi DB qua `save_lesson_content` hoặc ghi `shadow-passages.json` ở local khi `NOIDI_ADMIN_PIPELINE=1`).
   - Thêm nút **Xem đoạn shadow** trên `/admin/lessons/system/[slug]` và `/admin/lessons/[slug]`.

3. **Mở rộng `POST /api/speech-assess` & client adapter**:
   - `POST /api/speech-assess` nhận `mode = "shadow_text"`, `passageSegmentIds` (JSON array các `SegmentId`), `passageIndex`, `speed`.
   - Khi `mode === "shadow_text"`: dùng ngưỡng `maxSeconds = 45` trong `parseWavInfo()`, `maxReferenceTextLen = 1200`, timeout 15 s; kiểm tra mọi `segmentId` trong `passageSegmentIds` đều thuộc phiên bản bài học đang học trước khi gọi máy chấm; lưu `speech_attempt` với `mode = 'shadow_text'`, `segment_id = passageSegmentIds[0]`.

4. **Giao diện `ShadowTextSession`**:
   - Tích hợp vào `ShadowingStep`: khi `availability.shadowText.locked` là `true`, nút chế độ bị khóa cứng.
   - Trong `ShadowTextSession`: thanh chọn đoạn + xác nhận tai nghe + chọn tốc độ `0.75× / 0.9× / 1×` → đếm ngược 3–2–1 → phát audio + ghi âm liên tục + khung chữ sáng theo từ (rAF) + thanh tiến độ đoạn → chấm phát âm → thẻ kết quả đoạn (điểm tổng, Trôi chảy & Ngữ điệu kèm delta so với lần trước, gợi ý tăng tốc độ) + danh sách kết quả theo từng câu (điểm từng câu + từng từ màu kèm biểu tượng/nhãn).

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tách audio bản ghi của người học thành từng câu rồi gọi Azure N lần cho mỗi đoạn | Tốn N lần request/độ trễ nối tiếp, dễ cắt giữa từ vì người học nói đuổi trễ 0.5–1.5 s so với audio gốc; sai với AC2 ("gửi chấm với văn bản tham chiếu của đoạn"). |
| Thêm bảng DB mới `lesson_shadow_passage` | Dư thừa và phải viết migration + RLS + đồng bộ theo `lesson_content.version`; lưu trực tiếp `shadowPassages` trong `lesson_content.payload` vừa theo đúng phiên bản bài học vừa dùng lại RPC `save_lesson_content`. |
| Chỉ hiện nút "Xem đoạn shadow" dưới dạng modal nhỏ trong trang preview | Trang bài hệ thống (`/admin/lessons/system/[slug]`) không phải trang preview; tạo route `/admin/lessons/[slug]/shadow-passages` giúp truy cập trực tiếp từ cả trang bài hệ thống lẫn bài sản xuất. |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Không thêm migration DB mới; dùng `public.speech_attempt` (`mode = 'shadow_text'`, `segment_id = passageSegmentIds[0]`, `raw` chứa `passageIndex`, `passageSegmentIds`, `speed`).
  - `packages/lesson-schema/lesson.schema.json`: thêm trường tùy chọn `shadowPassages` (`SegmentId[][]`).
  - `src/features/player/controls.ts`: `PlayerLesson` có thêm `shadowPassages?: string[][]` (hoặc truyền prop riêng `shadowPassages?: string[][]` vào `LessonFlow` → `ShadowingStep`).
- **API / server:**
  - `POST /api/speech-assess`: mở rộng `mode: "repeat" | "shadow_text"`, `maxSeconds: 45` & `maxRefLen: 1200` cho `shadow_text`, xác thực `passageSegmentIds` thuộc bài `published`, lưu `speech_attempt` khi `persist === "1"`.
  - Server action `saveShadowPassages` (`src/app/admin/lessons/[slug]/shadow-passages/actions.ts`): kiểm `requireAdmin`, xác thực phủ đủ các câu liên tiếp, lưu DB qua `save_lesson_content` hoặc local `shadow-passages.json` (chỉ khi `NOIDI_ADMIN_PIPELINE=1`).
- **UI:**
  - Người học / Preview admin: `ShadowingStep` mở nút **Bắt đầu luyện** cho `shadowText` (khóa khi `"speaker"`), mở `ShadowTextSession` với các trạng thái `ready` / `countdown` / `shadowing` / `scoring` / `result` / `error` / `quota_exceeded` / `summary`.
  - Admin: nút **Xem đoạn shadow** tại `/admin/lessons/system/[slug]` và `/admin/lessons/[slug]`; trang `/admin/lessons/[slug]/shadow-passages` hiển thị danh sách đoạn, thời gian bắt đầu–kết thúc, danh sách câu trong từng đoạn, thanh điều khiển dịch ranh giới sang câu bên cạnh (nút Lên/Xuống + kéo thả), cảnh báo nếu đoạn ngoài 15–30 s, nút Đặt lại tự chia và nút Lưu.
- **Dịch vụ ngoài, biến môi trường:** Không thêm dịch vụ hay biến môi trường mới; dùng lại `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `NOIDI_SPEECH_FAKE`, `NOIDI_ADMIN_PIPELINE`.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Bài được chia thành đoạn 15–30 giây theo ranh giới câu; admin chỉnh được ranh giới theo câu | `autoBuildShadowPassages()` chia theo ranh giới câu 15–30 s; `movePassageBoundary()` dịch ranh giới sang câu kế bên; trang `/admin/lessons/[slug]/shadow-passages` + action `saveShadowPassages` + nút **Xem đoạn shadow** trên trang bài admin | Unit (`passages.test.ts`, `actions.test.ts`, `shadow-passages-editor.test.tsx`) + pytest (`package`) + UI Playwright |
| Ghi âm liên tục cả đoạn, gửi chấm với văn bản tham chiếu của đoạn; hiển thị kết quả theo từng câu | `ShadowTextSession` ghi WAV liên tục bằng `createWavRecorder()`, gửi cả đoạn tới `/api/speech-assess` (`mode = "shadow_text"`), `splitPassageAssessmentBySentence()` tách điểm và từ theo từng câu để hiển thị | Unit (`passages.test.ts`, `route.test.ts`, `shadow-text-session.test.tsx`) + UI Playwright |
| Không cho bắt đầu khi kiểm tra ở E05-US01 báo "Đang dùng loa" | `ShadowingStep` đọc `modeAvailability(result).shadowText.locked` để khóa nút bắt đầu và hiện nhãn `Khóa: cần tai nghe`; `ShadowTextSession` cũng khóa nút Bắt đầu nếu `speakerLocked === true` | Unit (`shadowing-step` / `shadow-text-session.test.tsx`) + UI Playwright |
| Có thể tăng dần tốc độ sau mỗi lần đạt ngưỡng: 0.75× → 0.9× → 1× | Chọn tốc độ `0.75× / 0.9× / 1×` (gợi ý `0.75×` lần đầu); khi `overall >= 75`, `nextRecommendedSpeed()` gợi ý nút **Tăng lên 0.9×** rồi **Tăng lên 1×** | Unit (`passages.test.ts`, `shadow-text-session.test.tsx`) + UI Playwright |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/speech-assess` với `mode=shadow_text` kèm `lessonSlug` là bài `draft`/`archived`, hoặc `passageSegmentIds` chứa câu không tồn tại / trùng lặp, hoặc audio > 45 s | Server từ chối 404 (bài chưa publish) hoặc 400 (`invalid` / `invalid_audio`) trước khi gọi máy chấm và trước khi ghi `speech_attempt`; điểm luôn lấy từ `PronunciationAdapter` | Unit test `src/app/api/speech-assess/route.test.ts` |
| Người dùng thường (không phải admin) gọi server action `saveShadowPassages`, hoặc gửi ranh giới thiếu/trùng/đảo câu, hoặc phiên bản DB cũ (`stale_version`) | `requireAdmin` chặn người không phải admin; validator từ chối ranh giới không phủ đúng thứ tự câu; DB báo lỗi phiên bản cũ mà không ghi đè | Unit test `src/app/admin/lessons/[slug]/shadow-passages/actions.test.ts` |
| Người học bấm Hủy, chuyển đoạn, tháo tai nghe (`devicechange` → speaker) hoặc rời trang giữa lúc đếm ngược 3 s hoặc đang phát/ghi âm | Hủy timer đếm ngược, hủy `requestAnimationFrame`, dừng `<audio>`, gọi `recorder.cancel()` giải phóng micro sạch sẽ, không gửi chấm sau khi hủy/unmount | Unit test `shadow-text-session.test.tsx` |
| Máy chấm trả về số từ lệch (do omission/insertion hoặc dấu câu) so với `passage.segments` | `splitPassageAssessmentBySentence()` không crash, không bỏ sót câu, phân bổ đúng mọi từ còn lại và tính điểm hợp lệ `0..100` cho từng câu | Unit test `passages.test.ts` (case omission, insertion, dấu câu, câu ngắn) |
| Thiếu cờ `NOIDI_ADMIN_PIPELINE=1` khi mở trang Xem đoạn shadow nguồn local | Cổng đóng (fail-closed): nút Lưu bị tắt với thông báo rõ ràng; server action từ chối ghi file local nếu `pipelineEnabled()` là `false` | Unit test `actions.test.ts` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Đoạn 30 s phát ở 0.75× kéo dài tới 40 s có thể làm máy chấm Azure chậm hơn 8 s | Nâng timeout cho `shadow_text` lên 15 s cả ở client lẫn server; nếu vẫn timeout thì giữ bản ghi WAV trên trình duyệt và hiện nút **Chấm lại** |
| Bản ghi âm bị dừng ngay khoảnh khắc audio kết thúc khiến từ cuối cùng người học nói đuổi bị cắt mất | Thêm độ trễ đuôi 450 ms sau khi audio chạm `endMs` trước khi dừng `recorder.stop()` |
| Bài ngắn (< 15 s) hoặc câu đơn dài > 30 s không thỏa khoảng 15–30 s cứng | Thuật toán luôn trả ít nhất 1 đoạn hợp lệ, không vòng lặp vô hạn; UI admin hiện cảnh báo mềm khi đoạn ngoài 15–30 s thay vì chặn hiển thị |

## 10. Chia bước lớn

1. Mở rộng JSON Schema (`lesson.schema.json` + sinh `lesson.generated.ts`) và `package.py` hỗ trợ `shadowPassages`.
2. Xây dựng module thuần `src/features/shadowing/passages.ts` (chia đoạn 15–30 s, kiểm tra/dịch ranh giới, tách kết quả chấm theo từng câu, gợi ý tăng tốc độ) + unit tests.
3. Mở rộng `POST /api/speech-assess`, `src/lib/scoring/types.ts`, `src/lib/scoring/client.ts` cho `mode = "shadow_text"` (45 s, 1200 ký tự, lưu `speech_attempt`) + unit tests.
4. Xây dựng trang admin `/admin/lessons/[slug]/shadow-passages`, server action `saveShadowPassages`, `ShadowPassagesEditor` và thêm nút **Xem đoạn shadow** trên trang bài hệ thống & bài sản xuất + unit tests.
5. Xây dựng `ShadowTextSession`, tích hợp vào `ShadowingStep` / `LessonFlow` / `getLearnLesson` / `getPreviewLesson` + unit tests.
6. Chạy kiểm tra toàn bộ (`verify.mjs`), kiểm tra UI bằng Playwright ở 375 / 768 / 1280 px, commit, push, mở PR và review.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
