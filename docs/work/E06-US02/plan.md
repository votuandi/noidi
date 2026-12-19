---
id: E06-US02
status: approved
updated: 2026-12-19
---

# Plan · E06-US02 · Hiển thị lỗi theo từ và âm

## 1. Hiểu story

Sau khi người học nói xong một câu trong bước Shadowing (hoặc thử chấm ở `/dev/scoring`), kết quả hiển thị điểm tổng thật to kèm chênh lệch so với lần thử trước của cùng câu (ví dụ `+12`), bên dưới là câu với từng từ được tô theo 3 màu (tốt, cần chỉnh, sai), từ bị bỏ sót gạch chân đứt, từ thừa hiện mờ — luôn kèm biểu tượng/nhãn cho người mù màu. Khi chạm vào một từ, người học xem được IPA chuẩn, các âm vị bị chấm thấp được đánh dấu, và có nút nghe lại từ gốc lẫn từ mình vừa nói. Dưới câu chỉ nêu tối đa 2 lỗi ưu tiên theo thứ tự: thiếu từ → thiếu âm cuối → sai âm → trọng âm. Phía admin, phần **Chấm phát âm** trong `/admin/settings/ai` cho cấu hình ngưỡng màu theo trình độ (mặc định 80/60; A2 dùng 70/50).

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261219160000_speech_scoring.sql` | Cột `speech_provider`, `speech_daily_limit_seconds` trên `public.ai_setting`; `ai_setting_event` | Thêm cột `speech_color_thresholds jsonb` vào `public.ai_setting` kèm ràng buộc check hợp lệ |
| `src/lib/scoring/types.ts` | `AssessmentResult`, `WordScore` (`word`, `score`, `errorType`, `startMs`, `endMs`, `phonemes[]`) | Giữ nguyên hợp đồng; thêm `src/lib/scoring/thresholds.ts` quản lý ngưỡng màu theo trình độ |
| `src/features/admin/ai-settings.ts` & `src/app/admin/settings/ai/actions.ts` | Đọc/lưu `speech_provider` và `speech_daily_limit_seconds`, ghi `ai_setting_event` | Mở rộng đọc/lưu `speechColorThresholds` và kiểm tra hợp lệ ở server trong `saveSpeechSettingsAction` |
| `src/features/admin/components/ai-settings-client.tsx` & `src/content/admin.ts` | Khối `SpeechSettingsSection` trên `/admin/settings/ai` | Thêm bảng nhập ngưỡng màu theo trình độ (Mặc định, A2, B1, B2) ngay trong phần Chấm phát âm |
| `src/features/player/controls.ts` & `src/features/shadowing/chunks.ts` | `PlayerWord` chưa giữ chuỗi `ipa`; `PracticeItem` chưa giữ mảng `words` | Giữ thêm `ipa?: string` trong `PlayerWord` và `words: PlayerWord[]` trong `PracticeItem` để lấy IPA chuẩn & timestamp `[s, e]` nghe từ gốc |
| `src/features/player/data.ts` & `src/features/listening/components/lesson-flow.tsx` | `getLearnLesson()` tải dữ liệu bài học cho `/lesson/[slug]/learn` | Tải thêm `speak_level`/`listen_level` từ `profile`, ngưỡng màu đang bật từ `ai_setting`, và điểm `overall` lần thử gần nhất theo câu từ `speech_attempt` |
| `src/features/shadowing/components/repeat-session.tsx` & `repeat-word-list.tsx` | Đang hiện điểm tổng và `RepeatWordList` tĩnh với ngưỡng cứng 80/60, chưa chạm xem âm vị, chưa có lỗi ưu tiên hay chênh lệch điểm | Nâng cấp dùng component chung `PronunciationFeedback` (điểm tổng + chênh lệch + từ tương tác + panel chi tiết IPA/âm vị/nghe từ gốc & từ của mình + tối đa 2 lỗi ưu tiên) |
| `src/app/dev/scoring/page.tsx` & `scoring-dev-client.tsx` | Trang dev chấm thử câu | Nạp `speechColorThresholds`, gắn `PronunciationFeedback` kèm bộ chọn trình độ để dev/admin kiểm chứng đổi ngưỡng màu ngay |

## 3. Câu hỏi và quyết định

*(Người dùng yêu cầu tự quyết theo đề xuất, không hỏi đáp thêm.)*

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Lưu ngưỡng màu theo trình độ trong DB bằng cấu trúc nào? | Thêm cột `speech_color_thresholds jsonb` vào `public.ai_setting` với mặc định `{"default":{"good":80,"warn":60},"A2":{"good":70,"warn":50},"B1":{"good":80,"warn":60},"B2":{"good":80,"warn":60}}`, kèm `check` constraint kiểm tra đủ 4 khóa và `1 <= warn < good <= 100`. | Đề xuất (mở rộng gọn trên bảng singleton `ai_setting`, khớp 3 mức CEFR `A2`/`B1`/`B2` của `profile` + fallback `default`) |
| 2 | Xác định trình độ nào của tài khoản người học khi áp ngưỡng màu? | Đọc từ `public.profile`: ưu tiên `speak_level`, nếu null thì dùng `listen_level`, nếu vẫn null thì dùng khóa `default` (80/60). Khi admin đổi ngưỡng A2 → tài khoản có `speak_level = 'A2'` (hoặc `listen_level = 'A2'` khi chưa đặt `speak_level`) đổi màu ngay ở lần tải/chấm tiếp theo. | Đề xuất (phản ánh đúng trình độ nói của người học, không rơi vào null) |
| 3 | Màu sắc của từ khi `errorType === 'mispronunciation'` có tuân theo ngưỡng trình độ của admin không? | **Có.** Từ bỏ sót (`omission`) luôn gạch chân đứt màu `bad`; từ thừa (`insertion`) luôn hiện mờ (`opacity-60`). Mọi từ đã đọc (`none` và `mispronunciation`) phân 3 màu theo `score` so với `{ good, warn }` của trình độ (`>= good`: tốt; `>= warn`: cần chỉnh; `< warn` hoặc null: sai). | Đề xuất (đảm bảo khi admin đổi ngưỡng A2, cùng một kết quả chấm sẽ đổi màu ngay cho tài khoản A2) |
| 4 | Hiển thị chi tiết từ khi chạm (IPA, âm vị, nút nghe) theo dạng popover nổi hay thẻ mở rộng ngay bên dưới câu? | **Thẻ chi tiết mở rộng ngay dưới dòng từ** (inline disclosure panel có nút Đóng và hỗ trợ phím `Escape`), mỗi từ là `<button aria-expanded>` có `min-h-11`. Lý do: trên màn hình 375 px không bị tràn/che khuất từ khác, thân thiện bàn phím và trình đọc màn hình, vẫn cảm giác phản hồi tức thì nhờ chuyển động `motion/react` ngắn (tôn trọng `useReducedMotion`). | Đề xuất (ổn định tuyệt đối trên 375/768/1280 px, chuẩn a11y) |
| 5 | Chênh lệch điểm so với lần thử trước tính trong phiên hay cả từ lịch sử `speech_attempt`? | **Cả hai:** khởi tạo `previousScores` từ lần chấm gần nhất trong `public.speech_attempt` của cùng `(user_id, lesson_id, segment_id, chunk_index)` khi vào bài học, và cập nhật ngay sau mỗi lần thử trong phiên `RepeatSession`. Chế độ admin preview & `/dev/scoring` tính theo các lần thử trong phiên. | Đề xuất (người học quay lại luyện câu cũ vẫn thấy tiến bộ, và thử lại ngay trong phiên thấy `+12` tức thì) |

## 4. Phạm vi

**Trong phạm vi:**

- **DB migration (`db/migrations/<ts>_speech_color_thresholds.sql`):**
  - Thêm cột `speech_color_thresholds jsonb` vào `public.ai_setting` với default `{"default":{"good":80,"warn":60},"A2":{"good":70,"warn":50},"B1":{"good":80,"warn":60},"B2":{"good":80,"warn":60}}` và constraint `speech_color_thresholds_valid`.
  - Cập nhật pgTAP test trong `db/tests/16_speech_scoring.test.sql` (kiểm mặc định, kiểm constraint từ chối ngưỡng sai `warn >= good` hoặc ngoài `1..100`, kiểm non-admin không sửa được).
  - Sinh lại `src/lib/db/types.ts` (`npm run db:types`).
- **Logic chuẩn hóa ngưỡng & phân tích lỗi thuần (`src/lib/scoring/thresholds.ts`, `src/features/scoring/feedback.ts`):**
  - `SpeechColorThresholds`, `LevelThreshold`, `DEFAULT_SPEECH_COLOR_THRESHOLDS`, `normalizeSpeechColorThresholds()`, `resolveThresholdsForLevel(thresholds, level)`, `getActiveSpeechThresholds()` (đọc DB qua `system()` ở server, fallback mặc định khi DB chưa có dòng).
  - `classifyWordByThreshold(word, threshold)`: trả trạng thái `good | warn | bad | omission | insertion`, nhãn tiếng Việt, kiểu hiển thị.
  - `selectPriorityErrors(words, threshold, referenceWords?)`: chọn tối đa 2 lỗi ưu tiên theo đúng thứ tự **thiếu từ (`omission`) → thiếu âm cuối (`missing_final_sound`) → sai âm (`mispronounced_phoneme`) → trọng âm (`word_stress`)**.
  - `formatScoreDelta(currentScore, previousScore)`: trả `{ delta, direction: 'up' | 'down' | 'same', label }`.
  - `matchReferenceWords(words, referenceWords)`: khớp từng `WordScore` với `PlayerWord` (bỏ qua `insertion` khi căn chỉ mục) để lấy IPA chuẩn (`word.ipa`) và khoảng thời gian `[s, e]` trong audio bài học.
- **UI người học (`src/features/scoring/components/pronunciation-feedback.tsx`):**
  - Điểm tổng cỡ lớn (`font-display text-4xl font-extrabold tabular-nums`) + badge chênh lệch so với lần trước (`+12`, `-4`, `0`) kèm icon hướng.
  - Dòng câu với từng từ bấm được (`min-h-11`): 3 màu `good`/`warn`/`bad` kèm biểu tượng (`Check`, `AlertTriangle`, `X`), từ bỏ sót gạch chân đứt (`border-dashed`) + icon `Minus`, từ thừa hiện mờ (`opacity-60`) + icon `Plus`, luôn có nhãn `sr-only` / văn bản cho người mù màu.
  - Chạm vào một từ → mở thẻ chi tiết từ: IPA chuẩn, từng âm vị IPA kèm điểm & đánh dấu âm chấm thấp, nút **Nghe từ gốc** (phát đoạn `[s, e]` của bài gốc) và nút **Nghe từ của mình** (phát đoạn `[startMs, endMs]` từ bản ghi WAV vừa thu, fallback toàn bản ghi nếu thiếu timestamp).
  - Khối **Ưu tiên sửa** hiển thị tối đa 2 lỗi quan trọng nhất của câu; bấm vào từng lỗi mở ngay chi tiết từ tương ứng.
- **Tích hợp `RepeatSession`, `ShadowingStep`, `LessonFlow`, `/lesson/[slug]/learn`, `/admin/lessons/[slug]/preview`, `/dev/scoring`:**
  - `PlayerWord` giữ `ipa?: string`; `PracticeItem` giữ `words: PlayerWord[]`.
  - `getLearnLesson()` nạp `learnerLevel` (`profile.speak_level ?? profile.listen_level`), `speechThresholds` (từ `getActiveSpeechThresholds()`), và `previousSpeechScores` (điểm gần nhất theo `segment_id`/`chunkIndex` từ `speech_attempt`).
  - `RepeatSession` giữ URL tạm (`URL.createObjectURL`) của bản ghi WAV hiện tại (dọn dẹp bằng `URL.revokeObjectURL` khi đổi câu/ghi lại/unmount), theo dõi `previousScores`, và hiển thị `PronunciationFeedback`.
  - `/dev/scoring` nạp `speechThresholds`, hiển thị `PronunciationFeedback` kèm chọn trình độ (Mặc định / A2 / B1 / B2) và lưu `previousScore` theo câu.
- **Admin UI (`/admin/settings/ai`):**
  - Mở rộng `AiSettingsSnapshot`, `getAiSettingsPageData()`, `saveSpeechSettingsAction()`, `SpeechSettingsSection` thêm bảng cấu hình ngưỡng màu cho 4 mức (**Mặc định**, **A2**, **B1**, **B2**), validate `1 <= warn < good <= 100` ở server, ghi sự kiện vào `ai_setting_event`.

**Ngoài phạm vi:**

- Mẹo sửa lỗi chi tiết bằng tiếng Việt theo bảng luật `vn_error_rule` và 3 câu luyện trong thẻ lỗi (thuộc E06-US03 và E06-US05).
- Nút "Báo chấm sai" (thuộc E06-US04).
- Giao diện Shadow có chữ / không chữ / cả đoạn (thuộc E05-US03, E05-US04) và trang nghe lại so sánh lịch sử bản ghi đã lưu kho (thuộc E05-US05).

**Anti-goal:** Để người học phải tự giải mã bảng số liệu dày đặc mất hơn 2 giây mới biết sai chỗ nào, hoặc chỉ phân biệt từ tốt/cần chỉnh/sai bằng màu sắc mà người mù màu không phân biệt được, hoặc đổi ngưỡng màu A2 trong admin mà tài khoản A2 vẫn thấy màu cũ do hardcode ngưỡng 80/60.

## 5. Giải pháp

Tách rõ 3 tầng: (1) **Cấu hình ngưỡng theo trình độ ở server/DB** (`ai_setting.speech_color_thresholds` + `src/lib/scoring/thresholds.ts`) để admin chỉnh được trên `/admin/settings/ai` và mọi màn hình người học/dev đọc cùng một nguồn sự thật; (2) **Bộ phân tích phản hồi thuần** (`src/features/scoring/feedback.ts`) phân loại từng từ theo ngưỡng, phát hiện và xếp hạng tối đa 2 lỗi ưu tiên theo đúng thứ tự thiếu từ → thiếu âm cuối → sai âm → trọng âm, tính chênh lệch điểm, và căn từ chấm với từ gốc trong transcript; (3) **Component hiển thị thống nhất** (`PronunciationFeedback`) dùng trong cả `RepeatSession` (người học) lẫn `/dev/scoring` (kiểm thử dev), hiển thị điểm tổng to + chênh lệch, dòng từ bấm được kèm biểu tượng, thẻ chi tiết IPA + âm vị + nút nghe từ gốc & từ của mình, và danh sách tối đa 2 lỗi ưu tiên.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tạo bảng mới `speech_threshold` riêng theo từng trình độ | Chỉ có 4 cặp số nguyên nhỏ thuộc cùng cấu hình AI; đặt cột `jsonb` có `check` constraint trên bảng singleton `ai_setting` gọn hơn, đọc chung 1 truy vấn, dùng chung luồng audit `ai_setting_event` và RLS admin đã có. |
| Dùng tooltip/popover định vị tuyệt đối (`position: absolute`) cho chi tiết từ | Dễ bị tràn lề trên màn hình 375 px khi từ nằm sát mép phải, khó thao tác trên điện thoại khi có 2 nút nghe audio bên trong; thẻ chi tiết mở rộng ngay dưới dòng từ rõ ràng, chạm dễ và đáp ứng chuẩn a11y. |
| Cắt file WAV bằng Web Audio API rồi mã hóa lại cho nút "Nghe từ của mình" | Không cần thiết và tốn CPU; phát trực tiếp trên `<audio>` gắn `Blob URL` của bản ghi vừa thu bằng `useClipPlayer` với `[word.startMs, word.endMs]` (đã có sẵn trong repo) nhanh, nhẹ và ít lỗi trình duyệt. |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - `public.ai_setting.speech_color_thresholds jsonb not null default '{"default":{"good":80,"warn":60},"A2":{"good":70,"warn":50},"B1":{"good":80,"warn":60},"B2":{"good":80,"warn":60}}'::jsonb` với check constraint đảm bảo đủ 4 khóa và mỗi khóa có `good`, `warn` nguyên thỏa `1 <= warn < good <= 100`.
- **API / server:**
  - Không thêm route API mới; mở rộng `saveSpeechSettingsAction` (kiểm `requireAdmin`, validate 8 ô ngưỡng màu, cập nhật `ai_setting`, ghi `ai_setting_event`).
  - Helper server `getActiveSpeechThresholds()` trong `src/lib/scoring/thresholds.ts` đọc `speech_color_thresholds` từ `public.ai_setting` qua `system()` (không trả dữ liệu nhạy cảm).
  - `getLearnLesson()` trong `src/features/player/data.ts` trả thêm `learnerLevel: "A2" | "B1" | "B2" | null`, `speechThresholds: SpeechColorThresholds`, và `previousSpeechScores: Record<string, number>`.
- **UI:**
  - **`PronunciationFeedback`** (`src/features/scoring/components/pronunciation-feedback.tsx`):
    - Hàng đầu: điểm tổng to (`82/100`), badge chênh lệch (`+12 so với lần trước` / `-4 so với lần trước` / `Bằng lần trước`), và nhãn Đạt / Thử lại.
    - Hàng từ: nút bấm cho từng từ (`min-h-11`), màu `good`/`warn`/`bad` + icon (`Check`/`AlertTriangle`/`X`), từ bỏ sót có `border-b-2 border-dashed border-bad` + icon `Minus` + nhãn "Bỏ sót", từ thừa có `opacity-60` + icon `Plus` + nhãn "Từ thừa".
    - Thẻ chi tiết từ (khi chọn 1 từ): từ (`lang="en"`), IPA chuẩn, chip từng âm vị (âm `< warn` đánh dấu `bad` + icon `X`, âm `warn..good-1` đánh dấu `warn` + icon `AlertTriangle`, âm `>= good` màu `good` + icon `Check`), nút **Nghe từ gốc** (khi có audio & timestamp) và nút **Nghe từ của mình** (khi có bản ghi WAV và không phải từ bỏ sót).
    - Khối **Lỗi cần sửa trước** (tối đa 2 mục): mỗi mục hiển thị nhãn loại lỗi (`Thiếu từ`, `Thiếu âm cuối`, `Sai âm`, `Trọng âm`), mô tả ngắn tiếng Việt, bấm vào mở chi tiết từ đó.
  - **`/admin/settings/ai` → Chấm phát âm:** thêm lưới 4 dòng (**Mặc định**, **A2**, **B1**, **B2**), mỗi dòng 2 ô số **Tốt (≥)** và **Cần chỉnh (≥)**, có gợi ý ràng buộc và báo lỗi rõ nếu `Cần chỉnh >= Tốt`.
- **Dịch vụ ngoài, biến môi trường:** Không thêm dịch vụ ngoài hay biến môi trường mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Ba màu: tốt, cần chỉnh, sai; từ bị bỏ sót gạch chân đứt, từ thừa hiện mờ | `classifyWordByThreshold()` + lớp Tailwind `bg-good/10 text-good`, `bg-warn/10 text-warn`, `bg-bad/10 text-bad`, bỏ sót `border-b-2 border-dashed border-bad`, thừa `opacity-60` | Unit test `feedback.test.ts` + component test `pronunciation-feedback.test.tsx` + Playwright UI |
| Ngưỡng màu theo trình độ, cấu hình được trong admin (mặc định 80/60; A2 70/50) | Cột `ai_setting.speech_color_thresholds`, `saveSpeechSettingsAction`, UI bảng ngưỡng trên `/admin/settings/ai`, `resolveThresholdsForLevel()` nối vào `getLearnLesson()` và `/dev/scoring` | Unit test `thresholds.test.ts`, `actions.test.ts`, pgTAP `16_speech_scoring.test.sql`, Playwright UI |
| Không chỉ dựa vào màu: có biểu tượng hoặc nhãn cho người mù màu | Mọi trạng thái từ và âm vị đều có icon `lucide-react` riêng biệt + nhãn chữ hoặc `sr-only` mô tả trạng thái | Component test `pronunciation-feedback.test.tsx` (kiểm aria-label / text trạng thái) + Playwright UI |
| Mỗi câu chỉ nêu tối đa 2 lỗi ưu tiên, theo thứ tự: thiếu từ → thiếu âm cuối → sai âm → trọng âm | `selectPriorityErrors()` phân loại 4 nhóm đúng thứ tự ưu tiên, loại trùng từ, cắt tối đa 2 mục | Unit test `feedback.test.ts` phủ đủ mọi tổ hợp ưu tiên và trường hợp > 2 lỗi |
| Hiện chênh lệch so với lần thử trước của cùng câu (ví dụ +12) | `formatScoreDelta()`, tải điểm trước từ `speech_attempt` trong `getLearnLesson()`, cập nhật theo từng lần thử trong `RepeatSession` và `/dev/scoring` | Unit test `feedback.test.ts` + `repeat-session.test.tsx` + Playwright UI |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Người dùng thường (không phải admin) gọi thẳng `saveSpeechSettingsAction` hoặc cố `UPDATE public.ai_setting` trực tiếp | `requireAdmin` từ chối ở Server Action; RLS `is_admin()` chặn ghi ở Postgres | Unit test `actions.test.ts` + pgTAP `16_speech_scoring.test.sql` |
| Admin nhập ngưỡng không hợp lệ (`warn >= good`, số âm, > 100, số thập phân, bỏ trống) | Server action từ chối với thông báo tiếng Việt rõ ràng; DB check constraint là lớp chặn thứ hai | Unit test `actions.test.ts` + `thresholds.test.ts` + pgTAP `16_speech_scoring.test.sql` |
| Tài khoản người học có `speak_level = 'A2'` khi admin đổi ngưỡng A2 (ví dụ 70/50 → 60/40), hoặc tài khoản chưa đặt `speak_level` | Tài khoản A2 dùng đúng ngưỡng A2 vừa lưu (không bị dính ngưỡng cứng 80/60 kể cả khi `errorType === 'mispronunciation'`); tài khoản null dùng `default` | Unit test `thresholds.test.ts` + `feedback.test.ts` + Playwright UI |
| Bản ghi WAV tạo `Blob URL` nhiều lần khi thử lại hoặc đổi câu gây rò rỉ bộ nhớ, hoặc nút "Nghe từ gốc" / "Nghe từ của mình" phát chồng lên nhau | Revoke `Blob URL` cũ khi thay/unmount; dừng audio kia trước khi phát audio mới | Component test `pronunciation-feedback.test.tsx` + `repeat-session.test.tsx` |
| Kết quả chấm có từ thiếu `phonemes` hoặc `startMs`/`endMs` là `null`, hoặc có nhiều từ thừa (`insertion`) làm lệch chỉ mục so với `referenceWords` | Khớp từ gốc bỏ qua `insertion`, fallback IPA rỗng / ẩn nút "Nghe từ của mình" khi thiếu bản ghi hoặc là từ bỏ sót, không crash UI | Unit test `feedback.test.ts` + component test `pronunciation-feedback.test.tsx` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Azure đôi khi không trả `startMs`/`endMs` cho một số từ hoặc trả âm vị có biến thể ký hiệu | Nếu `startMs`/`endMs` null, nút "Nghe từ của mình" fallback phát cả câu vừa thu; `detectFinalConsonant` hỗ trợ tập phụ âm IPA chuẩn (bao gồm tổ hợp `/tʃ/`, `/dʒ/`, `/ŋ/`, `/θ/`, `/ð/`, `/ʃ/`, `/ʒ/`). |
| Bảng ngưỡng màu trong `/admin/settings/ai` có thể chật trên màn hình 375 px | Bố cục đáp ứng: trên mobile mỗi trình độ là một thẻ gọn 2 cột (`Tốt`, `Cần chỉnh`), trên desktop là hàng ngang rõ ràng; kiểm tra Playwright đủ 375 / 768 / 1280 px. |

## 10. Chia bước lớn

1. **Migration DB + pgTAP + types:** thêm cột `speech_color_thresholds` vào `public.ai_setting` kèm check constraint, bổ sung test pgTAP `16_speech_scoring.test.sql`, chạy `npm run db:reset && npm run db:types`.
2. **Thư viện ngưỡng & phân tích lỗi thuần:** tạo `src/lib/scoring/thresholds.ts` và `src/features/scoring/feedback.ts` kèm unit test đầy đủ (`thresholds.test.ts`, `feedback.test.ts`).
3. **Admin `/admin/settings/ai`:** mở rộng `src/features/admin/ai-settings.ts`, `src/app/admin/settings/ai/actions.ts`, `src/features/admin/components/ai-settings-client.tsx`, `src/content/admin.ts` và cập nhật `actions.test.ts`.
4. **Component `PronunciationFeedback`:** tạo `src/features/scoring/components/pronunciation-feedback.tsx` kèm `src/content/shadowing.ts` và test `pronunciation-feedback.test.tsx`.
5. **Tích hợp người học & dev:** cập nhật `PlayerWord`/`PracticeItem`, `getLearnLesson()`, `LessonFlow`, `ShadowingStep`, `RepeatSession` (giữ Blob URL, `previousScores`, `thresholds`, `PronunciationFeedback`), `/admin/lessons/[slug]/preview`, và `/dev/scoring`.
6. **Xác minh & kiểm tra UI:** chạy `npm run check`, `npm run db:check`, kiểm tra UI Playwright 375 / 768 / 1280 px cho `/admin/settings/ai`, `/dev/scoring` và bước Shadowing; cập nhật `docs/context/architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
