---
id: E02-US01
status: approved
updated: 2026-12-26
---

# Plan · E02-US01 · Onboarding và bài xếp trình độ

## 1. Hiểu story

Người học mới vào NóiĐi cần một luồng onboarding ngắn gọn (khoảng 5 phút) để chọn mục tiêu học, thời gian học mỗi ngày + giờ nhắc học, làm bài kiểm tra nghe thích ứng (tối đa 6 đoạn từ A2 đến B2+, dừng sớm khi sai 2 đoạn liên tiếp), đọc to 3 câu ước lượng trình độ nói (có thể bỏ qua), rồi nhận trình độ nghe/nói và bài học đầu tiên được gợi ý ngay. Phía admin cần đánh dấu đoạn từ bài học DB làm đoạn xếp trình độ theo đúng 6 mức (A2, A2+, B1, B1+, B2, B2+) kèm câu hỏi hiểu ý, và theo dõi trang **Xếp trình độ** để biết mức nào còn thiếu. Người học luôn chỉnh lại được trình độ nghe, trình độ nói và mục tiêu trong **Cài đặt** bất kỳ lúc nào (mặc định B1 nếu chưa làm onboarding).

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | Bảng `public.profile` đã có `listen_level`, `speak_level` (`A2`/`B1`/`B2`), `goal`, `daily_minutes`, `timezone`, `reminder_time` | Mở rộng thêm `onboarding_completed_at`, `onboarding_fit_feedback` và thêm bảng `placement_item`, `placement_attempt` |
| `src/app/(app)/settings/page.tsx`, `actions.ts` | Đã có `HabitSettingsCard`, `ShadowSettingsCard`, `DataPrivacyCard` | Thêm `LearningProfileCard` cho trình độ nghe/nói (mặc định B1), mục tiêu và nút làm lại onboarding |
| `src/features/habits/config.ts` | `DAILY_GOAL_OPTIONS = [10, 15, 20]`, `parseDailyMinutes`, `parseReminderTime`, `isValidTimezone` | Tái sử dụng trực tiếp ở bước 2 của onboarding |
| `src/features/tests/dictation.ts` | Hàm chấm chép chính tả chuẩn hóa từ/lỗi | Tái sử dụng chấm câu chép chính tả cho từng đoạn xếp trình độ ở server |
| `src/features/scoring/recorder.ts`, `src/lib/scoring/` | Ghi âm WAV 16 kHz mono và `createServerScoringAdapter()` + hạn mức `quota.ts` | Tái sử dụng cho bước đọc to 3 câu ước lượng trình độ nói |
| `src/features/library/data.ts`, `filters.ts` | Truy vấn bài `published`, danh sách chủ đề & CEFR | Dùng để chọn bài đầu tiên gợi ý khớp `listen_level` + `goal` |
| `src/features/admin/nav.ts`, `src/app/admin/lessons/system/[slug]/page.tsx` | Menu admin và trang chi tiết bài DB có transcript từng câu | Thêm mục **Xếp trình độ** (`/admin/placement`) và khối đánh dấu đoạn xếp trình độ trên trang bài DB |

## 3. Câu hỏi và quyết định

