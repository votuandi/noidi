---
id: E04-US06
status: approved
updated: 2026-12-18
---

# Plan · E04-US06 · Admin: cài đặt AI và bộ kiểm thử chấm tóm tắt

## 1. Hiểu story

Admin muốn có một trang **Cài đặt AI** (`/admin/settings/ai`, gắn ở menu trái) để cấu hình nhà cung cấp và model AI mặc định cho hai việc: **Sinh nội dung** (nhà cung cấp, model, mức effort mặc định cho tab Kịch bản và các bước LLM trong pipeline, vẫn cho đổi từng lượt) và **Chấm tóm tắt** (nhà cung cấp và model dùng khi chấm bài người học). Trước khi đổi model chấm tóm tắt, admin chạy bộ kiểm thử 20 bài tóm tắt mẫu × 3 lần ngay trên giao diện (chạy nền, lưu kết quả kèm model) để xem điểm trung bình, độ chênh lớn nhất, thời gian p95 và số lần sai schema; chỉ khi đạt ngưỡng (chênh ≤ 5 điểm và 0 lỗi schema) mới bật nút **Dùng model này**, ghi lịch sử thay đổi (ai, khi nào, từ model nào sang model nào). Trang cũng hiển thị ô thống kê 7 ngày (số lần chấm, thời gian p95, tỷ lệ lỗi) hoàn toàn không chứa nội dung bài viết của người học; lần nộp tóm tắt tiếp theo của người học sẽ chấm bằng model mới và ghi vào `summary_attempt.model`.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/features/admin/nav.ts` & `src/content/admin.ts` | Menu trái có `Tổng quan` (`/admin/dashboard`) và `Bài học` (`/admin/lessons`) | Thêm mục `Cài đặt AI` (`/admin/settings/ai`, icon `SlidersHorizontal`) và copy tiếng Việt |
| `src/lib/llm/providers.ts` & `src/lib/llm/types.ts` | `DEFAULT_SUMMARY_MODELS`, `resolveSummaryLlmConfig(env)`, `completeJson(req, opts)` hỗ trợ `anthropic`, `openai`, `gemini`, `fake` (`NOIDI_LLM_FAKE=1`) | Thêm `listAvailableAiProviders(env)` (chỉ trả provider có khóa, không lộ khóa) và nhận override `provider`/`model` từ DB |
| `src/features/tests/summary.ts` | `gradeSummaryWithLlm()` gọi `completeJson` theo env | Cho truyền `provider` / `model` tường minh và trả thêm mã lỗi chi tiết (`schema_error` / `timeout` / `upstream_error` / `unavailable`) + `latencyMs` để ghi log thống kê |
| `src/features/tests/summary-benchmark.ts` & `summary-benchmark.json` | 20 bài tóm tắt mẫu × 3 lần, hàm `runSummaryBenchmark()` tính `maxDiff`, `avgScore`, `p95LatencyMs`, `schemaErrors`, `passed` | Mở rộng nhận `provider`, `model`, `concurrency`, `onCaseDone` callback để chạy nền và cập nhật tiến độ vào DB |
| `src/app/api/summary-grade/route.ts` & `src/app/api/admin/summary-grade/route.ts` | Chấm tóm tắt cho người học và Admin Làm thử | Đọc model chấm tóm tắt hiện hành từ DB (fallback env khi bảng trống); `POST /api/summary-grade` ghi 1 dòng thống kê không chứa nội dung vào `summary_grade_log` |
| `src/features/admin/data.ts` & `src/features/admin/pipeline/run.ts` | `getPipelineContext()`, `getCaptionsTab()`, `getTestsTab()` trả `PipelineOptions` (`defaultProvider`, `defaultEffort`, `providers[].defaultModel`) | Phủ cấu hình mặc định "Sinh nội dung" từ DB lên `PipelineOptions` để tab Kịch bản / Chú thích / Bài test tự nhận mặc định mới nhưng vẫn cho đổi từng lượt |
| `db/migrations/` & `db/tests/` | 7 migration + 14 file pgTAP; có sẵn `public.is_admin()`, `public.summary_attempt`, role `noidi_app` | Thêm migration tạo 4 bảng mới (`ai_setting`, `ai_setting_event`, `summary_benchmark_run`, `summary_grade_log`) kèm RLS chỉ admin + pgTAP test + `npm run db:types` |

## 3. Câu hỏi và quyết định

*(Người dùng yêu cầu tự thực hiện theo đề xuất của agent mà không cần vòng hỏi đáp.)*

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Cấu trúc bảng DB cho cài đặt AI, lịch sử đổi model, kết quả benchmark và thống kê 7 ngày? | Tách 4 bảng chuẩn hóa trong `public` (bật RLS `is_admin()`): (a) `ai_setting` (singleton `id = 1`, có sẵn chỗ mở rộng cho E06-US01/US02 sau này), (b) `ai_setting_event` (append-only, ghi ai, khi nào, từ provider/model nào sang provider/model nào, gắn `benchmark_run_id`), (c) `summary_benchmark_run` (lưu trạng thái `running/completed/failed`, tiến độ `completed_cases/total_cases`, chỉ số tổng hợp và `results` JSONB từng bài), (d) `summary_grade_log` (chỉ lưu `provider`, `model`, `status`, `latency_ms`, `attempts`, `created_at` — hoàn toàn không có `user_id` hay nội dung bài viết) | Đề xuất (chuẩn hóa, sẵn sàng cho E06-US01/US02, bảo vệ quyền riêng tư bằng schema) |
| 2 | Cách chạy nền bộ kiểm thử 20 bài × 3 lần trên Next.js 16.4 (hoạt động cả local và Vercel)? | Route `POST /api/admin/ai-settings/benchmark` tạo dòng `summary_benchmark_run` (`status = 'running'`), dùng `after()` của `next/server` để chạy nền với concurrency giới hạn (4 bài song song), cập nhật `completed_cases` sau mỗi bài và trả `202 Accepted` ngay; UI polling `GET /api/admin/ai-settings/benchmark?runId=...` mỗi 1,5 giây. Nếu có lượt `running` cũ hơn 10 phút thì tự đánh dấu `failed` để tránh kẹt vĩnh viễn | Đề xuất (tương thích Next.js 16.4 & Vercel serverless, không cần worker ngoài) |
| 3 | Điều kiện mở khóa nút **Dùng model này** và bảo vệ phía server? | Nút chỉ mở khi lượt benchmark mới nhất của đúng cặp `(provider, model)` đang chọn đã `completed` và `passed = true` (`max_diff <= 5` và `schema_errors = 0`). Server action/route `activateSummaryModel` kiểm tra lại trực tiếp trong DB rằng `benchmarkRunId` khớp `(provider, model)` và `passed = true`, đồng thời `provider` có khóa trong môi trường hiện tại — không tin trạng thái nút từ client | Đề xuất (chống bypass bằng gọi API trực tiếp) |
| 4 | Người học không phải admin đọc model chấm tóm tắt hiện hành từ `ai_setting` bằng cách nào khi bảng bị khóa RLS chỉ admin? | `ai_setting` giữ nguyên RLS nghiêm ngặt chỉ `is_admin()` cho `noidi_app` (đạt AC & test pgTAP). Route `POST /api/summary-grade` (chạy server) dùng helper server-only `getActiveSummaryLlmConfig()` đọc đúng 2 cột `summary_provider`, `summary_model` qua `system()` (fallback env khi bảng trống hoặc provider đã lưu thiếu khóa), không bao giờ trả khóa hay cấu hình nội bộ về client | Đề xuất (khớp kiến trúc `withUser`/`system` ở `architecture.md`) |
| 5 | Tab Kịch bản (và Chú thích / Bài test) nhận cài đặt "Sinh nội dung" mặc định như thế nào? | Helper `applyContentAiDefaults(options, settings)` phủ `content_provider`, `content_model`, `content_effort` từ DB lên `PipelineOptions` trong `getPipelineContext()`, `getCaptionsTab()`, `getTestsTab()` khi provider đó có khóa. Các form `ScriptRunPanel`, `CaptionsRunPanel`, `TestsRunPanel` vẫn giữ dropdown chọn provider/model/effort từng lượt như hiện có | Đề xuất (không phá luồng hiện tại, áp dụng đồng nhất mọi bước LLM) |

## 4. Phạm vi

**Trong phạm vi:**

- Migration SQL (`db/migrations/<ts>_ai_settings.sql`) tạo 4 bảng: `public.ai_setting`, `public.ai_setting_event`, `public.summary_benchmark_run`, `public.summary_grade_log`, kèm RLS chỉ admin, GRANT cho `noidi_app`, pgTAP test (`db/tests/14_ai_settings.test.sql`), và sinh lại `src/lib/db/types.ts`.
- Tầng server LLM & DAL (`src/lib/llm/providers.ts`, `src/features/admin/ai-settings.ts`):
  - `listAvailableAiProviders(env)`: chỉ trả nhà cung cấp có khóa ở môi trường đang chạy (và `fake` chỉ khi `NOIDI_LLM_FAKE=1`), không bao giờ trả giá trị khóa.
  - `getActiveSummaryLlmConfig(env)` / `getActiveContentAiDefaults()`: đọc từ `ai_setting`, fallback về env/mặc định khi bảng trống.
  - `getAiSettingsPageData()`: lấy cài đặt hiện hành, danh sách nhà cung cấp có khóa, lịch sử chạy benchmark gần đây, lịch sử đổi model chấm, và thống kê 7 ngày (`totalGrades`, `p95LatencyMs`, `errorRatePct`, `errorCount`, không có nội dung người học).
- Tích hợp đọc cấu hình mới:
  - `POST /api/summary-grade` & `POST /api/admin/summary-grade`: chấm bằng model từ `getActiveSummaryLlmConfig()`; `POST /api/summary-grade` ghi 1 dòng metric vào `summary_grade_log` (không chứa nội dung bài viết).
  - `getPipelineContext()`, `getCaptionsTab()`, `getTestsTab()`: phủ cài đặt **Sinh nội dung** từ DB lên `PipelineOptions`.
- API & Server Actions cho `/admin/settings/ai`:
  - Server Action `saveContentAiSettings`: lưu `content_provider`, `content_model`, `content_effort` (kiểm `requireAdmin`, provider có khóa, `MODEL_PATTERN`, `EFFORTS`), ghi `ai_setting_event` (`kind = 'content_default'`).
  - `POST /api/admin/ai-settings/benchmark` & `GET /api/admin/ai-settings/benchmark`: khởi chạy nền bộ 20 bài × 3 lần qua `after()` và lấy tiến độ/kết quả.
  - Server Action `activateSummaryModel`: kiểm `requireAdmin`, xác minh `benchmarkRunId` đạt ngưỡng (`max_diff <= 5`, `schema_errors = 0`) cho đúng `(provider, model)`, lưu `ai_setting` và ghi `ai_setting_event` (`kind = 'summary_model'`).
- UI `/admin/settings/ai` + mục menu trái **Cài đặt AI**:
  - Khối **Thống kê 7 ngày**: 3 thẻ số (Số lần chấm, Thời gian p95, Tỷ lệ lỗi) kèm chú thích không lưu nội dung người học.
  - Khối **Sinh nội dung**: chọn nhà cung cấp (chỉ nhà cung cấp có khóa), nhập/chọn model, chọn effort, nút **Lưu mặc định**.
  - Khối **Chấm tóm tắt**: hiển thị model đang dùng, chọn nhà cung cấp & model mới, nút **Chạy bộ kiểm thử** (hiện tiến độ nền `X/20 bài`), thẻ tóm tắt kết quả (Điểm TB, Chênh lệch lớn nhất, Thời gian p95, Sai schema), nút **Dùng model này** (khóa kèm lý do cụ thể nếu chưa chạy / đang chạy / không đạt), bảng chi tiết 20 bài × 3 lần.
  - Khối **Lịch sử đổi model & Lịch sử kiểm thử**: bảng lịch sử đổi model (ai, khi nào, từ → sang) và danh sách các lần chạy benchmark trước đó (bấm xem lại bảng 20 bài).
- Unit test, pgTAP test, kiểm tra UI Playwright (375 / 768 / 1280 px) và cập nhật `docs/context/architecture.md`.

**Ngoài phạm vi:**

- Phần **Chấm phát âm** (nhà cung cấp, giới hạn giây/ngày, ngưỡng màu theo CEFR) trên `/admin/settings/ai` — thuộc **E06-US01** và **E06-US02**.
- Lưu hoặc nhập khóa API trên giao diện web (khóa luôn cấu hình qua biến môi trường server).
- Tùy chỉnh nội dung 20 bài mẫu ngay trên UI (20 bài cố định trong `src/features/tests/summary-benchmark.json`).
- Hủy (cancel) giữa chừng một lượt benchmark đang chạy (tự hết hạn sau 10 phút nếu treo).

**Anti-goal:** Để lộ giá trị API key ra client/HTML/API/log, hoặc cho phép người dùng thường đọc/đổi cài đặt AI, hoặc cho phép bật model chấm tóm tắt mới mà không có lượt benchmark đạt chuẩn (≤ 5 điểm chênh, 0 lỗi schema), hoặc để thống kê 7 ngày chứa nội dung bài viết của người học.

## 5. Giải pháp

Mở rộng tầng LLM (`src/lib/llm/providers.ts`) với danh mục nhà cung cấp có khóa ở môi trường đang chạy (`listAvailableAiProviders`) — chỉ kiểm tra khóa không rỗng và không bao giờ trả chuỗi khóa ra ngoài. Bổ sung 4 bảng Postgres trong một migration duy nhất, tất cả đều bật RLS chỉ cho `is_admin()` đọc/ghi qua `noidi_app`.

Khi người học nộp bài ở `POST /api/summary-grade`, server đọc `summary_provider`/`summary_model` hiện hành qua `getActiveSummaryLlmConfig()` (dùng `system()` chỉ đọc đúng 2 cột, fallback env nếu bảng trống) và truyền vào `gradeSummaryWithLlm()`. Sau mỗi lần gọi LLM (thành công hoặc lỗi), server ghi 1 dòng nhẹ vào `summary_grade_log` (chỉ có `provider`, `model`, `status`, `latency_ms`, `attempts`, `created_at` — không có `user_id` hay `text`) để phục vụ ô thống kê 7 ngày.

Trên `/admin/settings/ai`, admin có thể lưu cấu hình **Sinh nội dung** ngay lập tức (áp dụng làm mặc định cho tab Kịch bản, Chú thích, Bài test). Với **Chấm tóm tắt**, bấm **Chạy bộ kiểm thử** sẽ tạo bản ghi `summary_benchmark_run` và dùng `after()` của Next.js 16.4 chạy nền 20 bài × 3 lần (concurrency = 4) với đúng `(provider, model)` admin chọn, cập nhật `completed_cases` theo tiến độ để giao diện polling mượt mà. Chỉ khi lượt chạy hoàn tất và đạt `max_diff <= 5` & `schema_errors = 0`, nút **Dùng model này** mới mở khóa; server kiểm tra lại điều kiện này từ DB trước khi cập nhật `ai_setting` và ghi `ai_setting_event`.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Chạy 20 bài × 3 lần đồng bộ trong một HTTP request | 60 lời gọi LLM thật mất 20–90 giây, dễ bị timeout trình duyệt/proxy và không hiển thị được tiến độ; dùng `after()` + polling đáp ứng đúng AC "chạy nền" |
| Lưu cài đặt AI vào file JSON cục bộ (như `.pipeline/`) | Không hoạt động trên Vercel production/staging (filesystem chỉ đọc); AC yêu cầu lưu trong DB kèm RLS |
| Tính thống kê 7 ngày trực tiếp từ `summary_attempt` | `summary_attempt` không lưu `latency_ms` và không ghi nhận các lần AI lỗi (vì lỗi không trừ lượt), nên không tính được p95 và tỷ lệ lỗi |
| Lưu API key trong DB để admin nhập trên web | Rủi ro bảo mật lớn và trái AC "Chỉ hiện nhà cung cấp có khóa ở môi trường đang chạy; không bao giờ hiện hay gửi giá trị khóa" |

## 6. Thiết kế mức khái niệm

- **Dữ liệu (`db/migrations/20261218213000_ai_settings.sql`):**
  - `public.ai_setting`: `id int primary key default 1 check (id = 1)`, `content_provider text not null`, `content_model text not null`, `content_effort text not null`, `summary_provider text not null`, `summary_model text not null`, `updated_by uuid references auth.users(id) on delete set null`, `updated_at timestamptz not null default now()`.
  - `public.summary_benchmark_run`: `id uuid primary key default gen_random_uuid()`, `actor_id uuid references auth.users(id) on delete set null`, `provider text not null`, `model text not null`, `status text not null check (status in ('running','completed','failed'))`, `total_cases int not null`, `completed_cases int not null default 0`, `runs_per_case int not null default 3`, `avg_score numeric(5,2)`, `max_diff numeric(5,2)`, `p95_latency_ms int`, `schema_errors int not null default 0`, `passed boolean not null default false`, `results jsonb`, `error_message text`, `started_at timestamptz not null default now()`, `finished_at timestamptz`.
  - `public.ai_setting_event`: `id uuid primary key default gen_random_uuid()`, `actor_id uuid references auth.users(id) on delete set null`, `kind text not null check (kind in ('summary_model','content_default'))`, `from_provider text`, `from_model text`, `to_provider text not null`, `to_model text not null`, `benchmark_run_id uuid references public.summary_benchmark_run(id) on delete set null`, `created_at timestamptz not null default now()`.
  - `public.summary_grade_log`: `id uuid primary key default gen_random_uuid()`, `provider text not null`, `model text not null`, `status text not null check (status in ('ok','schema_error','timeout','upstream_error','unavailable'))`, `latency_ms int not null check (latency_ms >= 0)`, `attempts smallint not null default 1`, `created_at timestamptz not null default now()`.
- **API / server:**
  - `POST /api/admin/ai-settings/benchmark`: kiểm Origin, `getCurrentUser()` + `isAdmin`, validate `provider` có khóa + `MODEL_PATTERN`, chặn chạy trùng (409), insert `summary_benchmark_run`, gọi `after()` chạy `runSummaryBenchmark`, trả `202 { run }`.
  - `GET /api/admin/ai-settings/benchmark?runId=<uuid>`: kiểm `getCurrentUser()` + `isAdmin`, trả `{ run }` (hoặc danh sách gần đây nếu không truyền `runId`).
  - Server Actions (`src/app/admin/settings/ai/actions.ts`): `saveContentAiSettingsAction`, `activateSummaryModelAction` (cả hai gọi `requireAdmin`, kiểm dữ liệu & benchmark pass từ DB, dùng `withUser`).
  - `POST /api/summary-grade` & `POST /api/admin/summary-grade`: đọc model từ `getActiveSummaryLlmConfig()`, ghi `summary_grade_log` cho lượt người học.
- **UI (`/admin/settings/ai`):**
  - Menu trái thêm **Cài đặt AI** (`SlidersHorizontal`).
  - Trang dùng `AdminPage` breadcrumb `Quản trị / Cài đặt AI`, tiêu đề `Cài đặt AI`.
  - 4 khối rõ ràng: (1) Ô thống kê 7 ngày (3 chỉ số, không có nội dung người học), (2) Sinh nội dung (provider, model, effort + Lưu mặc định), (3) Chấm tóm tắt (model đang dùng, chọn provider + model, nút Chạy bộ kiểm thử + thanh tiến độ nền, thẻ tóm tắt kết quả, nút Dùng model này khóa kèm lý do khi chưa đạt, bảng 20 bài × 3 lần), (4) Lịch sử đổi model chấm & Lịch sử các lần chạy kiểm thử.
- **Dịch vụ ngoài, biến môi trường:**
  - Không thêm biến môi trường hay thư viện mới. Tái sử dụng `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `NOIDI_LLM_FAKE`, `NOIDI_SUMMARY_PROVIDER`, `NOIDI_SUMMARY_MODEL`, `NOIDI_LLM_PROVIDER`, `NOIDI_LLM_MODEL`, `NOIDI_LLM_EFFORT`.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Cài đặt lưu trong DB, chỉ admin đọc/ghi (RLS hoặc kiểm tra server); có giá trị mặc định khi bảng trống | Bảng `public.ai_setting` bật RLS `is_admin()`; `getActiveSummaryLlmConfig()` & `getActiveContentAiDefaults()` fallback về env/mặc định khi bảng trống | pgTAP `14_ai_settings.test.sql` (user thường không đọc/ghi được; admin đọc/ghi được) + unit test fallback bảng trống |
