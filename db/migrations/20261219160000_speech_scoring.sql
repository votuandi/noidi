alter table public.ai_setting
  add column speech_provider text not null default 'azure'
    check (speech_provider in ('azure', 'fake')),
  add column speech_daily_limit_seconds int not null default 300
    check (speech_daily_limit_seconds between 0 and 3600);

alter table public.ai_setting_event
  drop constraint if exists ai_setting_event_kind_check;
alter table public.ai_setting_event
  add constraint ai_setting_event_kind_check
    check (kind in ('summary_model', 'content_default', 'speech_settings'));

create table public.speech_usage_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,
  provider text not null check (provider in ('azure', 'fake')),
  audio_seconds numeric(6, 2) not null check (audio_seconds >= 0),
  latency_ms int check (latency_ms is null or latency_ms >= 0),
  status text not null check (status in ('ok', 'timeout', 'upstream_error', 'unavailable', 'invalid_audio')),
  created_at timestamptz not null default now()
);
create index speech_usage_log_user_date_idx on public.speech_usage_log (user_id, usage_date);
create index speech_usage_log_created_idx on public.speech_usage_log (created_at desc);

alter table public.speech_usage_log enable row level security;

create policy speech_usage_log_select on public.speech_usage_log
  for select to noidi_app
  using (user_id = (select auth.uid()) or (select public.is_admin()));

grant select on public.speech_usage_log to noidi_app;

create or replace function public.admin_speech_stats(p_tz text default 'Asia/Ho_Chi_Minh')
returns table (
  seconds_today numeric,
  users_hit_limit_today int,
  p95_latency_ms_7d int,
  total_assessments_7d int
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_limit int;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_today := (now() at time zone coalesce(nullif(trim(p_tz), ''), 'Asia/Ho_Chi_Minh'))::date;
  select coalesce((select s.speech_daily_limit_seconds from public.ai_setting s where s.id = 1), 300) into v_limit;

  return query
  with today_ok as (
    select l.user_id, sum(l.audio_seconds) as user_seconds
    from public.speech_usage_log l
    where l.usage_date = v_today and l.status = 'ok'
    group by l.user_id
  ),
  recent_7d as (
    select l.latency_ms, l.status
    from public.speech_usage_log l
    where l.created_at >= now() - interval '7 days'
  )
  select
    coalesce((select round(sum(user_seconds), 2) from today_ok), 0)::numeric as seconds_today,
    coalesce((select count(*)::int from today_ok where v_limit > 0 and user_seconds >= v_limit), 0) as users_hit_limit_today,
    (select round(percentile_cont(0.95) within group (order by latency_ms))::int from recent_7d where status = 'ok' and latency_ms is not null) as p95_latency_ms_7d,
    coalesce((select count(*)::int from recent_7d where status = 'ok'), 0) as total_assessments_7d;
end;
$$;

revoke all on function public.admin_speech_stats(text) from public;
grant execute on function public.admin_speech_stats(text) to noidi_app;
