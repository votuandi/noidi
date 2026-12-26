-- E07-US03: Mục tiêu ngày, streak (1 ngày nghỉ/tuần) và nhắc học (PWA Push + Email).

alter table public.profile
  add column if not exists reminder_enabled boolean not null default false;

alter table public.daily_activity
  add column if not exists active_seconds integer not null default 0 check (active_seconds >= 0),
  add column if not exists last_activity_at timestamptz,
  add column if not exists recent_intervals jsonb not null default '[]'::jsonb;

create table public.push_subscription (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null check (char_length(endpoint) between 16 and 2048 and endpoint ~ '^https://'),
  p256dh text not null check (char_length(p256dh) between 16 and 512),
  auth text not null check (char_length(auth) between 8 and 256),
  user_agent text check (user_agent is null or char_length(user_agent) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (endpoint)
);

create index push_subscription_user_idx on public.push_subscription (user_id);

create trigger push_subscription_set_updated_at before update on public.push_subscription
  for each row execute function public.set_updated_at();

alter table public.push_subscription enable row level security;

create policy push_subscription_own_all on public.push_subscription
  for all to noidi_app
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscription to noidi_app;

create table public.reminder_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  target_date date not null default current_date,
  channel text not null check (channel in ('push', 'email')),
  status text not null check (status in ('pending', 'sent', 'failed')),
  is_test boolean not null default false,
  lesson_slug text,
  error_message text,
  created_at timestamptz not null default now()
);

create index reminder_log_user_date_idx on public.reminder_log (user_id, local_date desc);
create index reminder_log_created_idx on public.reminder_log (created_at desc);

-- Đảm bảo ở mức DB: mỗi người dùng tối đa 1 nhắc thật đang xử lý hoặc thành công mỗi ngày địa phương.
create unique index reminder_log_once_per_day_idx
  on public.reminder_log (user_id, local_date)
  where is_test = false and status in ('pending', 'sent');

-- Lịch qua nửa đêm vẫn chỉ được gửi một lần cho ngày mục tiêu.
create unique index reminder_log_once_per_target_date_idx
  on public.reminder_log (user_id, target_date)
  where is_test = false and status in ('pending', 'sent');

alter table public.reminder_log enable row level security;

create policy reminder_log_own_or_admin_select on public.reminder_log
  for select to noidi_app
  using (user_id = auth.uid() or public.is_admin());

grant select on public.reminder_log to noidi_app;

create or replace function public.admin_reminder_stats_today(
  p_tz text default 'Asia/Ho_Chi_Minh'
)
returns table (
  total_sent integer,
  push_sent integer,
  email_sent integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text := coalesce(nullif(trim(p_tz), ''), 'Asia/Ho_Chi_Minh');
  v_today date;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  begin
    v_today := (now() at time zone v_tz)::date;
  exception when invalid_parameter_value then
    v_tz := 'Asia/Ho_Chi_Minh';
    v_today := (now() at time zone v_tz)::date;
  end;

  return query
  select
    count(*) filter (where r.status = 'sent' and r.is_test = false)::int as total_sent,
    count(*) filter (where r.status = 'sent' and r.is_test = false and r.channel = 'push')::int as push_sent,
    count(*) filter (where r.status = 'sent' and r.is_test = false and r.channel = 'email')::int as email_sent
  from public.reminder_log r
  where (r.created_at at time zone v_tz)::date = v_today;
end;
$$;

revoke all on function public.admin_reminder_stats_today(text) from public;
grant execute on function public.admin_reminder_stats_today(text) to noidi_app;