*(Người dùng yêu cầu tự quyết định toàn bộ theo khuyến nghị tối ưu để chạy tự động end-to-end.)*

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Cách lưu 6 đoạn xếp trình độ của admin? | Bảng `public.placement_item` có `band` duy nhất (`A2`, `A2+`, `B1`, `B1+`, `B2`, `B2+`) trỏ tới `(lesson_id, segment_id)` kèm `question`, `options` (2–4 lựa chọn), `answer_index`. Mỗi mức 1 đoạn đang hoạt động; gán lại mức cũ sẽ thay thế sạch sẽ | Agent (khuyến nghị) |
| 2 | Cách vào onboarding cho người học mới mà không phá test E2E hiện có? | Route `/onboarding` riêng trong `(app)`. Trang `/library` hiện banner/thẻ nổi bật mời làm onboarding khi `onboarding_completed_at is null` (không ép redirect cứng làm hỏng các test vào thẳng `/library`). Trang `/settings` cũng có nút làm lại bài xếp trình độ | Agent (khuyến nghị) |
| 3 | Quy tắc chấm mỗi đoạn nghe và dừng sớm? | Server chấm chép chính tả (60% điểm, dùng thuật toán từ `dictation.ts`) + câu hỏi hiểu ý (40% điểm, đúng = 100, sai = 0). Đạt đoạn khi tổng điểm ≥ 65 và điểm chép ≥ 50. Sai 2 đoạn liên tiếp → dừng sớm ngay. Quy đổi mức cao nhất đạt được: chưa đạt/A2/A2+ → `A2`, B1/B1+ → `B1`, B2/B2+ → `B2` | Agent (khuyến nghị) |
| 4 | Bước đọc to 3 câu nói tính điểm thế nào và dùng adapter nào? | 3 câu cố định tăng dần A2 → B1 → B2. Chấm qua `POST /api/placement/speak` dùng `createServerScoringAdapter()` + kiểm hạn mức giây/ngày và ghi `speech_usage_log` như `/api/speech-assess`. Điểm TB: `< 60` → `A2`, `60..79` → `B1`, `>= 80` → `B2`. Bỏ qua được (lấy tạm theo `listen_level` hoặc `B1`) | Agent (khuyến nghị) |
| 5 | Nếu admin chưa đánh dấu đủ 6 mức thì người học thấy gì? | Nếu có ≥ 1 mức (thuộc bài `published`), chạy bài kiểm tra với các mức hiện có theo thứ tự tăng dần; nếu chưa có mức nào, hiện trạng thái dự phòng cho chọn trình độ thủ công A2/B1/B2 để vẫn hoàn tất onboarding | Agent (khuyến nghị) |
| 6 | Ghi nhận phản hồi "Bài đầu tiên có vừa sức không?" ở đâu? | Hiện ngay ở bước 5 (màn kết quả) và lưu vào `profile.onboarding_fit_feedback` (`too_easy` / `just_right` / `too_hard`) qua server action/API để sau này đo lường khớp trình độ | Agent (khuyến nghị) |

## 4. Phạm vi

**Trong phạm vi:**

- Migration DB: mở rộng `public.profile` (`onboarding_completed_at`, `onboarding_fit_feedback`, check constraint `goal`), tạo `public.placement_item` và `public.placement_attempt` kèm RLS, GRANT và test pgTAP.
- Admin CMS:
  - Mục menu **Xếp trình độ** (`/admin/placement`) hiển thị đủ 6 mức `A2` → `B2+`, cảnh báo rõ mức còn thiếu, xem/sửa câu hỏi hoặc gỡ đoạn đã gán.
  - Khối đánh dấu "Đoạn xếp trình độ" trên `/admin/lessons/system/[slug]` cho từng câu trong transcript (chọn mức, nhập câu hỏi + 2–4 đáp án + đáp án đúng, lưu).
- Người học:
  - Luồng `/onboarding` 5 bước: (1) Mục tiêu, (2) Thời gian học/ngày & giờ nhắc học, (3) Kiểm tra nghe tối đa 6 đoạn có phát audio đúng khoảng `[startMs, endMs]`, chép chính tả + trả lời câu hỏi, dừng sớm khi sai 2 đoạn liên tiếp, (4) Đọc to 3 câu ước lượng trình độ nói (bỏ qua được), (5) Kết quả trình độ nghe/nói, bài đầu tiên gợi ý, câu hỏi "Bài đầu tiên có vừa sức không?".
  - Thẻ mời onboarding trên `/library` khi chưa hoàn tất onboarding.
  - Thẻ **Trình độ & mục tiêu** trong `/settings` (mặc định B1, chỉnh được trình độ nghe, trình độ nói, mục tiêu bất kỳ lúc nào + nút làm lại onboarding).

