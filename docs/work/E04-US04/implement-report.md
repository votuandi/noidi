
## Báo cáo implement · E04-US04 (2026-12-18)

### Các bước đã xong

- [x] **Bước 1** — Adapter LLM đa nhà cung cấp (`src/lib/llm/types.ts`, `src/lib/llm/providers.ts`, `src/lib/llm/providers.test.ts`): hỗ trợ `anthropic`, `openai`, `gemini`, `fake` (chỉ bật khi `NOIDI_LLM_FAKE=1`), `temperature: 0`, `store: false`, Gemini gửi key qua header `x-goog-api-key`, timeout mặc định 7.5s, không gắn PII/cookie. (9/9 test xanh)
- [x] **Bước 2** — Logic thuần chấm tóm tắt, rubric & chống prompt injection (`src/features/tests/summary.ts`, `src/features/tests/summary.test.ts`): đếm từ (10–400 từ, ≤ 3000 ký tự), `sanitizeLearnerText` thoát thẻ `<learner_summary>`, `publicSummaryFrom` ẩn `keyPoints`/`sample`, tính điểm 60/20/20 (quy đổi tiếng Việt 80 → 100) ở server, `deterministicFakeGrade` và `gradeSummaryWithLlm` retry đúng 1 lần khi sai schema. (13/13 test xanh)
- [x] **Bước 3** — Bộ kiểm thử 20 bài tóm tắt mẫu & runner (`src/features/tests/summary-benchmark.json`, `summary-benchmark.ts`, `summary-benchmark.test.ts`, `scripts/summary-benchmark.mjs`): 20 bài (12 `en`, 8 `vi`, 2 prompt injection) trên 2 bài seed × 3 lần = 60 lượt chấm, `maxDiff: 0 <= 5`, `schemaErrors: 0`. (2/2 test xanh, CLI chạy xanh)
- [x] **Bước 4** — Route `POST /api/summary-grade` (`src/app/api/summary-grade/route.ts`, `route.test.ts`): kiểm Origin (403), auth (401), giới hạn body 8192B (413), <10 từ / >400 từ (400), khóa in-flight 1 lượt/người (429 `in_flight`), giới hạn 10 lượt/ngày theo timezone `profile` (429 `daily_limit`), gọi LLM ngoài transaction DB, kiểm lại quota và lưu `summary_attempt` kèm `model`, lỗi 502/503 không trừ lượt. (7/7 test xanh)
- [x] **Bước 5** — Route `POST /api/admin/summary-grade` (`src/app/api/admin/summary-grade/route.ts`, `route.test.ts`): kiểm Origin (403), auth (401), `user.isAdmin` (403), giới hạn body 32768B (413), không ghi DB và không trừ lượt. (4/4 test xanh)
- [x] **Bước 6** — UI Người học (`src/content/tests.ts`, `src/features/tests/components/summary-test.tsx`, `test-step.tsx`, `src/features/player/data.ts`, `src/features/listening/components/lesson-flow.tsx`, `src/app/(app)/lesson/[slug]/learn/page.tsx`): mở khóa tab Tóm tắt, `getLearnLesson` đọc song song `profile.timezone` và đếm `summary_attempt` hôm nay, `LessonFlow` gọi `/api/summary-grade` và gửi sự kiện `test_submitted` (`type: "summary"`, không gửi `text`).
- [x] **Bước 7** — UI Admin Làm thử & Preview (`src/content/admin.ts`, `src/features/admin/components/summary-try-panel.tsx`, `tests-editor.tsx`, `src/features/admin/data.ts`, `src/app/admin/lessons/[slug]/preview/page.tsx`): khung Làm thử trong `SummarySection` (điền bài mẫu, xem điểm + JSON rubric + sao chép JSON) và hỗ trợ tab Tóm tắt trong trang Preview.
- [x] **Bước 8** — Cập nhật `.env.example` và `docs/context/architecture.md`, xác minh toàn diện.

### Lệnh xác minh

- `node scripts/agents/verify.mjs`:
  - `ĐẠT  lint`
  - `ĐẠT  types`
  - `ĐẠT  test`
  - `ĐẠT  schema`
  - `ĐẠT  seed`
  - `ĐẠT  skills`
  - `ĐẠT  pipeline`
  - `ĐẠT  build` (lần chạy đầu dừng do cảnh báo `next upgrade` mặc định của Next.js; chạy lại `node scripts/agents/verify.mjs build` đạt `ĐẠT  build`).
- `NOIDI_LLM_FAKE=1 NOIDI_SUMMARY_PROVIDER=fake node scripts/summary-benchmark.mjs`: `passed: true`, `maxDiff: 0`, `schemaErrors: 0`, `avgScore: 52.2`.

### Chặn

Không có.

### Ghi chú cho reviewer

- **Ruling:** Dùng `createInFlightCoordinator(1)` với `cacheKey = randomUUID()` trong `src/app/api/summary-grade/route.ts` — vì `createInFlightCoordinator` chia sẻ kết quả khi trùng `cacheKey`, còn chấm tóm tắt cần chặn yêu cầu song song thứ 2 của cùng người học bằng `429 in_flight` thay vì gộp chung promise — cái giá nếu sai: 2 request cùng `userId` gửi đồng thời với cùng `cacheKey` sẽ trả cùng kết quả thay vì 429.
- **Ruling:** Dùng đường dẫn tương đối (`../../lib/llm/providers`) trong `src/features/tests/summary.ts` và các route test — vì cấu hình Vitest hiện tại chạy trực tiếp không có alias resolver cho `@/` trên các module thuần chưa mock — cái giá nếu sai: Vitest báo không tìm thấy package `@/lib/llm/providers`.
- **Ruling:** Dùng `vite` (`createServer` + `ssrLoadModule`) trong `scripts/summary-benchmark.mjs` — tận dụng gói `vite` có sẵn qua `vitest` (không cài thêm `tsx`) để chạy trực tiếp `summary-benchmark.ts` theo `process.env` thực tế — cái giá nếu sai: nếu sau này bỏ `vitest`/`vite` khỏi `devDependencies`, cần cập nhật lại loader trong script này.


