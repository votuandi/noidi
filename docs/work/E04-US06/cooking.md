---
id: E04-US06
status: implemented
implementer: antigravity
updated: 2026-12-18
pr: https://github.com/votuandi/noidi/pull/33
---

# Cooking · E04-US06 · Admin: cài đặt AI và bộ kiểm thử chấm tóm tắt

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration DB + pgTAP + sinh lại `src/lib/db/types.ts` cho 4 bảng: `public.ai_setting`, `public.summary_benchmark_run`, `public.ai_setting_event`, `public.summary_grade_log` (RLS chỉ `is_admin()`).
- Mở rộng `src/lib/llm/providers.ts` (`listAvailableAiProviders`, `DEFAULT_CONTENT_MODELS`, `SUGGESTED_*_MODELS`), `src/features/tests/summary.ts` (nhận `provider`/`model` override, trả `errorKind` + `latencyMs`), `src/features/tests/summary-benchmark.ts` (nhận `provider`, `model`, `concurrency`, `onCaseDone`).
- DAL `src/features/admin/ai-settings.ts` (đọc/ghi cài đặt, thống kê 7 ngày không có nội dung người học, lịch sử đổi model, lịch sử benchmark, `applyContentAiDefaults`).
- Tích hợp đọc model từ DB trong `POST /api/summary-grade` (kèm ghi `summary_grade_log`), `POST /api/admin/summary-grade`, và `getPipelineContext`/`getCaptionsTab`/`getTestsTab` trong `src/features/admin/data.ts`.
- API chạy nền benchmark `POST/GET /api/admin/ai-settings/benchmark` dùng `after()` của `next/server`, và Server Actions `src/app/admin/settings/ai/actions.ts`.
- Mục menu trái **Cài đặt AI** (`/admin/settings/ai`) và giao diện trang Cài đặt AI.
- Unit tests + pgTAP tests + cập nhật `docs/context/architecture.md`.

**Không làm:**
- Không thêm thư viện npm mới, không thêm biến môi trường mới.
- Không thêm phần **Chấm phát âm** (E06-US01/US02).
- Không nhập/lưu API key trên UI, không chỉnh sửa 20 bài mẫu trên UI.

## 2. Chuẩn bị

Không có gói npm hay biến môi trường mới. Tái sử dụng `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `NOIDI_LLM_FAKE`, `NOIDI_SUMMARY_PROVIDER`, `NOIDI_SUMMARY_MODEL`, `NOIDI_LLM_PROVIDER`, `NOIDI_LLM_MODEL`, `NOIDI_LLM_EFFORT`.

### Sự thật đã kiểm

- `after()` từ `next/server` hỗ trợ Route Handlers trong Next.js 16.4 (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md:1-12`).
- `src/features/admin/pipeline/run.ts:6-8`: `MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/`, `EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const`.
- `src/lib/auth/session.ts:24-30`: `requireAdmin(nextPath)` redirect nếu chưa đăng nhập hoặc không phải admin; trả `CurrentUser` (`{ id, email, isAdmin }`).
- `src/lib/db/pool.ts`: `withUser(user, fn)` chạy transaction với `role noidi_app` + `app.user_id`; `system(fn)` chạy quyền owner.
- Bước cần Docker (`npm run db:reset`, `npm run db:types`, `npm run db:test`): người implement viết SQL + pgTAP, điều phối viên chạy `npm run db:check` ở mục 9 nếu môi trường không có Docker.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261218213000_ai_settings.sql` | tạo | 4 bảng AI settings, benchmark, lịch sử, log 7 ngày + RLS + GRANT | 1 |
| `db/tests/14_ai_settings.test.sql` | tạo | Test pgTAP RLS & schema (không có cột text/user_id ở log) | 1 |
| `src/lib/db/types.ts` | sửa | Sinh tự động qua `npm run db:types` sau migration | 1 |
| `src/lib/llm/providers.ts` & `providers.test.ts` | sửa | `listAvailableAiProviders()`, `DEFAULT_CONTENT_MODELS`, gợi ý model | 2 |
| `src/features/tests/summary.ts` & `summary.test.ts` | sửa | Nhận `provider`/`model`, trả `errorKind` + `latencyMs` khi lỗi | 2 |
| `src/features/tests/summary-benchmark.ts` & `summary-benchmark.test.ts` | sửa | Nhận `provider`, `model`, `concurrency`, `onCaseDone` | 2 |
| `src/features/admin/ai-settings.ts` & `ai-settings.test.ts` | tạo | DAL cài đặt AI, fallback env, thống kê 7 ngày, lịch sử, overlay pipeline | 3 |
| `src/app/api/summary-grade/route.ts` & `route.test.ts` | sửa | Đọc model từ `getActiveSummaryLlmConfig()`, ghi `summary_grade_log` | 4 |
| `src/app/api/admin/summary-grade/route.ts` & `route.test.ts` | sửa | Đọc model từ `getActiveSummaryLlmConfig()` | 4 |
| `src/features/admin/data.ts` | sửa | Phủ `applyContentAiDefaults()` trong `getPipelineContext`/`getCaptionsTab`/`getTestsTab` | 4 |
| `src/app/api/admin/ai-settings/benchmark/route.ts` & `route.test.ts` | tạo | `POST` chạy nền qua `after()`, `GET` polling tiến độ & kết quả | 5 |
| `src/app/admin/settings/ai/actions.ts` & `actions.test.ts` | tạo | Server Actions: `saveContentAiSettingsAction`, `activateSummaryModelAction` | 5 |
| `src/features/admin/nav.ts` & `src/content/admin.ts` | sửa | Thêm mục **Cài đặt AI** (`/admin/settings/ai`) và copy tiếng Việt | 6 |
| `src/app/admin/settings/ai/page.tsx` | tạo | Trang Server Component `/admin/settings/ai` | 6 |
| `src/features/admin/components/ai-settings-client.tsx` | tạo | UI tương tác Sinh nội dung, Chấm tóm tắt + benchmark polling, Lịch sử | 6 |
| `docs/context/architecture.md` | sửa | Cập nhật tóm tắt bảng & trang `/admin/settings/ai` | 7 |

## 4. Dữ liệu

```sql
-- db/migrations/20261218213000_ai_settings.sql

