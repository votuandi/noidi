
## Lần chạy implement — 2026-12-19

### Các bước đã xong

- **Bước 1 — Migration DB & pgTAP test** *(chưa đánh `[x]` — chưa xác minh DB, cần Docker)*:
  - Tạo `db/migrations/20261219073000_listening_test_result.sql` (bảng `public.listening_test_result`, RLS chỉ chủ nhân `select`/`insert` cho bài `published`, không `update`/`delete`, 2 RPC `SECURITY DEFINER` kiểm `public.is_admin()`: `admin_lesson_listening_stats(uuid)` và `admin_lessons_listening_overview()`).
  - Tạo `db/tests/15_listening_test_result.test.sql` (18 assertions kiểm RLS, không update/delete, cô lập user A/B, admin không SELECT trực tiếp được bảng, non-admin bị chặn gọi RPC `42501`, mỗi người tính bản ghi mới nhất, ràng buộc check > 5 câu nghe sót & thiếu toàn bộ điểm thành phần).
  - **Cần điều phối viên chạy ngoài sandbox (Docker):**
    ```bash
    npm run db:start
    npm run db:reset
    npm run db:types
    node scripts/agents/verify.mjs db
    ```
- **[x] Bước 2 — Logic thuần `src/features/tests/results.ts` + unit test**:
  - Tạo `src/features/tests/results.ts` và `src/features/tests/results.test.ts` (14/14 tests xanh).
- **[x] Bước 3 — API `POST /api/listening-result` + unit test**:
  - Tạo `src/app/api/listening-result/route.ts` và `src/app/api/listening-result/route.test.ts` (9/9 tests xanh).
- **[x] Bước 4 — Nạp kết quả bài nghe trong `getLearnLesson()`**:
  - Cập nhật `src/features/player/data.ts` đọc song song (`Promise.all`) lịch sử kết quả, 5 bài gần nhất và các phần đã nộp sau mốc tổng kết gần nhất (`pendingParts`).
- **[x] Bước 5 — UI Người học (`ListeningResultView`, `TestStep`, `ShadowingStep`, `LessonFlow`)**:
  - Cập nhật `src/content/tests.ts`, tạo `src/features/tests/components/listening-result-view.tsx`, cập nhật `src/features/tests/components/test-step.tsx`, `src/features/shadowing/components/shadowing-step.tsx`, `src/features/listening/components/lesson-flow.tsx`, `src/app/(app)/lesson/[slug]/learn/page.tsx`, `src/app/admin/lessons/[slug]/preview/page.tsx`.
- **[x] Bước 6 — Admin thống kê gộp**:
  - Cập nhật `src/content/admin.ts`, `src/features/admin/data.ts`, `src/app/admin/lessons/system/[slug]/page.tsx`, `src/features/admin/components/system-lesson-list.tsx`.

### Lệnh xác minh

- `node node_modules/vitest/vitest.mjs run src/features/tests/results.test.ts` → **ĐẠT** (14/14 tests)
- `node node_modules/vitest/vitest.mjs run src/app/api/listening-result/route.test.ts` → **ĐẠT** (9/9 tests)
- `node scripts/agents/verify.mjs` → **ĐẠT** toàn bộ:
  - `ĐẠT  lint`
  - `ĐẠT  types`
  - `ĐẠT  test`
  - `ĐẠT  schema`
  - `ĐẠT  seed`
  - `ĐẠT  skills`
  - `ĐẠT  pipeline`
  - `ĐẠT  build`
- DB migration & pgTAP (`npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db`): **chưa xác minh DB (cần Docker)**.

### Chặn

Không có chặn. Chỉ còn bước chạy migration + `db:types` + pgTAP cần Docker ở máy điều phối viên.

### Ghi chú cho reviewer

- **Ruling:** Ở `LessonFlow`, prop `shadowing` được chuyển thành tùy chọn (`shadowing?: ReactNode`) và 2 trang `learn/page.tsx` + `preview/page.tsx` bỏ truyền slot `<ShadowingStep />` cứng để `LessonFlow` truyền trực tiếp `prioritySegments={listeningResult.missedSentences}` và `audioUrl={lesson.audioUrl}` vào `ShadowingStep` — giúp câu nghe sót cập nhật ngay sau khi tổng kết (kể cả ở chế độ `preview` không reload trang) — cái giá nếu sai: rất thấp, vẫn giữ prop `shadowing` tùy chọn nếu có call site khác muốn ghi đè.
- **Ruling:** Trong `src/features/player/data.ts`, `getLearnLesson()` lấy `max(created_at)` của `test_attempt` và `summary_attempt` song song trong cùng một `Promise.all` với `listening_test_result` rồi so sánh mốc thời gian trong JS để tính `pendingParts` — giữ nguyên 2 wave DB thay vì tăng lên 3 wave — cái giá nếu sai: gần như bằng 0, chỉ cần chú ý `created_at` từ DB luôn là UTC timestamp.
- **Lưu ý bảo mật & preview:** `POST /api/listening-result` chỉ nhận đúng 2 khóa `{ slug, version }`, từ chối mọi khóa thừa như `score`; ở chế độ `preview` (`/admin/lessons/[slug]/preview`), `LessonFlow` tính kết quả ngay trong bộ nhớ client và không bao giờ gọi `/api/listening-result`.
- **Bước tiếp theo cho điều phối viên:** Chạy `npm run db:start && npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db`, sau đó kiểm tra UI bằng Playwright theo Mục 8 (Review 5).

## Kiểm tra UI (Playwright — 375 / 768 / 1280 px)

| Màn hình / Luồng | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Người học · Kết quả bài nghe (`/lesson/repeat-on-call-b1/learn`) | Đạt | Đạt | Đạt | Điểm tổng 7% đúng trọng số (bỏ qua 2 phần), lưới 4 phần, 5 nhóm lỗi, 5 câu nghe sót (`lang="en"`, nút Nghe lại ≥ 44px, Nghe khi di chuyển · Sắp có disabled), 0 tràn ngang, 0 lỗi console |
| Người học · Shadowing ưu tiên (`Sang shadowing`) | Đạt | Đạt | Đạt | Khối **Câu ưu tiên từ bài test** hiện đầu bước Shadowing với đủ 5 câu nghe sót và nút Nghe lại |
| Người học · Làm lại bài test (vòng 2) | Đạt | Đạt | Đạt | Reset sạch 4 phần, sau khi nộp vòng 2 hiển thị cả **Lần đầu** và **Cao nhất** |
| Admin · Danh sách bài (`/admin/lessons?group=system`) | Đạt | Đạt | Đạt | Hiện cột **Điểm nghe TB** (`75% (1 người)`), 0 tràn ngang |
| Admin · Chi tiết bài (`/admin/lessons/system/repeat-on-call-b1`) | Đạt | Đạt | Đạt | Section **Kết quả bài nghe (số liệu gộp)**: số người đã làm, điểm nghe trung bình, câu hay bị nghe sót nhất; không rò rỉ email/`user_id` |
| Admin · Xem trước (`/admin/lessons/repeat-on-call-b1/preview?source=db`) | Đạt | Đạt | Đạt | Banner `Chế độ làm thử — không lưu kết quả.`, 0 request `POST /api/listening-result` |

Ảnh chụp lưu tại `docs/work/E04-US05/screens/` (đã gitignore). Không có lỗi giao diện hay lỗi console nào.
