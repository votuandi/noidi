-- E04-US06: Cài đặt AI (sinh nội dung & chấm tóm tắt), lịch sử đổi model,
-- lịch sử chạy bộ kiểm thử tóm tắt 20 bài × 3 lần, và log thống kê 7 ngày (không lưu nội dung người học).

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
create unique index summary_benchmark_running_uidx on public.summary_benchmark_run ((1)) where status = 'running';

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