**Ngoài phạm vi:**

- Thuật toán gợi ý bài hằng ngày đầy đủ (thuộc E02-US03).
- Tự sinh câu hỏi xếp trình độ bằng LLM (admin tự nhập ngắn gọn).
- Đổi giao diện trình phát của trang học bài chính.

**Anti-goal:** Bài kiểm tra để lộ đáp án/transcript gốc xuống client trước khi nộp, hoặc làm người học mới mất hơn 5 phút vì quy trình rườm rà / không cho bỏ qua phần nói khi không có micro.

## 5. Giải pháp

Tách logic thuần vào `src/features/placement/` (cấu hình 6 mức, 4 mục tiêu, 3 câu đọc mẫu, hàm chấm đoạn nghe + luật dừng sớm, hàm quy đổi điểm nghe/nói ra CEFR, hàm chọn bài gợi ý đầu tiên) để unit test toàn bộ không cần DB. Lớp DAL server-only ở `src/features/placement/data.ts` đọc/ghi qua `withUser` (RLS đầy đủ), không bao giờ trả `answer_index` hay `segment.text` của đoạn chưa nộp xuống client.

Các thao tác admin đi qua server actions có `requireAdmin` ở `/admin/placement` và `/admin/lessons/system/[slug]`. Luồng làm bài của người học gọi route handler `/api/placement/answer` (chấm 1 đoạn nghe, kiểm tra dừng sớm, lưu tiến độ vào `placement_attempt`), `/api/placement/speak` (chấm 1 câu nói qua `createServerScoringAdapter()` + kiểm quota), và `/api/placement/complete` (chốt kết quả, lưu `profile`, trả về bài gợi ý đầu tiên) — tất cả đều kiểm Origin + phiên người dùng.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Lưu cờ xếp trình độ bên trong JSONB `lesson_content.payload` | Khó truy vấn tổng hợp 6 mức trên `/admin/placement`, dễ lệch khi xuất bản phiên bản mới của bài |
| Chấm bài nghe ở phía client | Lộ transcript và đáp án xuống trình duyệt, vi phạm nguyên tắc chấm điểm ở server |
| Ép redirect cứng mọi route `(app)` sang `/onboarding` | Làm gãy các bài test E2E hiện có và cản trở người học muốn xem thư viện trước |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - `public.profile`: thêm `onboarding_completed_at timestamptz`, `onboarding_fit_feedback text check (onboarding_fit_feedback in ('too_easy', 'just_right', 'too_hard'))`.
  - `public.placement_item`: `id`, `band` (unique, `'A2'|'A2+'|'B1'|'B1+'|'B2'|'B2+'`), `lesson_id` (FK `lesson` cascade), `segment_id`, `question`, `options` (jsonb), `answer_index` (int), `updated_by`, `created_at`, `updated_at`. RLS: admin full CRUD; người học chỉ SELECT các dòng thuộc bài `published` (và API chỉ trả DTO ẩn đáp án).
  - `public.placement_attempt`: `id`, `user_id` (FK `auth.users` cascade), `goal`, `daily_minutes`, `reminder_time`, `reminder_enabled`, `timezone`, `listening_results` (jsonb), `speaking_results` (jsonb), `stopped_early` (boolean), `highest_band` (text), `listen_level` (`A2`/`B1`/`B2`), `speak_level` (`A2`/`B1`/`B2`), `skipped_speaking` (boolean), `recommended_lesson_slug` (text), `completed_at` (timestamptz), `created_at`, `updated_at`. RLS: chủ nhân CRUD, admin SELECT.
