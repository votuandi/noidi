---
id: E06-US05
status: approved
updated: 2026-12-19
---

# Plan · E06-US05 · Admin: bảng lỗi phát âm của người Việt

## 1. Hiểu story

Admin (người có chuyên môn nội dung) cần một trang quản trị `/admin/error-rules` để soạn, duyệt, tạo audio mẫu và thử nghiệm các luật lỗi phát âm đặc trưng của người Việt (`vn_error_rule`) ngay trên giao diện web thay vì sửa SQL thủ công. Mỗi luật gồm điều kiện khớp có cấu trúc (âm vị, vị trí trong từ, loại lỗi), giải thích ngắn (tối đa 2 câu), mẹo khẩu hình, cặp từ tối thiểu và 3 câu luyện có audio TTS nghe lại được.

Sau story này, admin có thể vào menu trái **Lỗi phát âm**, nạp sẵn bộ ≥ 20 luật khởi đầu từ repo bằng một lệnh CLI, tạo/sửa luật (có cảnh báo trùng điều kiện khớp), tạo audio TTS cho cặp từ và 3 câu luyện, bấm **Thử luật** với kết quả chấm mẫu (như thiếu `/s/` ở cuối `"works"`) dùng đúng hàm ánh xạ chung sẽ phục vụ E06-US03, và đổi trạng thái sang **Đã duyệt** để chỉ các luật đã duyệt mới hiển thị cho người học.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | Bảng `vn_error_rule (id, match, title_vi, explain_vi, tip_vi, drill_segment_ids)`; RLS hiện cho `noidi_app` SELECT toàn bộ (`using (true)`), chỉ owner ghi | Cần migration mới thêm cột (`slug`, `status`, `minimal_pairs`, `drills`, `priority`, `approved_by`, `approved_at`, `updated_by`, `created_at`, `updated_at`), tạo `vn_error_rule_match_log`, và siết RLS để người học chỉ SELECT luật `approved`, còn admin đọc/ghi/xóa toàn bộ |
| `db/tests/01_lessons.test.sql` | Test pgTAP kiểm tra khách đọc `vn_error_rule` và user thường không ghi được | Cần cập nhật dòng seed trong test có `status = 'approved'` và thêm file pgTAP riêng kiểm tra đầy đủ RLS của `vn_error_rule` và `vn_error_rule_match_log` |
| `src/features/admin/nav.ts` | Khai báo 3 mục menu trái (`/admin/dashboard`, `/admin/lessons`, `/admin/settings/ai`) | Thêm mục **Lỗi phát âm** (`/admin/error-rules`) |
| `src/content/admin.ts` | Toàn bộ chuỗi tiếng Việt cho trang quản trị | Thêm block copy cho trang `/admin/error-rules` |
| `src/features/admin/ai-settings.ts` & `src/app/admin/settings/ai/` | Mẫu trang admin mới nhất dùng `AdminPage`, `requireAdmin()`, `withUser()`, server actions + API route | Làm chuẩn kiến trúc cho `/admin/error-rules` |
| `src/lib/scoring/types.ts`, `phonemes.ts`, `thresholds.ts` | Kiểu `AssessmentResult`, `WordScore`, `PhonemeScore`, hàm `normalizePhonemeToIpa()`, ngưỡng điểm | Hàm ánh xạ luật dùng chung (`src/lib/scoring/error-rules.ts`) đọc trực tiếp `AssessmentResult` và chuẩn hóa IPA bằng `normalizePhonemeToIpa()` |
| `src/lib/storage/objects.ts` & `src/app/media/lessons/[...path]/route.ts` | Lưu/đọc file công khai ở kho `lessons` (hỗ trợ cả `local` và `s3`, hiện cho `.m4a`, `.mp4`, `.json`) | Mở rộng cho phép `.mp3` và `.wav` trong `lessons` để lưu audio cặp từ/câu luyện tại `error-rules/<slug>/<slot>-<hash>.<ext>` và phát qua `/media/lessons/...` |
| `src/lib/scoring/wav.ts` | Tiện ích WAV 16 kHz mono | Tái sử dụng để tạo WAV sine-wave ngắn xác định khi `NOIDI_TTS_FAKE=1` |
| `db/scripts/seed.mjs` & `package.json` | Lệnh `npm run db:seed` nạp bài mẫu idempotent | Thêm `db/seed/vn-error-rules.json` (≥ 20 luật) và `db/scripts/seed-error-rules.mjs` (`npm run db:seed:error-rules`), đồng thời gọi từ `db:seed` |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Audio cho cặp từ và 3 câu luyện tạo bằng cách nào để chạy được cả local lẫn staging/production? | Gọi trực tiếp **Azure Speech TTS REST API** ở server (`AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION`, xuất MP3 24 kHz mono, không cần Python/ffmpeg) và hỗ trợ **Fake TTS** (`NOIDI_TTS_FAKE=1`, xuất WAV ngắn xác định) cho test/dev offline. Lưu vào kho `lessons` tại `error-rules/<slug>/<slot>-<hash>.<ext>`, phát qua `/media/lessons/...`. | Đề xuất khuyến nghị (người dùng ủy quyền tự quyết) |
| 2 | Đếm "số lần khớp 7 ngày" từ nguồn nào khi E06-US03 chưa làm? | Tạo bảng ẩn danh `public.vn_error_rule_match_log (id, rule_id, matched_at)` (không lưu `user_id` hay nội dung người học), chỉ admin SELECT; trang danh sách đếm `count(*)` trong 7 ngày gần nhất (mặc định `0` cho tới khi E06-US03 ghi vào qua `system()`). | Đề xuất khuyến nghị |
| 3 | Schema JSON điều kiện khớp `match` gồm những trường gì? | `{ phonemes: string[], position: "initial" | "medial" | "final" | "any", errorType: "missing_sound" | "mispronunciation" | "cluster_reduction" | "word_stress" | "any", maxScore?: number, inCluster?: boolean }`. Chuẩn hóa mọi âm vị về IPA bằng `normalizePhonemeToIpa()`. | Suy ra từ AC E06-US05 & E06-US03 |
| 4 | Bộ luật khởi đầu trong repo gồm bao nhiêu luật và trạng thái khi nạp? | 22 luật trong `db/seed/vn-error-rules.json` phủ đủ mọi nhóm âm trong AC E06-US03 (âm cuối `/s,z,t,d,k,v,l/`, cụm phụ âm đầu/cuối, `/θ/`, `/ð/`, `/ʃ/–/s/`, `/ʒ/`, `/dʒ/`, `/tʃ/`, `/r/–/l/`, nguyên âm dài–ngắn, trọng âm từ). Lệnh `npm run db:seed:error-rules` nạp idempotent theo `slug` (`on conflict (slug) do nothing`) ở trạng thái `approved` (có cờ `--draft` nếu muốn nạp dạng nháp). | Suy ra từ AC E06-US05 & E06-US03 |
| 5 | Khi đổi trạng thái sang **Đã duyệt** trên UI, có bắt buộc đã có audio không? | Bắt buộc đủ mọi trường nội dung theo E06-US03 (tên, giải thích ≤ 2 câu, mẹo khẩu hình, ≥ 1 cặp từ, đúng 3 câu luyện) và cảnh báo rõ nếu câu luyện/cặp từ chưa có audio; khi duyệt yêu cầu đủ audio cho 3 câu luyện (đúng yêu cầu "3 câu luyện có audio" của E06-US03 và hành trình tự kiểm tra ở E06-US05). | Suy ra từ Kỳ vọng E06-US05 & AC E06-US03 |

