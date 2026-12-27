---
id: E02-US03
status: approved
updated: 2026-12-27
---

# Plan · E02-US03 · Bài gợi ý hôm nay

## 1. Hiểu story

Người học bận rộn mở app NóiĐi là thấy ngay trang **Hôm nay** (`/today`) với một bài chính được gợi ý đúng nhu cầu, thanh tiến độ mục tiêu phút học hôm nay và số từ vựng đến hạn ôn — không mất thời gian tìm kiếm trong thư viện. Nếu đang học dở một bài, thẻ chính hiện nút **Học tiếp** bài đó; ngược lại gợi ý bài mới phù hợp trình độ và mục tiêu, chưa học, ưu tiên đổi giọng so với bài gần nhất, kèm 2 bài thay thế cùng trình độ và mục ôn "5 câu điểm thấp nhất tuần này" khi có dữ liệu chấm phát âm. Phía admin có thêm ô thống kê tỷ lệ phiên bắt đầu từ "Hôm nay" trong 7 ngày trên dashboard để theo dõi mục tiêu ≥ 70%.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/lib/auth/next-path.ts` | `DEFAULT_NEXT_PATH = "/library"` | Đổi mặc định sau đăng nhập sang `"/today"` |
| `src/proxy.ts` | Matcher bảo vệ `/library`, `/vocab`, `/lesson`, `/progress`, `/settings`, `/admin` | Thêm `"/today/:path*"` vào matcher |
| `src/app/(app)/layout.tsx` | Logo trỏ `/library`, thanh `AppNav` | Đổi Logo sang `/today` |
| `src/components/app/app-nav.tsx` | 4 mục: Thư viện, Sổ từ, Tiến độ, Nghe di chuyển | Thêm mục **Hôm nay** (`/today`) lên đầu |
| `src/features/library/data.ts` | `listLibrary`, `getPublishedLesson` (lọc tường minh `status = 'published'`) | Tham khảo mẫu DAL và kiểu dữ liệu bài học |
| `src/features/placement/config.ts`, `scoring.ts` | `CEFR_LEVELS`, `GOAL_TOPIC_GROUPS`, `parseCefrLevel`, `parseLearningGoal` | Dùng lại ánh xạ mục tiêu → nhóm chủ đề và trình độ |
| `src/features/vocab/notebook-data.ts` | `getDueVocabCount(user, now)` | Dùng lại (hoặc chạy cùng truy vấn trong `withUser`) để lấy số từ đến hạn ôn |
| `src/features/progress/metrics.ts` | `DEFAULT_TIMEZONE`, `DEFAULT_DAILY_GOAL_MINUTES`, `getLocalDateString` | Tính ngày local theo timezone profile và mục tiêu phút/ngày |
| `src/app/(app)/lesson/[slug]/learn/page.tsx`, `src/features/listening/components/lesson-flow.tsx`, `src/features/listening/passes.ts` | Khởi tạo luồng học, bước `vocab`/`listen`/`test`/`shadowing` | Nhận `?from=today\|library` để gọi `POST /api/lesson-session` khi `mode === "learner"`; hỗ trợ `?step=shadowing` để mở thẳng bước luyện câu điểm thấp |
| `src/app/admin/dashboard/page.tsx`, `src/features/admin/data.ts` | KPI 7 ngày (`admin_listen_pass_count`, `admin_commute_stats`) | Thêm ô **Phiên bắt đầu từ Hôm nay (7 ngày)** qua RPC `admin_today_session_stats(7)` |
| `src/app/(app)/settings/actions.ts` | Revalidate `/settings`, `/library` khi đổi hồ sơ/mục tiêu | Revalidate thêm `/today` |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Nguồn dữ liệu cho ô admin "Phiên bắt đầu từ Hôm nay (7 ngày)" lấy từ DB hay PostHog? | Lấy từ **DB** (`public.lesson_session_start` + RPC `public.admin_today_session_stats(7)`), khớp mô hình `admin_commute_stats` và chạy được local/E2E/CI không phụ thuộc khóa PostHog. | Tự quyết định theo yêu cầu tự động |
| 2 | Ghi nhận phiên bắt đầu khi nào và chống đếm trùng ra sao? | `LessonFlow` (chỉ `mode === "learner"`) gọi `POST /api/lesson-session` một lần khi mount với `{ slug, source }` (`'today'` | `'library'` | `'other'`); server bỏ qua bản ghi trùng `(user_id, lesson_id)` trong vòng 30 phút. | Tự quyết định theo yêu cầu tự động |
| 3 | Bấm "Học tiếp" hoặc "Bắt đầu" trên `/today` đi tới đâu? | Đi thẳng tới `/lesson/[slug]/learn?from=today` để người bận rộn vào học ngay; từ Thư viện (`/lesson/[slug]`) bấm "Bắt đầu" truyền `?from=library` để phân biệt nguồn phiên. | Tự quyết định theo yêu cầu tự động |
| 4 | "5 câu điểm thấp nhất tuần này" tính thế nào nếu một câu được chấm nhiều lần? | Lấy lần chấm mới nhất (`created_at desc`) của mỗi `(lesson_id, segment_id)` trong 7 ngày gần nhất có `overall is not null`, sắp theo `overall asc`, lấy tối đa 5 câu thuộc bài đang `published`. Khi bấm mở `/lesson/[slug]/learn?step=shadowing&from=today`. | Tự quyết định theo yêu cầu tự động |
| 5 | `adminGateRedirect` khi người thường vào `/admin` có đổi từ `/library?notice=no-admin` không? | Giữ `/library?notice=no-admin` để không làm vỡ 4 bộ test phân quyền admin hiện có; chỉ đổi `DEFAULT_NEXT_PATH` sau đăng nhập sang `"/today"`. | Tự quyết định theo yêu cầu tự động |

## 4. Phạm vi

**Trong phạm vi:**

- Trang `/today` cho người học: bài chính (Học tiếp / Bắt đầu), thanh mục tiêu phút học hôm nay, thẻ số từ cần ôn dẫn sang `/vocab`, 2 bài thay thế cùng trình độ, mục "5 câu điểm thấp nhất tuần này" (ẩn khi chưa có dữ liệu chấm), lời mời onboarding khi chưa hoàn tất onboarding, trạng thái rỗng/lỗi.
- Thuật toán gợi ý thuần (`src/features/today/recommend.ts`) + DAL server-only (`src/features/today/data.ts`).
- Migration `public.lesson_session_start` (RLS + pgTAP) và RPC `public.admin_today_session_stats(p_days integer default 7)`.
- Route `POST /api/lesson-session` ghi nhận nguồn bắt đầu phiên học có kiểm Origin, phiên, RLS, và chống đếm trùng 30 phút.
- Cập nhật `DEFAULT_NEXT_PATH = "/today"`, `src/proxy.ts`, `AppNav`, `Logo`, `settings/actions.ts`, `/lesson/[slug]/page.tsx` (`?from=library`), `/lesson/[slug]/learn/page.tsx` (`?from=...`, `?step=shadowing`), và cập nhật assertion đăng nhập trong `tests/e2e/e00-us02-auth.spec.ts`.
- Ô KPI "Phiên bắt đầu từ Hôm nay (7 ngày)" trên `/admin/dashboard` (tỷ lệ %, số phiên `today / total`, dấu đạt/chưa đạt mốc 70%).

**Ngoài phạm vi:**

- Đổi thuật toán SM-2 của Sổ từ (`/vocab`).
- Tích hợp đọc số liệu trực tiếp từ PostHog API vào admin dashboard.
- Gợi ý bài bằng ML/embedding hoặc cá nhân hóa theo lịch sử click chi tiết.
- Tạo giao diện luyện riêng cho từng câu ngoài bước Shadowing hiện có của bài học.

**Anti-goal:** Trang `/today` trở thành bản sao thu nhỏ của `/library` với quá nhiều lựa chọn hoặc người học phải bấm qua nhiều màn trung gian mới bắt đầu học được, hoặc trang hiển thị bài `draft`/`archived` cho tài khoản admin khi xem phía người học.

## 5. Giải pháp

Tách rõ 3 lớp:
1. **Logic gợi ý thuần (`src/features/today/recommend.ts`)**: nhận danh sách bài `published`, tiến độ `lesson_progress`, hồ sơ `profile` (trình độ, mục tiêu), trả về `{ primary, alternatives }`. Ưu tiên: (a) bài đang học dở (`completed_at === null`, `updated_at` mới nhất) → hành động `"continue"`; (b) bài mới chưa học theo thứ tự: đúng CEFR + đúng nhóm chủ đề của mục tiêu + khác giọng bài gần nhất → đúng CEFR + đúng mục tiêu → đúng CEFR + khác giọng → đúng CEFR → gần CEFR nhất; nếu đã học hết mọi bài thì chọn bài ôn lại cũ nhất. Hai bài thay thế loại trừ bài chính, ưu tiên cùng CEFR với trình độ người học (fallback CEFR gần nhất nếu kho ít bài), chưa học trước, ưu tiên đổi giọng.
2. **DAL & Tracking (`src/features/today/data.ts`, `POST /api/lesson-session`, migration SQL)**: tải toàn bộ dữ liệu `/today` song song trong một transaction `withUser` (luôn lọc `status = 'published'` tường minh), gồm `lesson`, `lesson_progress`, `profile`, `daily_activity` hôm nay theo timezone profile, đếm `vocab_item` đến hạn (`due_at <= now()`), và 5 câu điểm thấp nhất 7 ngày từ `speech_attempt` kết hợp `lesson_content` để lấy văn bản câu. Ghi nguồn phiên học qua `POST /api/lesson-session` vào `public.lesson_session_start` và tổng hợp 7 ngày cho admin qua RPC `security definer` `admin_today_session_stats(7)`.
3. **UI & Điều hướng (`src/app/(app)/today/page.tsx`, `src/features/today/components/`, `/admin/dashboard`)**: bố cục ưu tiên hành động duy nhất rõ ràng (Hero card bài chính + 2 thẻ thông số ngắn gọn Mục tiêu hôm nay & Từ cần ôn + 2 bài thay thế + mục 5 câu điểm thấp nhất khi có dữ liệu). Đổi trang đích sau đăng nhập sang `/today` và đặt tab **Hôm nay** ở vị trí đầu tiên trên thanh điều hướng.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Đọc KPI "Phiên bắt đầu từ Hôm nay" từ PostHog API | Phụ thuộc `POSTHOG_PERSONAL_API_KEY`, có độ trễ, không chạy được trong test local/E2E/CI. |
| Ghi `lesson_session_start` ngay trong Server Component `GET /lesson/[slug]/learn` | Vi phạm tính an toàn của GET, dễ bị đếm sai bởi prefetch của Next.js hoặc tải lại trang. |
| Thêm cột `started_from` trực tiếp vào `lesson_progress` | `lesson_progress` chỉ có 1 dòng/bài/người, không đếm được nhiều phiên học trong 7 ngày hoặc ôn lại bài cũ. |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Bảng mới `public.lesson_session_start(id uuid pk, user_id uuid fk auth.users cascade, lesson_id uuid fk public.lesson cascade, source text check in ('today','library','other'), started_at timestamptz default now())`.
  - RLS `to noidi_app`: SELECT (`user_id = auth.uid()`), INSERT (`user_id = auth.uid()`). Không cấp UPDATE/DELETE cho `noidi_app`.
  - RPC `public.admin_today_session_stats(p_days integer default 7)` trả `(today_sessions bigint, total_sessions bigint)`, `security definer`, kiểm `public.is_admin()`, grant execute cho `noidi_app`.
- **API / server:**
  - `POST /api/lesson-session`: kiểm Origin (`resolveAppOrigin`), kiểm phiên (`getCurrentUser`), giới hạn body ≤ 512 bytes, validate `slug` và `source` (`'today' | 'library' | 'other'`), kiểm bài `published`, dedup 30 phút theo `(user_id, lesson_id)`, trả `204`.
  - `getTodayData(user)` trong `src/features/today/data.ts`: đọc toàn bộ dữ liệu cho `/today` qua `withUser`.
  - `getAdminTodaySessionStats()` trong `src/features/admin/data.ts`: gọi `requireAdmin("/admin/dashboard")` và `public.admin_today_session_stats(7)`.
- **UI:**
  - `/today`: tiêu đề "Hôm nay", thẻ bài chính (badge "Đang học dở" / "Gợi ý cho bạn", tiêu đề, tình huống, CEFR, giọng, thời lượng, nút **Học tiếp** / **Bắt đầu** cao ≥ 52px), 2 ô tóm tắt ngang (tiến độ phút học hôm nay với thanh progress + số từ đến hạn ôn có link sang `/vocab`), khối "Hoặc chọn bài khác cùng trình độ" (tối đa 2 thẻ), khối "5 câu điểm thấp nhất tuần này" (chỉ hiện khi có dữ liệu `speech_attempt` trong 7 ngày, mỗi câu hiện điểm với badge màu + chữ + nút "Luyện lại").
  - `/admin/dashboard`: thêm ô "Phiên bắt đầu từ Hôm nay (7 ngày)" trong mục Người học (tỷ lệ %, `X / Y phiên`, trạng thái đạt ≥ 70% hoặc chưa đạt).
- **Dịch vụ ngoài, biến môi trường:** Không thêm dịch vụ ngoài hay biến môi trường mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Thứ tự ưu tiên: bài đang học dở → bài mới đúng trình độ & mục tiêu, chưa học, đổi giọng so với bài gần nhất | Hàm thuần `pickTodayLessons()` trong `src/features/today/recommend.ts` + lọc `status = 'published'` trong DAL | Unit test `recommend.test.ts` phủ đủ mọi nhánh ưu tiên + fallback |
| Mục ôn "5 câu điểm thấp nhất tuần này" khi có dữ liệu chấm | Truy vấn `speech_attempt` 7 ngày gần nhất, lấy điểm mới nhất mỗi `(lesson_id, segment_id)`, sắp tăng dần, lấy tối đa 5; ẩn khối khi rỗng | Unit test `lowest-sentences.test.ts` + DB/UI test |
| Có 2 bài thay thế cùng trình độ | `pickTodayLessons()` trả `alternatives` tối đa 2 bài cùng CEFR (loại bài chính) | Unit test `recommend.test.ts` + Playwright UI check |
| Hiện số từ đến hạn ôn và tiến độ phút học hôm nay so với mục tiêu | Đọc `vocab_item` (`due_at <= now`) và `daily_activity` theo ngày local + `profile.daily_minutes` (mặc định 15) | Unit test + DB/UI check |
| Sau story này, đăng nhập xong vào `/today` thay vì `/library` | `DEFAULT_NEXT_PATH = "/today"`, matcher `src/proxy.ts`, cập nhật `e00-us02-auth.spec.ts` | Unit test `next-path.test.ts` + E2E Playwright |
| Admin dashboard có ô "Phiên bắt đầu từ Hôm nay (7 ngày)" | `lesson_session_start` + `POST /api/lesson-session` + RPC `admin_today_session_stats(7)` + thẻ KPI trên `/admin/dashboard` | pgTAP `db/tests/`, unit test route & helper, UI check |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/lesson-session` bằng phiên của mình với `source` lạ, `slug` là bài `draft`, hoặc spam reload để bơm tỷ lệ | Reject `400` với `source` không hợp lệ, `404` với bài chưa xuất bản, dedup 30 phút cho cùng `(user_id, lesson_id)`, và kiểm Origin (`403` nếu sai Origin) | Unit test `src/app/api/lesson-session/route.test.ts` |
| Người dùng thường (không phải admin) gọi thẳng `select public.admin_today_session_stats(7)` hoặc đọc `lesson_session_start` của người khác qua role `noidi_app` | RPC ném lỗi `42501` (`forbidden`); RLS chặn đọc/ghi chéo giữa user A và user B | pgTAP test `db/tests/` |
| Tài khoản admin mở `/today` khi DB có bài `draft` hoặc `archived` | `/today` chỉ hiện bài `status = 'published'`, không rò rỉ bài nháp nhờ lọc tường minh trong SQL | Unit/DB test truy vấn `getTodayData` |
| Dữ liệu `speech_attempt` có bản ghi thuộc bài đã bị gỡ (`archived`) hoặc nhiều lần chấm cho cùng 1 câu | Loại bài không `published`; mỗi `(lesson_id, segment_id)` chỉ xuất hiện tối đa 1 lần với điểm gần nhất trong 7 ngày | Unit test `lowest-sentences.test.ts` |
| Múi giờ trong `profile` không hợp lệ hoặc `daily_minutes` null | Fallback an toàn `Asia/Ho_Chi_Minh` và `15` phút, thanh tiến độ kẹp trong `[0, 100]%` không vỡ layout | Unit test |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Đổi `DEFAULT_NEXT_PATH` sang `"/today"` làm hỏng test hiện có đang kỳ vọng `"/library"` | Rà soát mọi tham chiếu `DEFAULT_NEXT_PATH` và `"/library"` trong unit test và E2E test, cập nhật đúng chỗ |
| DB seed chỉ có 2 bài nên không đủ 1 bài chính + 2 bài thay thế | UI hiển thị linh hoạt 0, 1 hoặc 2 bài thay thế; unit test kiểm tra đầy đủ với bộ 5+ bài giả lập |
| `AppNav` thêm mục thứ 5 ("Hôm nay") bị tràn trên màn hình 375 px | Giữ `overflow-x-auto` và nhãn ngắn gọn, kiểm tra ảnh chụp Playwright ở 375 / 768 / 1280 px |

## 10. Chia bước lớn

1. Migration SQL `lesson_session_start` + RPC `admin_today_session_stats` + test pgTAP + cập nhật `src/lib/db/types.ts`.
2. Logic thuần `src/features/today/` (`recommend.ts`, `metrics.ts`) + copy `src/content/today.ts` + unit tests.
3. DAL server `src/features/today/data.ts` + route `POST /api/lesson-session` + unit tests.
4. UI trang `/today` (`src/app/(app)/today/page.tsx` + components) và kết nối điều hướng (`DEFAULT_NEXT_PATH`, `proxy.ts`, `AppNav`, `Logo`, `settings/actions.ts`, `/lesson/[slug]` & `/lesson/[slug]/learn`).
5. Admin dashboard KPI "Phiên bắt đầu từ Hôm nay (7 ngày)" (`src/features/admin/data.ts`, `src/content/admin.ts`, `src/app/admin/dashboard/page.tsx`) + unit tests.
6. Cập nhật test auth E2E, chạy kiểm tra toàn bộ (`verify.mjs`, `db:check`), kiểm tra UI bằng Playwright 375 / 768 / 1280 px.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không cần thêm mới
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