- **API / server:**
  - Admin actions: `savePlacementItemAction`, `deletePlacementItemAction` (đều gọi `requireAdmin` + kiểm `segment_id` tồn tại trong `lesson_content`).
  - Learner API routes (Origin + `getCurrentUser()` + `Cache-Control: no-store`):
    - `POST /api/placement/start`: tạo/reset phiên `placement_attempt` mới với mục tiêu + lịch học, trả về danh sách câu nghe (chỉ `band`, `audioUrl`, `startMs`, `endMs`, `question`, `options` — KHÔNG trả `text` hay `answerIndex`).
    - `POST /api/placement/answer`: nhận `{ attemptId, band, dictation, selectedIndex }`, chấm ở server, cập nhật `placement_attempt`, trả `{ passed, score, dictationScore, questionCorrect, expectedText, stoppedEarly, nextBand }`.
    - `POST /api/placement/speak`: nhận `FormData` (`attemptId`, `sentenceIndex`, `audio` WAV), kiểm WAV + speech quota + `createServerScoringAdapter()`, ghi `speech_usage_log`, cập nhật `speaking_results`, trả `{ score, sentenceIndex }`.
    - `POST /api/placement/complete`: nhận `{ attemptId, skipSpeaking, manualLevel? }`, chốt `listen_level`, `speak_level`, cập nhật `public.profile` (`onboarding_completed_at = now()`), chọn bài gợi ý đầu tiên, trả kết quả.
    - `POST /api/placement/feedback`: lưu `onboarding_fit_feedback` vào `profile`.
  - Settings action: `updateLearningProfileAction` cập nhật `listen_level`, `speak_level`, `goal` trong `public.profile`.
- **UI:**
  - Admin `/admin/placement`: bảng/lưới 6 mức `A2` → `B2+`, huy hiệu Đã có / Còn thiếu, cảnh báo khi thiếu mức, nút xem bài / gỡ đoạn.
  - Admin `/admin/lessons/system/[slug]`: mục đánh dấu đoạn xếp trình độ gắn ngay với danh sách câu transcript (chọn câu, chọn mức `A2`–`B2+`, nhập câu hỏi & 2–4 lựa chọn, đánh dấu đáp án đúng).
  - Learner `/onboarding`: thanh tiến độ 5 bước, chuyển bước mượt (tôn trọng `useReducedMotion`), trình phát đoạn cắt đúng `[startMs, endMs]`, nút ghi âm WAV tái sử dụng ở bước nói + nút bỏ qua rõ ràng, màn kết quả hiển thị trình độ nghe/nói + thẻ bài gợi ý + 3 nút đánh giá độ vừa sức.
  - Learner `/library`: thẻ mời onboarding nhẹ nhàng khi chưa hoàn tất.
  - Learner `/settings`: thẻ **Trình độ & mục tiêu** (mặc định B1, chọn A2/B1/B2 cho Nghe & Nói, chọn 1 trong 4 mục tiêu, nút làm lại bài xếp trình độ).