## 4. Phạm vi

**Trong phạm vi:**

- Migration SQL mở rộng `vn_error_rule`, tạo `vn_error_rule_match_log`, cập nhật RLS/GRANT, sinh lại `src/lib/db/types.ts` và thêm test pgTAP.
- Module dùng chung `src/lib/scoring/error-rules.ts` (schema validation `match` & form luật, chuẩn hóa IPA, phát hiện trùng điều kiện khớp, hàm ánh xạ `matchErrorRules()` dùng chung cho cả Admin và E06-US03).
- Module TTS phía server `src/lib/tts/error-rule-tts.ts` (Azure Speech REST + Fake TTS khi `NOIDI_TTS_FAKE=1`), lưu object vào kho `lessons` (`error-rules/...`), route `POST /api/admin/error-rules/tts`.
- Trang quản trị `/admin/error-rules` (danh sách luật kèm lọc trạng thái/tìm kiếm/số lần khớp 7 ngày, form tạo/sửa luật, tạo & nghe lại audio cặp từ + 3 câu luyện, đổi trạng thái Nháp/Đã duyệt, xóa luật nháp, bảng **Thử luật** với bộ kết quả chấm mẫu + dán JSON).
- Thêm mục **Lỗi phát âm** vào menu trái `src/features/admin/nav.ts`.
- Bộ 22 luật khởi đầu `db/seed/vn-error-rules.json` và lệnh CLI `npm run db:seed:error-rules` (đồng thời gọi từ `npm run db:seed`).
- Unit test (Vitest), pgTAP test, kiểm tra UI bằng Playwright ở 375 / 768 / 1280 px.