## Kiểm tra UI

- **Môi trường:** `http://localhost:8050` (`NOIDI_LLM_FAKE=1 NOIDI_SUMMARY_PROVIDER=fake NOIDI_ADMIN_PIPELINE=1`), Chromium headless qua Playwright (`noidi_playwright` MCP báo thiếu `/opt/google/chrome/chrome`, nên chạy trực tiếp `playwright` có sẵn trong `node_modules` dùng Chromium cache).
- **Ảnh chụp màn hình:** `docs/work/E04-US04/screens/` (10 ảnh ở 375 / 768 / 1280 px).

### Bảng kiểm tra màn hình × độ rộng

| Màn hình / Trạng thái | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Người học — Tab Tóm tắt mặc định (`/lesson/standup-delay-b1/learn`) | Đạt (`learner-summary-default-375.png`) | Đạt (`learner-summary-default-768.png`) | Đạt (`learner-summary-default-1280.png`) | Không tràn ngang (`scrollWidth === innerWidth`), mọi nút chạm ≥ 44 px, chữ tiếng Việt khớp spec (`testsCopy.summary*`), hiển thị đúng `Còn 10/10 lượt chấm hôm nay`. |
| Người học — Nhập 5 từ → bấm Nộp | Đạt (`learner-summary-short-375.png`) | — | Đạt | Hiện `StateNotice tone="error"` (`role="alert"`) hướng dẫn viết thêm, **không** gọi `POST /api/summary-grade`, số lượt còn lại giữ nguyên `10/10`. |
| Người học — Nhập ≥ 10 từ → bấm Nộp & mở bài mẫu | Đạt (`learner-summary-result-375.png`) | Đạt (`learner-summary-result-768.png`) | Đạt (`learner-summary-result-1280.png`) | `POST /api/summary-grade` trả `200`; hiển thị điểm tổng (`71.3 / 100`), 3 thẻ phân rã điểm (3 cột trên 768/1280, xếp dọc 375), từng ý chính có badge icon + nhãn (`Đủ` / `Thiếu`), nhận xét tiếng Việt, bản sửa nhẹ, mở/đóng bài mẫu đúng `aria-expanded`, lượt còn lại giảm còn `9/10`. |
| Admin Preview — Tab Tóm tắt (`/admin/lessons/standup-delay-b1/preview`) | Đạt (`admin-preview-summary-375.png`) | Đạt (`admin-preview-summary-768.png`) | Đạt (`admin-preview-summary-1280.png`) | Có banner chế độ xem trước (`Chế độ làm thử — không lưu kết quả.`), không hiện bộ đếm lượt, gọi `POST /api/admin/summary-grade` trả `200`, hiển thị đủ kết quả. |
| Admin Tests — Khung Làm thử (`/admin/lessons/<slug>/tests`) | Chưa có dữ liệu local | Chưa có dữ liệu local | Chưa có dữ liệu local | Chưa có bài local nào trong `content/lessons/*` có `tests.json` (`standup-delay-b1` chỉ nằm trong DB). Đã kiểm tra mã nguồn `summary-try-panel.tsx` và API `/api/admin/summary-grade` qua Preview. |

### Lỗi console & mạng

- **Trong phiên chạy chuẩn (sau khi login & hoàn thành luồng):** `0` lỗi console, `0` pageerror, `0` request thất bại (`POST /api/summary-grade` → `200`, `POST /api/admin/summary-grade` → `200`).
- **Cảnh báo server quan sát được ở lần chạy cold đầu tiên:** `(node) DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0` (do `Promise.all` gọi nhiều query song song trên cùng 1 `pg.Client` trong `withUser`).

### Đối chiếu `web-design-guidelines` & Design System (`summary-test.tsx`, `summary-try-panel.tsx`)

- **Critical:** 0
- **Major:** 0
- **Minor:** 4
  1. `src/features/tests/components/summary-test.tsx:217`, `src/features/admin/components/summary-try-panel.tsx:186`: `<textarea>` đặt `focus:outline-none` làm mất viền focus `3px tangerine` toàn cục trong `docs/context/design-system.md` (chỉ còn `focus:border-azure`).
  2. `src/features/tests/components/summary-test.tsx:223-226, 279-312, 331`, `src/features/admin/components/summary-try-panel.tsx:189, 215-217, 231`: số điểm và bộ đếm từ chưa có `tabular-nums` (dễ rung nhẹ chiều rộng khi gõ/cập nhật số).
  3. `src/features/tests/components/summary-test.tsx:166-196`, `src/features/admin/components/summary-try-panel.tsx:123-153`: nhóm chọn ngôn ngữ dùng `role="radiogroup"` / `role="radio"` nhưng chưa hỗ trợ phím mũi tên (`ArrowLeft`/`ArrowRight`) theo ARIA radiogroup pattern.
  4. `pg` deprecation warning ở server khi chạy song song query trên cùng 1 `pg.Client` trong `withUser` (`getLearnLesson`).
