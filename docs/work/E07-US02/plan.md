---
id: E07-US02
status: approved
updated: 2026-12-26
---

# Plan · E07-US02 · Sổ từ và ôn tập ngắt quãng

## 1. Hiểu story

Người học muốn mở **Sổ từ** (`/vocab`) để xem lại mọi từ đã lưu từ bước Từ vựng (E03-US01) và từ chạm-tra trên phụ đề (E03-US05), tìm kiếm, lọc theo bài, xóa từ không cần nữa, và ôn tập theo lịch lặp lại ngắt quãng (SM-2 rút gọn). Khi ôn, mặt trước thẻ chỉ phát audio câu ngữ cảnh lấy từ bài học (không hiện chữ) để rèn phản xạ nghe-nhớ nghĩa; lật thẻ mới hiện từ, IPA, nghĩa và câu ngữ cảnh, kèm tùy chọn đọc to câu để chấm phát âm và 4 mức đánh giá (Quên / Khó / Nhớ / Dễ) cập nhật `ease`, `interval_days`, `due_at`.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql`, `20261211140000_vocab_lookup.sql` | Bảng `public.vocab_item` đã có đủ `id`, `user_id`, `term`, `lesson_id`, `segment_id`, `ease` (default 2.5, >= 1.3), `interval_days` (default 0, >= 0), `due_at`, `created_at`, `content_version`, `context_text`, `start_ms`, `end_ms`, `ipa`, `meaning_vi`, `meaning_source`, index `(user_id, due_at)` và RLS cho `noidi_app` | Không cần migration mới; tái sử dụng trực tiếp bảng và RLS hiện có |
| `src/app/api/vocab/route.ts` | `POST /api/vocab` lưu/bỏ lưu từ từ E03-US01 (`kind: "card"`) và E03-US05 (`kind: "selection"`), giữ nguyên `ease`/`interval_days`/`due_at` khi upsert | Đảm bảo từ lưu từ cả hai nguồn đều vào `vocab_item` |
| `src/features/vocab/use-clip-player.ts` | Hook phát một đoạn `[startMs, endMs]` từ `<audio>`, hỗ trợ `playbackRate` + `preservesPitch`, tự dừng khi ẩn tab | Tái sử dụng để phát audio câu ngữ cảnh trên mặt trước/sau thẻ ôn và trong danh sách sổ từ |
| `src/features/scoring/recorder.ts`, `src/features/scoring/components/pronunciation-feedback.tsx` | `createWavRecorder()` ghi WAV 16 kHz mono; `PronunciationFeedback` hiển thị điểm 3 màu + lỗi ưu tiên | Tái sử dụng cho tùy chọn "Đọc to câu" ở mặt sau thẻ ôn (gọi `POST /api/speech-token` + `POST /api/speech-assess` với `persist=0`) |
| `src/components/app/app-nav.tsx`, `src/content/progress.ts`, `src/proxy.ts` | Thanh điều hướng người học (`Thư viện`, `Tiến độ`, `Nghe di chuyển`) và matcher bảo vệ route | Thêm mục `Sổ từ` (`/vocab`) vào `AppNav` và thêm `/vocab/:path*` vào `src/proxy.ts` |
| `src/lib/storage/objects.ts` | `lessonMediaUrl(path)` tạo URL `/media/lessons/...` an toàn | Tạo `audioUrl` cho từng thẻ từ `lesson_content.media` |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Đường dẫn trang Sổ từ và cách vào từ điều hướng? | Tạo route `/vocab` (hỗ trợ `?mode=review` để mở thẳng phiên ôn từ trang Hôm nay E02-US03 sau này) và thêm mục **Sổ từ** vào `AppNav` + matcher `src/proxy.ts`. | Tự quyết (khuyến nghị) |
| 2 | Công thức SM-2 rút gọn với 4 mức Quên / Khó / Nhớ / Dễ và xử lý thẻ "Quên" trong phiên? | `ease` khởi đầu `2.5`, kẹp `[1.3, 3.0]` (2 chữ số thập phân); `interval_days` kẹp `[0, 365]`. Quên (`again`): `ease = max(1.3, ease - 0.2)`, `interval_days = 0`, `due_at = now + 10 phút`, đồng thời xếp lại thẻ vào cuối/sau 2 thẻ trong phiên hiện tại để quay lại sớm ngay trong phiên. Khó (`hard`): `ease = max(1.3, ease - 0.15)`, `interval = prev === 0 ? 1 : max(1, round(prev * 1.2))`. Nhớ (`good`): `ease` giữ nguyên, `interval = prev === 0 ? 1 : prev === 1 ? 6 : round(prev * ease)`. Dễ (`easy`): `ease = min(3.0, ease + 0.15)`, `interval = prev === 0 ? 4 : max(prev + 1, round(prev * ease * 1.3))`. | Tự quyết (khuyến nghị) |
| 3 | Giới hạn số thẻ mỗi phiên ôn để giữ dưới 5 phút/ngày? | Mỗi phiên ôn lấy tối đa 20 thẻ đến hạn (`due_at <= now()`, sắp theo `due_at asc, created_at asc`); xong 20 thẻ có màn hình tổng kết (tỷ lệ nhớ) và nút ôn tiếp lượt kế nếu vẫn còn thẻ đến hạn. | Tự quyết (khuyến nghị) |
| 4 | Tùy chọn "Đọc to câu để được chấm phát âm" hoạt động thế nào? | Ở mặt sau thẻ (khi có `context_text`), hiển thị nút **Đọc to câu này**; ghi WAV 16 kHz mono bằng `createWavRecorder`, lấy token từ `/api/speech-token`, gửi `/api/speech-assess` với `mode=repeat`, `persist=0`, `purpose=sentence`, `level=learnerLevel` và hiển thị `PronunciationFeedback`. Không bắt buộc phải đọc mới chọn được mức SM-2. | Tự quyết (khuyến nghị) |
| 5 | Xử lý các dòng `vocab_item` cũ thiếu snapshot (`context_text`/`start_ms`/`end_ms`/`ipa`/`meaning_vi`) hoặc bài đã gỡ? | Truy vấn DAL `left join` `lesson` (`status = 'published'`) và `lesson_content` (`coalesce(v.content_version, l.published_version, l.version)`): nếu snapshot null thì fallback đọc từ `lesson_content.payload`; nếu bài đã gỡ/không có audio thì vẫn hiện từ, nghĩa và cho xóa, mặt trước hiển thị thông báo không có audio để lật thẻ ôn được. | Tự quyết (khuyến nghị) |

## 4. Phạm vi

**Trong phạm vi:**

- Trang `/vocab` (Server Component + Client Shell) với hai chế độ: **Danh sách sổ từ** và **Phiên ôn tập** (`/vocab?mode=review`).
- Mục điều hướng **Sổ từ** trên `AppNav` và bảo vệ route `/vocab/:path*` trong `src/proxy.ts`.
- Hàm thuần SM-2 rút gọn (`src/features/vocab/sm2.ts`) + unit test đầy đủ.
- DAL server-only (`src/features/vocab/notebook-data.ts`) tải danh sách sổ từ, đếm số từ đến hạn (`getDueVocabCount` sẵn sàng cho E02-US03), lấy `learnerLevel` và `speechThresholds` cho chấm phát âm.
- API `POST /api/vocab/review` (tính SM-2 ở server, cập nhật `ease`, `interval_days`, `due_at`) và `DELETE /api/vocab/[id]` (xóa từ của chính người học).
- UI thẻ ôn: mặt trước chỉ phát audio câu ngữ cảnh (tốc độ `0.8x`/`1x`, nghe lại, không lộ chữ), mặt sau hiện từ + IPA + nghĩa + câu tô sáng từ + link về bài học + tùy chọn đọc to chấm phát âm (`PronunciationFeedback`) + 4 nút Quên/Khó/Nhớ/Dễ kèm dự đoán khoảng ôn tiếp theo.
- UI danh sách sổ từ: tìm kiếm theo từ/nghĩa/câu, lọc theo bài học, lọc theo trạng thái (Tất cả / Cần ôn / Đã lên lịch), phát nhanh audio câu, xóa từ.

**Ngoài phạm vi:**

- Trang Hôm nay `/today` và ô "N từ cần ôn" trên `/today` (thuộc E02-US03; story này chỉ cung cấp helper `getDueVocabCount` và link `/vocab?mode=review`).
- Thêm từ thủ công không gắn bài học, nhập/xuất CSV, hay quản trị sổ từ trên Admin CMS.
- Thống kê lịch sử từng lần ôn trong bảng riêng (không tạo bảng mới; tỷ lệ nhớ tính ngay trong phiên ôn).

**Anti-goal:** Để lộ chữ tiếng Anh hoặc nghĩa tiếng Việt trên mặt trước thẻ trước khi người học bấm lật thẻ, hoặc cho client tự gửi `ease`/`interval_days`/`due_at` lên server ghi đè thuật toán SM-2.

## 5. Giải pháp

Không cần migration DB vì `public.vocab_item` đã có đầy đủ cột SM-2 (`ease`, `interval_days`, `due_at`), cột snapshot ngữ cảnh (`content_version`, `context_text`, `start_ms`, `end_ms`, `ipa`, `meaning_vi`, `meaning_source`), index `(user_id, due_at)` và RLS theo `user_id = auth.uid()`.

Tách rõ 3 lớp:
1. **Logic thuần** (`src/features/vocab/sm2.ts` và `src/features/vocab/notebook-filter.ts`): tính SM-2 rút gọn, định dạng nhãn thời gian ôn tiếp theo tiếng Việt ("10 phút", "1 ngày", "6 ngày"…), chuẩn hóa danh sách lọc/tìm kiếm không phân biệt hoa thường.
2. **Server DAL & API** (`src/features/vocab/notebook-data.ts`, `src/app/api/vocab/review/route.ts`, `src/app/api/vocab/[id]/route.ts`): mọi truy vấn chạy qua `withUser(user, ...)`, lọc `lesson.status = 'published'` tường minh, kiểm `Origin` + phiên + kích thước body, tính SM-2 hoàn toàn phía server.
3. **Giao diện người học** (`src/app/(app)/vocab/page.tsx` + `src/features/vocab/components/`): tái sử dụng `useClipPlayer`, `createWavRecorder`, `PronunciationFeedback`, `Button`, `ButtonLink`, `StateNotice` và tuân thủ token trong `src/app/globals.css`.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tính `ease`/`interval_days`/`due_at` ở client rồi PATCH lên API | Client có thể sửa payload vượt thuật toán; tính ở server đơn giản và an toàn hơn. |
| Tạo bảng `vocab_review_log` mới | Story không yêu cầu lịch sử ôn dài hạn; tránh thêm migration không cần thiết. |
| Gắn Sổ từ thành tab nhỏ trong `/progress` | Sổ từ là luồng ôn hàng ngày riêng (được E02-US03 trỏ thẳng vào), có route `/vocab` riêng sạch và rõ hơn. |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** Dùng nguyên bảng `public.vocab_item` hiện có. Không thêm migration.
- **API / server:**
  - `POST /api/vocab/review`: body `{ id: string (UUID), rating: "again" | "hard" | "good" | "easy" }` → kiểm Origin + session + `readLimited(request, 512)` → đọc dòng `vocab_item` của user → tính `computeSm2Review` → cập nhật `ease`, `interval_days`, `due_at` → trả `200` `{ id, ease, intervalDays, dueAt }`.
  - `DELETE /api/vocab/[id]`: kiểm Origin + session + UUID → xóa dòng `vocab_item` của user → trả `204` (hoặc `404` nếu không tồn tại / thuộc user khác).
  - DAL `getVocabNotebook(user)` và `getDueVocabCount(user)` trong `src/features/vocab/notebook-data.ts`.
- **UI:**
  - `/vocab`: tiêu đề "Sổ từ", thẻ tổng quan (số từ cần ôn, tổng số từ đã lưu, nút **Ôn ngay**), thanh tìm kiếm + bộ lọc bài học + bộ lọc trạng thái, danh sách thẻ từ (có nút nghe câu & nút xóa).
  - Phiên ôn tập (`?mode=review` hoặc bấm **Ôn ngay**): thanh tiến độ, mặt trước chỉ có nút nghe câu ngữ cảnh + tốc độ `0.8x`/`1x` + nút **Lật thẻ xem nghĩa**; mặt sau hiện từ, IPA, nghĩa, câu tô sáng từ, nút nghe lại, khối tùy chọn **Đọc to câu này** (ghi âm + `PronunciationFeedback`), và 4 nút **Quên / Khó / Nhớ / Dễ**.
- **Dịch vụ ngoài, biến môi trường:** Không thêm dịch vụ hay biến môi trường mới. Tính năng đọc to chấm phát âm dùng lại `/api/speech-token` + `/api/speech-assess` đã cấu hình sẵn (`AZURE_SPEECH_KEY`/`AZURE_SPEECH_REGION` hoặc `NOIDI_SPEECH_FAKE=1`).

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Thuật toán lặp lại ngắt quãng kiểu SM-2 rút gọn; lưu `ease`, `interval_days`, `due_at`. | `computeSm2Review()` trong `src/features/vocab/sm2.ts` + `POST /api/vocab/review` cập nhật DB | Unit test `sm2.test.ts` + route test `src/app/api/vocab/review/route.test.ts` |
| Mặt trước thẻ là audio câu ngữ cảnh lấy từ bài; mặt sau là từ, IPA, nghĩa, câu. | `VocabReviewSession` chỉ render điều khiển audio ở mặt trước; sau khi lật mới render từ, IPA, nghĩa, câu tô sáng từ | Component test + Playwright UI kiểm tra mặt trước không chứa chữ từ/nghĩa |
| Danh sách sổ từ tìm kiếm được, xóa được, lọc theo bài. | `VocabNotebook` có ô tìm kiếm, `<select>` lọc bài học, nút xóa gọi `DELETE /api/vocab/[id]` | Unit test `notebook-filter.test.ts` + route test `DELETE /api/vocab/[id]` + Playwright UI |
| Từ lưu từ E03-US01 và E03-US05 đều vào đây. | `getVocabNotebook()` đọc toàn bộ `vocab_item` của user (cả `meaning_source` `approved`, `auto_dict`, `auto_ai` và fallback payload cho bản ghi cũ) | Unit test `notebook-data.test.ts` + kiểm tra tích hợp với `POST /api/vocab` |
| Kỳ vọng: chọn "Quên" một thẻ → thẻ đó quay lại sớm hơn; tùy chọn đọc to câu chấm phát âm. | "Quên" đặt `due_at = now + 10 phút` và xếp lại thẻ trong phiên; mặt sau có khối `VocabSpeakPractice` gọi speech API + `PronunciationFeedback` | Unit test `sm2.test.ts` + component test `vocab-review-session.test.tsx` |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/vocab/review` hoặc `DELETE /api/vocab/[id]` với `id` của người dùng khác hoặc kèm `ease`/`due_at` giả | RLS + truy vấn lọc `user_id` trả `404`; parser từ chối key thừa (`400`); SM-2 luôn tính ở server | Route test `review/route.test.ts` và `[id]/route.test.ts` |
| Admin mở `/vocab` khi trong DB có bài nháp (`status = 'draft'`) | Truy vấn lọc `lesson.status = 'published'` tường minh nên bài nháp không lộ ra sổ từ người học | Unit test `notebook-data.test.ts` kiểm tra SQL lọc `status = 'published'` |
| Mặt trước thẻ ôn vô tình lộ từ hoặc nghĩa trong DOM / `aria-label` | Mặt trước không render `term`, `ipa`, `meaning_vi`, `context_text` cho đến khi người học bấm lật | Component test khẳng định mặt trước không chứa `term`/`meaning_vi` |
| Người dùng bấm đánh giá SM-2 nhiều lần liên tiếp khi mạng chậm (double-submit) | Khóa nút trong lúc gửi request để không cộng dồn 2 lần SM-2 cho cùng một thẻ | Component test kiểm tra trạng thái pending/disabled |
| Dòng `vocab_item` cũ có `start_ms`/`end_ms` null hoặc bài đã gỡ không có audio | Không crash; hiển thị thông báo ngắn không có audio và vẫn cho lật thẻ, đánh giá, xóa từ | Unit test `notebook-data.test.ts` + component test |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Nhiều từ từ nhiều bài khác nhau trong 1 phiên ôn → đổi `src` của `<audio>` giữa các thẻ có thể gây lỗi phát clip nếu không reset `useClipPlayer` | Gọi `stop()` khi đổi thẻ và đặt `key={currentAudioUrl}` hoặc nạp lại audio trước khi phát; xử lý `onError` gọn gàng |
| Thanh điều hướng `AppNav` thêm mục `Sổ từ` có thể chật trên màn hình 375 px | Dùng nhãn ngắn trên mobile (`sm:hidden`) giống `Nghe` hiện có, kiểm tra ảnh chụp 375 / 768 / 1280 px ở Pha 3b |

## 10. Chia bước lớn

1. Viết logic thuần: thuật toán SM-2 (`sm2.ts`), bộ lọc/tìm kiếm (`notebook-filter.ts`), chuỗi giao diện (`src/content/vocab.ts`) + unit tests.
2. Viết DAL server-only (`notebook-data.ts`) và 2 API route (`POST /api/vocab/review`, `DELETE /api/vocab/[id]`) + unit tests.
3. Xây dựng UI trang `/vocab`, thanh điều hướng `AppNav`, `src/proxy.ts`, component danh sách sổ từ, phiên ôn thẻ âm thanh trước, và khối tùy chọn đọc to chấm phát âm + component tests.
4. Chạy `verify.mjs` (lint, typecheck, test, build) và kiểm tra UI bằng Playwright trên 375 / 768 / 1280 px.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có sẵn
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