**Ngoài phạm vi:**

- Hiển thị thẻ mẹo sửa lỗi và 3 câu luyện trên giao diện người học (thuộc E06-US03).
- Ghi `vn_error_rule_match_log` khi người học chấm phát âm thật (thuộc E06-US03).
- Chỉnh sửa giọng đọc/tốc độ TTS phức tạp như pipeline bài học dài (chỉ dùng giọng `en-US-JennyNeural` chuẩn Mỹ rõ ràng).
- Báo cáo chấm sai của người học (thuộc E06-US04).

**Anti-goal:** Để lộ luật `draft` ra cho người học hoặc viết hai bản logic ánh xạ lỗi khác nhau giữa màn hình "Thử luật" của admin và luồng người học ở E06-US03 khiến admin thử khớp nhưng người học không thấy mẹo.

## 5. Giải pháp

Mở rộng bảng `vn_error_rule` hiện có bằng một migration tương thích ngược, siết chặt RLS để vai trò `noidi_app` chỉ đọc được luật `status = 'approved'` khi không phải admin và chỉ admin (`is_admin()`) mới đọc/ghi/xóa được toàn bộ luật. Mọi truy vấn admin đi qua DAL server-only `src/features/admin/error-rules.ts` với `requireAdmin()` và `withUser(admin, ...)`.

Tách toàn bộ logic nghiệp vụ thuần túy vào `src/lib/scoring/error-rules.ts` (không import DB hay Node-only) để dùng chung một chỗ duy nhất cho: (1) validate điều kiện khớp `match` và dữ liệu form luật, (2) phát hiện xung đột/trùng điều kiện khớp giữa các luật khi lưu, và (3) ánh xạ kết quả chấm `AssessmentResult` sang danh sách luật khớp (`matchErrorRules`) cho cả bảng **Thử luật** ở admin lẫn E06-US03 sau này.

Tạo audio cho cặp từ tối thiểu và 3 câu luyện bằng REST API của Azure Speech TTS trực tiếp từ server Next.js (`POST /api/admin/error-rules/tts`, hỗ trợ `NOIDI_TTS_FAKE=1` ở local/test), lưu vào kho `lessons` có sẵn dưới tiền tố `error-rules/<slug>/` có hash nội dung ở tên file để phát qua `/media/lessons/...` với cache immutable mà không lo bị cũ khi admin sửa câu.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Gọi Python CLI (`pipeline/`) để tạo audio TTS | Bản deploy trên Vercel/staging không có Python và `ffmpeg`; gọi Azure Speech REST trực tiếp từ server Next.js nhẹ hơn, chạy được ở mọi môi trường và dùng cùng khóa `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION`. |
| Chặn không cho lưu khi 2 luật trùng điều kiện khớp | AC yêu cầu rõ "cảnh báo khi lưu" (không chặn cứng), vì admin có thể muốn tạo bản nháp thay thế luật cũ trước khi xóa/sửa luật cũ. |
| Tính số lần khớp 7 ngày bằng cách quét và chạy matcher lại trên `speech_attempt.words` | Quét toàn bộ `speech_attempt` của mọi người học tốn chi phí lớn và phải mở quyền đọc dữ liệu cá nhân; dùng bảng log ẩn danh `vn_error_rule_match_log` (giống `summary_grade_log`) nhanh, tách bạch quyền riêng tư và dễ mở rộng ở E06-US03. |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Migration `db/migrations/<ts>_vn_error_rules_admin.sql`:
    - Mở rộng `public.vn_error_rule`: thêm `slug`, `status` (`draft` | `approved`), `minimal_pairs` (jsonb), `drills` (jsonb), `priority` (int), `approved_by`, `approved_at`, `updated_by`, `created_at`, `updated_at` (trigger `set_updated_at`). Giữ nguyên `drill_segment_ids` để không vỡ tương thích cũ.
    - Xóa policy `"vn_error_rule: ai cũng đọc"`; thêm policy SELECT cho `status = 'approved'` (người học/khách) và `is_admin()` (admin đọc mọi trạng thái); thêm policy INSERT/UPDATE/DELETE cho `is_admin()` và `grant insert, update, delete on public.vn_error_rule to noidi_app`.
    - Tạo `public.vn_error_rule_match_log (id, rule_id, matched_at)` với index `(rule_id, matched_at desc)`, bật RLS, chỉ cho `is_admin()` SELECT, `grant select on public.vn_error_rule_match_log to noidi_app`.
  - File seed `db/seed/vn-error-rules.json` (22 luật chuẩn) + script `db/scripts/seed-error-rules.mjs`.