| Chỉ hiện nhà cung cấp có khóa ở môi trường đang chạy; không bao giờ hiện hay gửi giá trị khóa | `listAvailableAiProviders(env)` lọc theo khóa không rỗng và không trả trường `apiKey`; Server Action & API chỉ chấp nhận provider trong danh sách này | Unit test `providers.test.ts` & `ai-settings.test.ts` kiểm đầu ra không chứa chuỗi key và lọc đúng theo env |
| Bộ kiểm thử dùng 20 bài tóm tắt mẫu trong repo, chạy nền, lưu kết quả từng lần chạy kèm model | `POST /api/admin/ai-settings/benchmark` tạo dòng `summary_benchmark_run`, chạy nền bằng `after()` qua `runSummaryBenchmark`, lưu `provider`, `model`, `avg_score`, `max_diff`, `p95_latency_ms`, `schema_errors`, `passed`, `results` | Unit test route benchmark (mock `after()` + `fake` provider) kiểm lưu đủ 20 bài × 3 lần kèm model + kiểm tra UI Playwright |
| Đổi model chấm ghi lịch sử (ai, khi nào, từ model nào sang model nào) | `activateSummaryModelAction` kiểm `benchmarkRunId` đạt ngưỡng trong DB, upsert `ai_setting` và insert `ai_setting_event` trong cùng transaction `withUser` | Unit test `actions.test.ts` (từ chối khi chưa pass, ghi đủ `actor_id`, `from_*`, `to_*`, `benchmark_run_id` khi pass) + pgTAP test RLS |
| Thống kê không chứa nội dung người học viết | Bảng `summary_grade_log` không có cột `text`/`feedback`/`user_id`; truy vấn chỉ trả 4 số tổng hợp trong 7 ngày | Unit test `ai-settings.test.ts` kiểm shape thống kê & `summary-grade/route.test.ts` kiểm payload ghi log không chứa `text` |
| Người học nộp tóm tắt tiếp theo thì `summary_attempt.model` ghi model mới | `POST /api/summary-grade` gọi `getActiveSummaryLlmConfig()` rồi truyền `provider`/`model` vào `gradeSummaryWithLlm()`, lưu `graded.model` vào `summary_attempt.model` | Unit test `summary-grade/route.test.ts` (khi DB có model mới thì gọi đúng model và lưu vào `summary_attempt.model`) |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Người dùng thường (có phiên hợp lệ + khóa công khai) tự gọi thẳng `POST /api/admin/ai-settings/benchmark`, `GET /api/admin/ai-settings/benchmark`, hoặc Server Action đổi model | Trả 403 / redirect không cho truy cập; RLS chặn ở tầng DB nên không đọc/ghi được bất kỳ bảng `ai_setting*` / `summary_benchmark_run` / `summary_grade_log` nào | Unit test route & action (non-admin → 403) + pgTAP test với role `noidi_app` + user thường |
| Admin cố tình gọi thẳng `activateSummaryModelAction` với `benchmarkRunId` không tồn tại, đang `running`, `failed`, hoặc thuộc model khác | Server từ chối rõ ràng, không đổi `ai_setting` và không ghi `ai_setting_event` | Unit test `actions.test.ts` cho từng nhánh không hợp lệ |
| Giá trị API key (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) vô tình lọt vào response JSON, `error_message` của benchmark, hoặc props RSC gửi xuống client | `listAvailableAiProviders()` không chứa key; `error_message` chỉ lưu mã/thông báo tiếng Việt đã chuẩn hóa, không lưu raw error stack/header | Unit test kiểm `JSON.stringify(response)` không chứa giá trị env key giả lập |
| Thiếu toàn bộ biến môi trường khóa LLM (và `NOIDI_LLM_FAKE` không bằng `1`) | Danh sách provider rỗng (cổng đóng), nút chạy benchmark và nút lưu bị khóa kèm thông báo cấu hình môi trường; `fake` không bao giờ xuất hiện khi `NOIDI_LLM_FAKE !== "1"` | Unit test `providers.test.ts` + test UI với env trống |
| Lượt benchmark đang chạy bị chết giữa chừng (process restart / timeout) | Bản ghi `running` quá 10 phút được coi là hết hạn (tự chuyển `failed`) để admin không bị kẹt vĩnh viễn ở trạng thái 409 | Unit test stale-run recovery trong `benchmark/route.test.ts` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Trên Vercel Hobby, `after()` có giới hạn thời gian thực thi (60s) cho 60 lời gọi LLM thật | Chạy concurrency 4 bài song song (20 bài × 3 lần → ~15 đợt thay vì 60 tuần tự), giảm tổng thời gian xuống ~15–25s với model nhanh (`gemini-2.5-flash`, `gpt-4.1-mini`, `claude-sonnet-4-5`) |
| `summary_attempt` đã có dữ liệu cũ trước khi có `summary_grade_log` | Ô thống kê 7 ngày hiển thị `0` gọn gàng khi chưa có log mới và có ghi chú rõ nguồn đo từ thời điểm bật log |
| Migration mới yêu cầu chạy `npm run db:reset`, `npm run db:test`, `npm run db:types` | Chạy đầy đủ `npm run db:check` trên Docker Postgres local và commit `src/lib/db/types.ts` cùng PR |