create table public.ai_setting (
  id int primary key default 1 check (id = 1),
  content_provider text not null check (content_provider in ('anthropic', 'openai', 'gemini', 'fake')),
  content_model text not null check (content_model ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$'),
  content_effort text not null check (content_effort in ('low', 'medium', 'high', 'xhigh', 'max')),
  summary_provider text not null check (summary_provider in ('anthropic', 'openai', 'gemini', 'fake')),
  summary_model text not null check (summary_model ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$'),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.summary_benchmark_run (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  provider text not null check (provider in ('anthropic', 'openai', 'gemini', 'fake')),
  model text not null check (model ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$'),
  status text not null check (status in ('running', 'completed', 'failed')),
  total_cases int not null default 20 check (total_cases > 0),
  completed_cases int not null default 0 check (completed_cases >= 0),
  runs_per_case int not null default 3 check (runs_per_case between 1 and 10),
  avg_score numeric(5, 2) check (avg_score is null or avg_score between 0 and 100),
  max_diff numeric(5, 2) check (max_diff is null or max_diff >= 0),
  p95_latency_ms int check (p95_latency_ms is null or p95_latency_ms >= 0),
  schema_errors int not null default 0 check (schema_errors >= 0),
  passed boolean not null default false,
  results jsonb,
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index summary_benchmark_run_started_idx on public.summary_benchmark_run (started_at desc);

create table public.ai_setting_event (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('summary_model', 'content_default')),
  from_provider text,
  from_model text,
  to_provider text not null,
  to_model text not null,
  benchmark_run_id uuid references public.summary_benchmark_run (id) on delete set null,
  created_at timestamptz not null default now()
);
create index ai_setting_event_created_idx on public.ai_setting_event (created_at desc);

create table public.summary_grade_log (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('anthropic', 'openai', 'gemini', 'fake')),
  model text not null check (char_length(model) between 1 and 120),
  status text not null check (status in ('ok', 'schema_error', 'timeout', 'upstream_error', 'unavailable')),
  latency_ms int not null check (latency_ms >= 0),
  attempts smallint not null default 1 check (attempts between 1 and 5),
  created_at timestamptz not null default now()
);
create index summary_grade_log_created_idx on public.summary_grade_log (created_at desc);

alter table public.ai_setting enable row level security;
alter table public.summary_benchmark_run enable row level security;
alter table public.ai_setting_event enable row level security;
alter table public.summary_grade_log enable row level security;

create policy ai_setting_admin_select on public.ai_setting for select to noidi_app using ((select public.is_admin()));
create policy ai_setting_admin_insert on public.ai_setting for insert to noidi_app with check ((select public.is_admin()));
create policy ai_setting_admin_update on public.ai_setting for update to noidi_app using ((select public.is_admin())) with check ((select public.is_admin()));

create policy benchmark_run_admin_select on public.summary_benchmark_run for select to noidi_app using ((select public.is_admin()));
create policy benchmark_run_admin_insert on public.summary_benchmark_run for insert to noidi_app with check ((select public.is_admin()));
create policy benchmark_run_admin_update on public.summary_benchmark_run for update to noidi_app using ((select public.is_admin())) with check ((select public.is_admin()));

create policy ai_setting_event_admin_select on public.ai_setting_event for select to noidi_app using ((select public.is_admin()));
create policy ai_setting_event_admin_insert on public.ai_setting_event for insert to noidi_app with check ((select public.is_admin()));

create policy summary_grade_log_admin_select on public.summary_grade_log for select to noidi_app using ((select public.is_admin()));

grant select, insert, update on public.ai_setting, public.summary_benchmark_run to noidi_app;
grant select, insert on public.ai_setting_event to noidi_app;
grant select on public.summary_grade_log to noidi_app;
```

Kiểu TypeScript chính trong `src/features/admin/ai-settings.ts`:

```ts
export type AvailableAiProvider = {
  name: LlmProviderName;
  label: string;
  defaultSummaryModel: string;
  defaultContentModel: string;
  suggestedSummaryModels: readonly string[];
  suggestedContentModels: readonly string[];
};

export type AiSettingsSnapshot = {
  source: "db" | "default";
  contentProvider: LlmProviderName;
  contentModel: string;
  contentEffort: (typeof EFFORTS)[number];
  summaryProvider: LlmProviderName;
  summaryModel: string;
  updatedAt: string | null;
  updatedByEmail: string | null;
};

export type SummaryStats7d = {
  totalGrades: number;
  p95LatencyMs: number | null;
  errorCount: number;
  errorRatePct: number;
};

export type BenchmarkRunRecord = {
  id: string;
  provider: LlmProviderName;
  model: string;
  status: "running" | "completed" | "failed";
  totalCases: number;
  completedCases: number;
  runsPerCase: number;
  avgScore: number | null;
  maxDiff: number | null;
  p95LatencyMs: number | null;
  schemaErrors: number;
  passed: boolean;
  results: BenchmarkCaseResult[] | null;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
  actorEmail: string | null;
};

export type AiSettingEventRecord = {
  id: string;
  kind: "summary_model" | "content_default";
  actorEmail: string | null;
  fromProvider: string | null;
  fromModel: string | null;
  toProvider: string;
  toModel: string;
  benchmarkRunId: string | null;
  createdAt: string;
};
```

## 5. API / hợp đồng

| Route / Action | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/admin/ai-settings/benchmark` | `POST` | Admin | `{ provider: LlmProviderName, model: string }` (≤ 1024B) | `202 { run: BenchmarkRunRecord }` (chạy nền qua `after()`) | `403` Origin/non-admin, `401` chưa đăng nhập, `400` provider không có khóa / model sai regex, `409 { code: "already_running", runId }` |
| `/api/admin/ai-settings/benchmark` | `GET` | Admin | `?runId=<uuid>` (tùy chọn) | `200 { run: BenchmarkRunRecord }` hoặc `200 { runs: BenchmarkRunRecord[] }` | `401`, `403`, `400` bad UUID, `404` không thấy |
| `saveContentAiSettingsAction` | Server Action | Admin | `FormData`: `contentProvider`, `contentModel`, `contentEffort` | `{ status: "saved" \| "error", message?: string }` | Chặn non-admin (`requireAdmin`), provider không có khóa, model sai `MODEL_PATTERN`, effort ngoài `EFFORTS` |
| `activateSummaryModelAction` | Server Action | Admin | `FormData`: `summaryProvider`, `summaryModel`, `benchmarkRunId` | `{ status: "saved" \| "error", message?: string }` | Chặn non-admin; kiểm trong DB `benchmarkRunId` phải `completed` + `passed = true` + `max_diff <= 5` + `schema_errors = 0` + khớp `(provider, model)` + provider có khóa |

## 6. UI spec

### Cài đặt AI — route `/admin/settings/ai` (layout `src/app/admin/layout.tsx`)

Wireframe 375 px:
```
┌──────────────────────────────┐
│ Quản trị > Cài đặt AI        │
│ Cài đặt AI                   │
├──────────────────────────────┤
│ Thống kê chấm tóm tắt 7 ngày │
│ [Số lần chấm]                │
│ [Thời gian p95]              │
│ [Tỷ lệ lỗi]                  │
├──────────────────────────────┤
│ Sinh nội dung                │
│ [Nhà cung cấp ▾]             │
│ [Model         ]             │
│ [Mức effort   ▾]             │
│ (Lưu mặc định)               │
├──────────────────────────────┤
│ Chấm tóm tắt                 │
│ Đang dùng: provider:model    │
│ [Nhà cung cấp ▾]             │
│ [Model         ]             │
│ (Chạy bộ kiểm thử)           │
│ [Tiến độ / 4 thẻ kết quả]    │
│ (Dùng model này) + lý do     │
│ [Bảng 20 bài × 3 lần cuộn X] │
├──────────────────────────────┤
│ Lịch sử đổi model            │
│ Lịch sử kiểm thử             │
└──────────────────────────────┘
```

Wireframe 1280 px: Thống kê 7 ngày 3 cột (`sm:grid-cols-3`); Form Sinh nội dung 3 cột (`md:grid-cols-3`) + nút dưới; Form Chấm tóm tắt 2 cột (`md:grid-cols-2`); 4 thẻ tổng hợp benchmark (`sm:grid-cols-2 lg:grid-cols-4`); bảng 20 bài full width trong khung `overflow-x-auto`.

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Kế thừa `AdminPage` (`mt-8 flex flex-col gap-10`); mỗi khối là `<section className="rounded-3xl border border-ink/10 bg-white p-5 sm:p-8">` |
| Khoảng cách | Giữa khối `gap-10` (40 px), trong khối `gap-4` (16 px) hoặc `gap-6` (24 px), lưới thẻ `gap-4` |
| Màu | Nền thẻ chỉ số `bg-mist`, nền khối chính `bg-white`, viền `border-ink/10`, chữ `text-ink` & `text-ink-soft`, badge đạt `bg-good/10 text-good`, lỗi/chưa đạt `bg-bad/10 text-bad`, cảnh báo `bg-warn/10 text-warn`, thanh tiến độ `bg-azure` trên nền `bg-mist` |
| Kiểu chữ | Tiêu đề trang của `AdminPage` (`font-display text-3xl sm:text-4xl font-extrabold`); tiêu đề khối `font-display text-2xl font-bold text-ink`; số lớn `font-display text-3xl sm:text-4xl font-extrabold tabular-nums text-ink`; chữ nội dung `text-base`; nhãn/chú thích `text-sm text-ink-soft` |
| Bo góc, bóng | Khối `rounded-3xl`, thẻ con `rounded-2xl`, input `rounded-2xl border border-ink/15 bg-white px-4 min-h-12 text-base text-ink`, nút `rounded-full` (dùng `Button`) |
| Component dùng lại | `AdminPage` (`src/features/admin/components/admin-page.tsx`), `Button` (`src/components/ui/button.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), icon `lucide-react` (`SlidersHorizontal`, `Play`, `CheckCircle2`, `AlertTriangle`, `XCircle`, `Loader2`, `Clock`, `History`) |
| Trạng thái | **Chưa có khóa provider:** `StateNotice tone="error"` + khóa nút lưu/chạy. **Đang chạy benchmark:** thanh tiến độ `role="progressbar"` (`X/20 bài`) + spinner `Loader2 animate-spin motion-reduce:animate-none`, khóa nút Chạy và nút Dùng model này. **Chưa đạt:** badge `XCircle` + `Không đạt ngưỡng`, khóa nút **Dùng model này** kèm dòng lý do rõ (`role="status"`). **Đạt:** badge `CheckCircle2` + `Đạt ngưỡng`, mở nút **Dùng model này** (`tone="blue"`). **Rỗng:** dòng chú thích tiếng Việt gọn gàng cho lịch sử/thống kê |
| Responsive | 375 px: 1 cột, nút full width (`w-full sm:w-auto`), bảng trong `overflow-x-auto`; 768 px: 2–3 cột; 1280 px: 3–4 cột thẻ số |
| Chuyển động | Thanh tiến độ `transition-[width] duration-300 ease-out motion-reduce:transition-none`; chuyển trạng thái thẻ không nhấp nháy; `Button` giữ nhấn `active:scale-[0.98]` và tôn trọng `prefers-reduced-motion` |
| A11y | `<label htmlFor>` cho mọi select/input; vùng chạm ≥ 44 px (`min-h-12` / `min-h-13`); bảng có `<caption>` / `<th scope="col">`; trạng thái Đạt/Chưa đạt luôn có icon + chữ; `aria-live="polite"` cho tiến độ benchmark và thông báo lưu |
| Chữ trên giao diện | Menu: `Cài đặt AI` · Tiêu đề: `Cài đặt AI` · Khối 1: `Thống kê chấm tóm tắt (7 ngày)`, `Số lần chấm`, `Thời gian p95`, `Tỷ lệ lỗi`, `Chỉ ghi nhận số liệu tổng hợp, không lưu nội dung bài viết của người học.` · Khối 2: `Sinh nội dung`, `Mặc định cho tab Kịch bản và các bước dùng AI; bạn vẫn đổi được từng lượt.`, `Nhà cung cấp`, `Model`, `Mức effort`, `Lưu mặc định`, `Đang lưu…`, `Đã lưu cài đặt sinh nội dung.` · Khối 3: `Chấm tóm tắt`, `Model đang dùng`, `Chạy bộ kiểm thử`, `Đang chạy bộ kiểm thử…`, `Dùng model này`, `Đang áp dụng…`, `Đã đổi model chấm tóm tắt.`, `Điểm trung bình`, `Chênh lệch lớn nhất`, `Thời gian p95`, `Sai schema`, `Đạt ngưỡng`, `Chưa đạt ngưỡng`, lý do khóa: `Chạy bộ kiểm thử cho model này trước khi bật.` / `Chênh lệch lớn nhất vượt 5 điểm.` / `Có lỗi schema khi chấm.` · Khối 4: `Lịch sử đổi model chấm`, `Chưa có thay đổi model nào.`, `Lịch sử chạy bộ kiểm thử`, `Chưa có lượt kiểm thử nào.` |

## 7. Các bước thực hiện

### Bước 1 — Migration DB, pgTAP và sinh kiểu TS

- [x] Xong
- **File:** `db/migrations/20261218213000_ai_settings.sql` (tạo), `db/tests/14_ai_settings.test.sql` (tạo), `src/lib/db/types.ts` (cập nhật qua `npm run db:types` nếu có Docker)
- **Làm gì:** Tạo đúng 4 bảng, index, RLS policy chỉ `is_admin()`, GRANT `noidi_app` như mục 4. Viết `db/tests/14_ai_settings.test.sql` kiểm:
  - `summary_grade_log` không có cột `user_id`, `text`, `feedback`, `rubric`.
  - User thường (`noidi_app` + `app.user_id = a`) SELECT 4 bảng trả 0 dòng; INSERT/UPDATE vào `ai_setting`, `summary_benchmark_run`, `ai_setting_event` bị từ chối (`42501`); INSERT vào `summary_grade_log` bị từ chối (`42501`).
  - Admin (`noidi_app` + `app.user_id = admin`) INSERT/UPDATE/SELECT được `ai_setting`, `summary_benchmark_run`, INSERT/SELECT được `ai_setting_event`, SELECT được `summary_grade_log`; không thể INSERT `id = 2` vào `ai_setting` (`23514`).
- **Kiểm tra xong bước:** Kiểm cú pháp SQL & nếu Docker chạy thì `npm run db:reset && npm run db:test && npm run db:types` → mọi test pgTAP xanh.
- **AC:** AC 1, AC 4, AC 5

### Bước 2 — Mở rộng LLM providers, summary grader & benchmark runner

- [x] Xong
- **File:** `src/lib/llm/providers.ts` (sửa), `src/lib/llm/providers.test.ts` (sửa), `src/features/tests/summary.ts` (sửa), `src/features/tests/summary.test.ts` (sửa), `src/features/tests/summary-benchmark.ts` (sửa), `src/features/tests/summary-benchmark.test.ts` (sửa)
- **Tạo ra:**
  - `DEFAULT_CONTENT_MODELS: Record<LlmProviderName, string>` (`anthropic: "claude-opus-5-5"`, `openai: "gpt-6.1-sol"`, `gemini: "gemini-3.5-flash"`, `fake: "fake"`).
  - `listAvailableAiProviders(env?: Record<string, string | undefined>): AvailableAiProvider[]` — chỉ trả provider có khóa không rỗng (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) và `fake` **chỉ khi** `env.NOIDI_LLM_FAKE === "1"`. Không bao giờ chứa chuỗi khóa.
  - `gradeSummaryWithLlm(input: { ..., provider?: LlmProviderName; model?: string })`: truyền `provider`/`model` sang `completeJson()`; nhánh lỗi trả thêm `errorKind: "unavailable" | "schema_error" | "timeout" | "upstream_error"`, `latencyMs: number`, `provider?: LlmProviderName`, `model?: string`.
  - `runSummaryBenchmark(options: { ..., provider?: LlmProviderName; model?: string; concurrency?: number; onCaseDone?: (done: number, total: number) => Promise<void> | void })`: chạy song song tối đa `concurrency` (mặc định 4) bài, giữ đúng thứ tự `results` theo `cases`, gọi `onCaseDone` sau mỗi bài.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `providers.test.ts`, `summary.test.ts`, `summary-benchmark.test.ts` xanh.
- **AC:** AC 2, AC 3

### Bước 3 — DAL `src/features/admin/ai-settings.ts`

- [x] Xong
- **File:** `src/features/admin/ai-settings.ts` (tạo), `src/features/admin/ai-settings.test.ts` (tạo)
- **Dùng:** `listAvailableAiProviders`, `DEFAULT_SUMMARY_MODELS`, `DEFAULT_CONTENT_MODELS`, `resolveSummaryLlmConfig`, `withUser`, `system`, `requireAdmin`, `EFFORTS`, `MODEL_PATTERN`.
- **Tạo ra:**
  - `defaultAiSettings(env?)`: trả mặc định từ env (`NOIDI_LLM_PROVIDER`/`NOIDI_LLM_MODEL`/`NOIDI_LLM_EFFORT` và `NOIDI_SUMMARY_PROVIDER`/`NOIDI_SUMMARY_MODEL`) khi bảng `ai_setting` trống.
  - `getActiveSummaryLlmConfig(env?)`: đọc `summary_provider`, `summary_model` từ `public.ai_setting` qua `system()` (bắt lỗi nếu DB chưa sẵn sàng → fallback env); nếu provider đã lưu không có khóa trong `env`, fallback `resolveSummaryLlmConfig(env)`.
  - `getActiveContentAiDefaults(env?)`: đọc `content_provider`, `content_model`, `content_effort` từ `public.ai_setting` qua `system()` (fallback env).
  - `applyContentAiDefaults(options: PipelineOptions, defaults: { contentProvider: string; contentModel: string; contentEffort: string }): PipelineOptions`: hàm thuần phủ mặc định sinh nội dung lên `PipelineOptions` khi provider đó có `hasKey === true`.
  - `recordSummaryGradeLog(entry: { provider: LlmProviderName; model: string; status: "ok" | "schema_error" | "timeout" | "upstream_error" | "unavailable"; latencyMs: number; attempts: number }): Promise<void>`: ghi 1 dòng qua `system()`, không ném lỗi làm hỏng request người học.
  - `getAiSettingsPageData(env?)`: gọi `requireAdmin("/admin/settings/ai")`, dùng `withUser(user, ...)` lấy song song (`Promise.all`): `ai_setting` (join email `auth.users` hoặc `null`), `summary_grade_log` tổng hợp 7 ngày (`count(*)`, `percentile_disc(0.95)`, `count(*) filter (where status <> 'ok')`), 10 `summary_benchmark_run` gần nhất (tự đánh dấu `failed` nếu `status = 'running'` và `started_at < now() - interval '10 minutes'`), 20 `ai_setting_event` gần nhất.
  - `getActivateBlockReason(args: { selectedProvider: LlmProviderName; selectedModel: string; latestRun: BenchmarkRunRecord | null; hasKey: boolean }): string | null`: hàm thuần trả lý do khóa nút **Dùng model này** hoặc `null` khi được phép bật.
- **Skill:** `react-best-practices`: `async-parallel`, `server-auth-actions`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `ai-settings.test.ts` xanh.
- **AC:** AC 1, AC 2, AC 4, AC 5

### Bước 4 — Tích hợp chấm tóm tắt & pipeline

- [x] Xong
- **File:** `src/app/api/summary-grade/route.ts` (sửa), `src/app/api/summary-grade/route.test.ts` (sửa), `src/app/api/admin/summary-grade/route.ts` (sửa), `src/app/api/admin/summary-grade/route.test.ts` (sửa), `src/features/admin/data.ts` (sửa)
- **Làm gì:**
  - Trong `POST /api/summary-grade`: gọi `getActiveSummaryLlmConfig()` lấy `{ provider, model }` (nếu có) truyền vào `gradeSummaryWithLlm()`; sau khi có kết quả `graded`, gọi `recordSummaryGradeLog()` (chỉ ghi `provider`, `model`, `status`, `latencyMs`, `attempts` — không ghi `body.text`).
  - Trong `POST /api/admin/summary-grade`: gọi `getActiveSummaryLlmConfig()` truyền `provider`/`model` vào `gradeSummaryWithLlm()` (không ghi `summary_grade_log` để thống kê 7 ngày chỉ phản ánh lượt chấm người học).
  - Trong `src/features/admin/data.ts`: ở `getPipelineContext()`, `getCaptionsTab()`, `getTestsTab()`, khi `options?.ok` thì gọi `applyContentAiDefaults(options, await getActiveContentAiDefaults())`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → các test `summary-grade` và `admin` xanh.
- **AC:** AC 5, Kỳ vọng (model mới ghi vào `summary_attempt.model`), User journey 2

### Bước 5 — API chạy nền benchmark & Server Actions

- [x] Xong
- **File:** `src/app/api/admin/ai-settings/benchmark/route.ts` (tạo), `src/app/api/admin/ai-settings/benchmark/route.test.ts` (tạo), `src/app/admin/settings/ai/actions.ts` (tạo), `src/app/admin/settings/ai/actions.test.ts` (tạo)
- **Làm gì:**
  - `POST /api/admin/ai-settings/benchmark`: kiểm Origin (`resolveAppOrigin`), `getCurrentUser()` (401), `user.isAdmin` (403), `readLimited(request, 1024)` (413), parse `{ provider, model }`, kiểm `provider` nằm trong `listAvailableAiProviders()`, `MODEL_PATTERN.test(model)`. Trong `withUser(user)`: đánh dấu `failed` các lượt `running` cũ > 10 phút; nếu còn lượt `running` → 409 `{ code: "already_running", runId }`; insert dòng `running` mới. Gọi `after(() => executeBenchmarkRun(run.id, provider, model))` (chạy `runSummaryBenchmark({ provider, model, runsPerCase: 3, concurrency: 4, onCaseDone })`, cập nhật DB qua `system()`, catch lỗi ghi thông báo tiếng Việt đã chuẩn hóa — không ghi raw error/header). Trả `202 { run }` với `Cache-Control: no-store`.
  - `GET /api/admin/ai-settings/benchmark`: kiểm `getCurrentUser()` (401), `user.isAdmin` (403); nếu có `runId` kiểm UUID hợp lệ (400) và trả `200 { run }` (404 nếu không thấy); không có `runId` trả 10 lượt gần nhất.
  - `src/app/admin/settings/ai/actions.ts` (`"use server"`):
    - `saveContentAiSettingsAction(_prev, formData)`: `requireAdmin("/admin/settings/ai")`, validate `contentProvider` có khóa, `MODEL_PATTERN`, `EFFORTS`; trong `withUser(user)`: đọc cài đặt cũ (hoặc mặc định), upsert `ai_setting`, insert `ai_setting_event` (`kind = 'content_default'`), `revalidatePath("/admin", "layout")`.
    - `activateSummaryModelAction(_prev, formData)`: `requireAdmin("/admin/settings/ai")`, validate `summaryProvider` có khóa, `MODEL_PATTERN`, `benchmarkRunId` UUID; trong `withUser(user)`: truy vấn `summary_benchmark_run` theo `benchmarkRunId`, kiểm `status === 'completed' && passed === true && Number(max_diff) <= 5 && schema_errors === 0 && provider === summaryProvider && model === summaryModel` (sai → trả `{ status: "error", message }`); upsert `ai_setting` + insert `ai_setting_event` (`kind = 'summary_model'`, `benchmark_run_id`), `revalidatePath("/admin", "layout")`.
- **Skill:** `react-best-practices`: `server-auth-actions`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `benchmark/route.test.ts` và `actions.test.ts` xanh.
- **AC:** AC 1, AC 2, AC 3, AC 4 + Trọng tâm review 1, 2, 3, 5

### Bước 6 — Menu trái & UI `/admin/settings/ai`

- [x] Xong
- **File:** `src/features/admin/nav.ts` (sửa), `src/content/admin.ts` (sửa), `src/app/admin/settings/ai/page.tsx` (tạo), `src/features/admin/components/ai-settings-client.tsx` (tạo)
- **Làm gì:**
  - `src/content/admin.ts`: thêm `aiSettings: "Cài đặt AI"` và object `aiSettingsPage` chứa toàn bộ chuỗi tiếng Việt ở mục 6.
  - `src/features/admin/nav.ts`: thêm `{ label: adminCopy.aiSettings, href: "/admin/settings/ai", icon: SlidersHorizontal }`.
  - `src/app/admin/settings/ai/page.tsx`: Server Component (bọc `<Suspense>` theo mẫu `dashboard/page.tsx`), gọi `getAiSettingsPageData()`, render `AdminPage` + `AiSettingsClient`.
  - `src/features/admin/components/ai-settings-client.tsx` (`"use client"`): dựng đủ 4 khối theo đúng UI spec mục 6:
    1. Thống kê 7 ngày (3 thẻ số `bg-mist`, `tabular-nums`, chú thích không lưu nội dung).
    2. Sinh nội dung (`useActionState(saveContentAiSettingsAction, ...)` + `<datalist>` gợi ý model theo provider, tự đổi model gợi ý khi đổi provider).
    3. Chấm tóm tắt (badge model đang dùng, chọn provider + model + `<datalist>` gợi ý, nút **Chạy bộ kiểm thử** gọi `POST /api/admin/ai-settings/benchmark`, polling `GET` mỗi 1500 ms khi `status === "running"` với cleanup `clearInterval`, thanh tiến độ `role="progressbar"`, 4 thẻ kết quả, nút **Dùng model này** dùng `useActionState(activateSummaryModelAction, ...)` khóa kèm lý do từ `getActivateBlockReason()`, bảng 20 bài × 3 lần có `overflow-x-auto`).
    4. Lịch sử đổi model chấm & Lịch sử các lần chạy kiểm thử (bấm một lượt để xem lại bảng 20 bài của lượt đó).
- **Skill:** `react-best-practices`: `rerender-derived-state-no-effect`, `client-event-listeners`; `composition-patterns`: tránh boolean prop rườm rà, tách sub-component sạch trong file.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → xanh (bao gồm `nav.test.ts`).
- **AC:** User journey 1–5, AC 2, AC 3, AC 4, AC 5

### Bước 7 — Cập nhật tài liệu kiến trúc

- [x] Xong
- **File:** `docs/context/architecture.md` (sửa)
- **Làm gì:** Cập nhật mục Hiện trạng repo ghi ngắn gọn về `/admin/settings/ai`, 4 bảng mới (`ai_setting`, `ai_setting_event`, `summary_benchmark_run`, `summary_grade_log`), chạy nền benchmark qua `after()`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs` → xanh toàn bộ.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1 · RLS chỉ admin đọc/ghi; bảng trống có mặc định | pgTAP + unit | `db/tests/14_ai_settings.test.sql`, `src/features/admin/ai-settings.test.ts` | User thường bị chặn đọc/ghi 4 bảng; admin đọc/ghi được; `ai_setting` trống trả mặc định env |
| AC 2 · Chỉ hiện provider có khóa; không lộ key | unit | `src/lib/llm/providers.test.ts`, `src/app/api/admin/ai-settings/benchmark/route.test.ts` | Lọc đúng theo env, env trống trả `[]`, `fake` tắt khi `NOIDI_LLM_FAKE !== "1"`, JSON output không chứa chuỗi API key |
| AC 3 · Benchmark 20 × 3 chạy nền, lưu kèm model | unit | `src/features/tests/summary-benchmark.test.ts`, `src/app/api/admin/ai-settings/benchmark/route.test.ts` | Chạy `after()`, concurrency 4, gọi `onCaseDone` đủ 20 lần, lưu kết quả kèm `provider`/`model` |
| AC 4 · Đổi model ghi lịch sử + kiểm đạt ngưỡng ở server | unit | `src/app/admin/settings/ai/actions.test.ts` | Chặn khi chưa pass / sai model / đang chạy; khi pass thì upsert `ai_setting` + insert `ai_setting_event` |
| AC 5 · Thống kê 7 ngày không có nội dung người học | pgTAP + unit | `db/tests/14_ai_settings.test.sql`, `src/app/api/summary-grade/route.test.ts` | Schema không có cột `text`/`user_id`; `recordSummaryGradeLog` chỉ nhận metadata số liệu |
| Kỳ vọng · Người học nộp tóm tắt dùng model mới | unit | `src/app/api/summary-grade/route.test.ts` | Khi `getActiveSummaryLlmConfig()` trả model mới, `gradeSummaryWithLlm` nhận đúng model và `summary_attempt.model` lưu model mới |
| Trọng tâm 1 · Non-admin gọi thẳng API / Action | unit + pgTAP | `benchmark/route.test.ts`, `actions.test.ts`, `14_ai_settings.test.sql` | Non-admin nhận 403 / redirect; RLS chặn ở DB |
| Trọng tâm 5 · Lượt `running` treo > 10 phút tự giải phóng | unit | `benchmark/route.test.ts` | Stale `running` được chuyển `failed`, cho phép chạy lượt mới thay vì kẹt 409 |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên, cần Docker):
```bash
npm run db:start && npm run db:reset && npm run db:types && npm run db:test
```

## 10. Không được làm

- Không sửa migration cũ trong `db/migrations/`.
- Không lưu hoặc truyền API key ra client, HTML, response JSON, hoặc `error_message`.
- Không cho `noidi_app` non-admin đọc/ghi `ai_setting`, `ai_setting_event`, `summary_benchmark_run`, `summary_grade_log`.
- Không thêm thư viện npm hay biến môi trường mới.
- Không commit trong bước implement.

## 11. Câu hỏi còn mở

*(Không có.)*