- **API / server:**
  - DAL `src/features/admin/error-rules.ts`: `listAdminErrorRules()`, `getAdminErrorRule()`, `createAdminErrorRule()`, `updateAdminErrorRule()`, `setAdminErrorRuleStatus()`, `deleteAdminErrorRule()`. Mọi hàm gọi `requireAdmin()` đầu hàm, dùng `withUser(admin, ...)`.
  - Server actions `src/app/admin/error-rules/actions.ts`: `saveErrorRuleAction`, `setErrorRuleStatusAction`, `deleteErrorRuleAction` — kiểm `requireAdmin()`, validate đầy đủ bằng `validateErrorRuleInput()`, trả kết quả kèm `overlaps` (cảnh báo trùng điều kiện khớp).
  - Route `POST /api/admin/error-rules/tts`: kiểm `Origin` + `requireAdmin()`, sinh audio cho cặp từ/câu luyện (từng mục hoặc cả luật), lưu vào kho `lessons` (`error-rules/<slug>/<slot>-<hash>.<ext>`), trả `{ audioPath, audioUrl }`.
- **UI:**
  - Menu trái thêm mục **Lỗi phát âm** (`/admin/error-rules`) với icon `AudioLines` (lucide-react).
  - Trang `/admin/error-rules` gồm 3 khu vực rõ ràng (dùng `AdminPage`, token trong `globals.css`, tương thích 375/768/1280 px):
    1. **Thanh công cụ & danh sách luật**: lọc (Tất cả / Nháp / Đã duyệt), tìm kiếm theo tên/âm vị, nút **Tạo luật mới**, nút mở **Thử luật**; bảng/thẻ hiển thị Tên lỗi, Âm vị & vị trí, Loại lỗi, Trạng thái (badge có icon + chữ), Số lần khớp 7 ngày, và nút Sửa / Duyệt nhanh.
    2. **Trình soạn thảo luật** (panel/form chi tiết khi chọn tạo mới hoặc sửa):
       - Điều kiện khớp: chọn/nhập âm vị IPA (kèm chip gợi ý âm phổ biến của người Việt), vị trí (`Đầu từ` / `Giữa từ` / `Cuối từ` / `Mọi vị trí`), loại lỗi (`Thiếu âm` / `Phát âm sai` / `Rút gọn cụm phụ âm` / `Trọng âm từ` / `Bất kỳ`), ngưỡng điểm tối đa, tùy chọn `Trong cụm phụ âm`, mức ưu tiên. Xem trước JSON điều kiện khớp.
       - Nội dung tiếng Việt: Tên lỗi, Giải thích (có bộ đếm số câu trực tiếp, giới hạn ≤ 2 câu), Mẹo khẩu hình.
       - Cặp từ tối thiểu: thêm/xóa cặp từ (tối thiểu 1 cặp), mỗi từ có chữ, IPA tùy chọn, nút **Tạo audio** & nút nghe lại.
       - 3 câu luyện: cố định 3 ô câu luyện, từ trọng tâm tùy chọn, nút **Tạo audio cho tất cả** và nút tạo/nghe lại từng câu.
       - Banner cảnh báo nếu trùng điều kiện khớp với luật khác; nút **Lưu nháp** / **Lưu thay đổi**, nút **Chuyển sang Đã duyệt** / **Đưa về Nháp**, nút **Xóa luật**.
    3. **Bảng Thử luật**: chọn một kết quả chấm mẫu có sẵn (mặc định có mẫu `"He works on Tuesday"` thiếu `/s/` ở cuối `"works"`, cùng 3 mẫu khác: `/θ/` đầu từ, cụm phụ âm cuối, trọng âm từ) hoặc dán JSON `AssessmentResult`; bấm **Thử luật** để xem luật nào khớp (dùng đúng `matchErrorRules()`), phân biệt luật Đã duyệt / Nháp và luật đang soạn.