## 10. Chia bước lớn

1. **Migration DB & pgTAP & types:** Tạo `db/migrations/20261218213000_ai_settings.sql`, `db/tests/14_ai_settings.test.sql`, chạy `db:reset`, `db:test`, `db:types`.
2. **Tầng LLM & Benchmark & DAL:** Cập nhật `src/lib/llm/providers.ts`, `src/features/tests/summary.ts`, `src/features/tests/summary-benchmark.ts`; tạo `src/features/admin/ai-settings.ts` (đọc/ghi cài đặt, thống kê 7 ngày, lịch sử, overlay `PipelineOptions`) kèm unit test.
3. **Tích hợp chấm tóm tắt & pipeline:** Cập nhật `POST /api/summary-grade`, `POST /api/admin/summary-grade`, `src/features/admin/data.ts` để dùng cài đặt từ DB và ghi `summary_grade_log`.
4. **API Benchmark & Server Actions:** Tạo `src/app/api/admin/ai-settings/benchmark/route.ts` (`POST`/`GET` dùng `after()`) và `src/app/admin/settings/ai/actions.ts` kèm unit test.
5. **UI `/admin/settings/ai` & Menu trái:** Cập nhật `src/features/admin/nav.ts`, `src/content/admin.ts`; tạo `src/app/admin/settings/ai/page.tsx` và các component giao diện theo `design-system.md` + `apple-design`.
6. **Xác minh & Kiểm tra UI:** Chạy `verify.mjs`, `npm run db:check`, kiểm tra UI bằng Playwright (375 / 768 / 1280 px) với `NOIDI_LLM_FAKE=1`, tạo PR và review.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