- **Dịch vụ ngoài, biến môi trường:** Không thêm biến môi trường mới; bước nói dùng sẵn `AZURE_SPEECH_KEY`/`AZURE_SPEECH_REGION` hoặc `NOIDI_SPEECH_FAKE=1` khi chạy local/test.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Bài kiểm tra có 6 đoạn A2 → B2 do admin chọn; dừng sớm khi sai 2 đoạn liên tiếp | Bảng `placement_item` 6 mức `A2`..`B2+`, admin đánh dấu từ `/admin/lessons/system/[slug]` và kiểm đủ 6 mức ở `/admin/placement`; `POST /api/placement/answer` đếm chuỗi sai liên tiếp và trả `stoppedEarly: true` ngay khi sai 2 đoạn liên tiếp | Unit (`scoring.test.ts`), DB/API integration, Playwright UI |
| Trình độ nghe tính từ độ chính xác chép chính tả và câu hỏi; lưu vào `profile` | Server chấm chép chính tả (`gradeDictationSentence`) + câu hỏi hiểu ý, quy đổi mức cao nhất đạt được ra `A2`/`B1`/`B2` và ghi vào `profile.listen_level` (+ `speak_level`, `goal`, `daily_minutes`, `reminder_time`, `onboarding_completed_at`) | Unit (`scoring.test.ts`), DB test (`placement.db.test.ts`), Playwright |
| Người học sửa được trình độ và mục tiêu trong Cài đặt bất kỳ lúc nào | `LearningProfileCard` + `updateLearningProfileAction` trên `/settings` cho sửa `listen_level`, `speak_level`, `goal` | Unit (`actions.test.ts`), component test, Playwright |
| Trước khi story này xong, trình độ mặc định là B1 và chỉnh tay trong Cài đặt | Khi `profile.listen_level` / `speak_level` là `null`, UI `/settings` và các hàm đọc mặc định `'B1'` | Unit + component test |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi API/DB bằng phiên người học để đọc `answer_index` hoặc sửa `placement_item` | RLS chặn INSERT/UPDATE/DELETE `placement_item` với non-admin; API `/api/placement/start` chỉ trả DTO không có `answerIndex` và không có `segment.text` | pgTAP RLS test + unit test DTO |
| Client gửi lại cùng `band` nhiều lần hoặc gửi `band` sai thứ tự để gian lận điểm | Server kiểm tra `band` hợp lệ và chưa chấm (hoặc chỉ chấm đúng đoạn hiện tại theo thứ tự), bỏ qua/từ chối khi `stopped_early = true` | Unit test + route test |
| Người học không cấp quyền micro hoặc môi trường chưa cấu hình Azure Speech | Bước nói hiện thông báo rõ ràng bằng tiếng Việt và luôn cho bấm "Bỏ qua bước này" để hoàn tất onboarding mà không kẹt | Unit/component test + Playwright |
| Bài học bị gỡ (`archived`) hoặc xóa sau khi được gắn làm đoạn xếp trình độ | Truy vấn bài xếp trình độ cho người học chỉ lấy `lesson.status = 'published'`; `/admin/placement` báo rõ nếu bài gắn cho mức đó chưa xuất bản hoặc đã gỡ | Unit test + DB test |
| Bước nói gửi audio ra Azure Speech qua `POST /api/placement/speak` | Dùng `createServerScoringAdapter()` hiện có (không gửi PII, không cookie), kiểm soát hạn mức giây/ngày và ghi `speech_usage_log` | Route test |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Thời gian âm thanh cắt đoạn `[startMs, endMs]` phát quá đoạn trên trình duyệt | Kiểm tra `timeupdate` trong player nhỏ của onboarding để tự `pause()` khi `currentTime * 1000 >= endMs` và reset về `startMs` khi bấm nghe lại |
| Seed DB hiện có chỉ có 2 bài học (`A2` và `B1`) nên test local cần admin gắn 6 đoạn từ các câu khác nhau | Cho phép nhiều mức `band` dùng các `segment_id` khác nhau trong cùng một bài học DB — admin có thể đánh dấu đủ 6 mức ngay cả khi mới có 2 bài |

## 10. Chia bước lớn

1. Migration DB (`placement_item`, `placement_attempt`, mở rộng `profile`), test pgTAP, chạy `npm run db:reset` + `npm run db:types`.
2. Logic thuần `src/features/placement/` (cấu hình, chấm điểm, dừng sớm, gợi ý bài) + unit tests.
3. Admin CMS: mục menu **Xếp trình độ** (`/admin/placement`), khối đánh dấu đoạn xếp trình độ trên `/admin/lessons/system/[slug]`, server actions + tests.
4. Learner API routes (`/api/placement/start|answer|speak|complete|feedback`) + tests.
5. Learner UI: luồng `/onboarding` 5 bước, thẻ mời trên `/library`, và thẻ **Trình độ & mục tiêu** trên `/settings` + tests.
6. Xác minh toàn bộ (`verify.mjs`, `db:check`, `build`) và kiểm tra UI 375/768/1280 px bằng Playwright.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính cho cả Admin và Người học
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có sẵn
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