- **Dịch vụ ngoài, biến môi trường:**
  - Dùng `AZURE_SPEECH_KEY` và `AZURE_SPEECH_REGION` đã có sẵn trong `.env.example` (chỉ ở server).
  - Dùng `NOIDI_TTS_FAKE` đã có sẵn trong `.env.example` (chỉ khi đúng `1` mới bật Fake TTS; mặc định tắt).
  - Không thêm thư viện npm mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Đọc/ghi `vn_error_rule` chỉ qua server với quyền admin; người học chỉ đọc được luật đã duyệt | Migration siết RLS trên `vn_error_rule` (khách/người học chỉ SELECT `status = 'approved'`; admin đọc/ghi/xóa); mọi DAL/action/route đều gọi `requireAdmin()` + `withUser()` | pgTAP (`db/tests/14_vn_error_rule.test.sql` + `01_lessons.test.sql`) + unit test actions/route |
| Form kiểm tra đủ trường bắt buộc theo E06-US03; điều kiện khớp lưu dạng JSON có schema | `validateErrorRuleMatch()` và `validateErrorRuleInput()` kiểm tra schema JSON `match`, tên lỗi, giải thích ≤ 2 câu, mẹo khẩu hình, ≥ 1 cặp từ, đúng 3 câu luyện ở cả client lẫn server | Unit test `src/lib/scoring/error-rules.test.ts` + test actions + Playwright UI |
| Hai luật có điều kiện khớp trùng nhau thì cảnh báo khi lưu | `findOverlappingRules()` so sánh `phonemes`, `position`, `errorType`, `inCluster` với mọi luật khác trong DB khi lưu và trả danh sách cảnh báo hiển thị ngay trên UI | Unit test `findOverlappingRules()` + test action lưu trùng |
| "Thử luật" dùng đúng hàm ánh xạ mà E06-US03 dùng cho người học (một chỗ code) | Một hàm thuần `matchErrorRules()` duy nhất trong `src/lib/scoring/error-rules.ts`, được UI "Thử luật" nhập trực tiếp và sẵn sàng export cho E06-US03 | Unit test `matchErrorRules()` với các mẫu (thiếu `/s/` cuối `"works"`, `/θ/`, cụm phụ âm, không khớp…) + Playwright UI |
| Có lệnh nạp bộ luật khởi đầu từ file trong repo để không phải nhập tay lại khi dựng DB | File `db/seed/vn-error-rules.json` (22 luật phủ đủ danh mục E06-US03) + `db/scripts/seed-error-rules.mjs` + lệnh `npm run db:seed:error-rules` (idempotent theo `slug`) | Unit test kiểm tra file JSON seed đạt schema/≥ 20 luật + chạy thật `npm run db:seed:error-rules` hai lần liên tiếp |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client (người học thường hoặc khách) gọi thẳng server action / `POST /api/admin/error-rules/tts` hoặc truy vấn DB bằng phiên của mình | Server action và route trả 401/403 trước khi chạm DB/TTS; ở tầng DB, RLS chỉ cho SELECT dòng `status = 'approved'` và chặn hoàn toàn INSERT/UPDATE/DELETE (`42501`) | pgTAP test với vai trò `noidi_app` (khách, user thường, admin) + unit test route TTS trả 401/403 |
| Admin nhập ký tự XML/SSML độc hại (`</voice><break .../>`) hoặc chuỗi quá dài vào ô câu luyện rồi bấm Tạo audio | Server escape XML trước khi dựng SSML, giới hạn độ dài ≤ 250 ký tự, từ chối chuỗi rỗng; lỗi từ Azure được lọc bỏ `AZURE_SPEECH_KEY` trước khi log/trả về | Unit test `buildTtsSsml()` và `synthesizeErrorRuleAudio()` |
| Thiếu biến môi trường `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` và `NOIDI_TTS_FAKE` không bằng `1` | Cổng TTS đóng an toàn (fail-closed): trả lỗi tiếng Việt rõ ràng hướng dẫn cấu hình môi trường, không tự rơi sang Fake TTS | Unit test khi thiếu env và khi `NOIDI_TTS_FAKE` là `0` / rỗng |
| Gửi dữ liệu ra Azure Speech TTS | Payload chỉ chứa SSML với đúng câu tiếng Anh cần đọc và giọng chuẩn `en-US-JennyNeural`; không gửi `user_id`, email, cookie hay URL nội bộ | Unit test kiểm tra request body/headers gửi tới `fetch` |
| Trùng điều kiện khớp theo các biến thể ký hiệu (vd `SH` vs `ʃ`, `r` vs `ɹ`, hoặc một luật dùng `position: "any"` còn luật kia dùng `position: "final"`) | Chuẩn hóa IPA trước khi so sánh; nhận diện cả trùng chính xác lẫn bao trùm (`any` giao với `final`) để cảnh báo admin | Unit test `findOverlappingRules()` cho các ca biến thể IPA và `any` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Sửa RLS `vn_error_rule` làm hỏng test pgTAP cũ `db/tests/01_lessons.test.sql` | Cập nhật `01_lessons.test.sql` đồng bộ trong cùng migration PR và chạy đủ `npm run db:check` |
| Mở rộng đuôi file `.mp3`/`.wav` trong bucket `lessons` ảnh hưởng tới test hiện có của `src/lib/storage/objects.test.ts` | Kiểm tra kỹ `objects.test.ts`, chỉ mở rộng đuôi âm thanh an toàn với `Content-Type` chuẩn và `X-Content-Type-Options: nosniff` |
| Khi admin sửa câu luyện, trình duyệt phát lại file audio cũ do header `immutable` trên `/media/lessons/...` | Gắn hash ngắn của `(text, voice)` vào tên file `error-rules/<slug>/<slot>-<hash>.<ext>` nên mỗi nội dung câu mới có URL mới |

## 10. Chia bước lớn

1. **Migration DB & pgTAP**: mở rộng `vn_error_rule`, tạo `vn_error_rule_match_log`, cập nhật RLS/GRANT, chạy `npm run db:reset`, `npm run db:types` và `npm run db:test`.
2. **Logic dùng chung `src/lib/scoring/error-rules.ts`**: schema `ErrorRuleMatch`, validator form theo E06-US03, `findOverlappingRules()`, `matchErrorRules()`, bộ kết quả chấm mẫu và unit test.
3. **Seed 22 luật khởi đầu**: viết `db/seed/vn-error-rules.json`, `db/scripts/seed-error-rules.mjs`, nối lệnh `npm run db:seed:error-rules` và unit test kiểm tra dữ liệu seed.
4. **TTS server & Storage**: cho phép `.mp3`/`.wav` trong `src/lib/storage/objects.ts`, viết `src/lib/tts/error-rule-tts.ts` (Azure REST + Fake TTS) và route `POST /api/admin/error-rules/tts` kèm unit test.
5. **Admin DAL & Server Actions**: viết `src/features/admin/error-rules.ts`, `src/app/admin/error-rules/actions.ts`, cập nhật `src/features/admin/nav.ts` và `src/content/admin.ts` kèm unit test.
6. **UI `/admin/error-rules`**: danh sách luật, trình soạn thảo + tạo/nghe audio, cảnh báo trùng điều kiện, bảng Thử luật dùng `matchErrorRules()`; kiểm tra UI Playwright 375 / 768 / 1280 px.
7. **Xác minh tổng thể**: `npm run check`, `npm run db:check`, `npm run build` và cập nhật `docs/context/architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có sẵn trong `.env.example`
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
