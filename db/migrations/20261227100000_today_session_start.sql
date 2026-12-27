-- E02-US03: Bài gợi ý hôm nay — theo dõi nguồn bắt đầu phiên học và RPC thống kê 7 ngày cho admin.

create table public.lesson_session_start (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lesson(id) on delete cascade,
  source text not null check (source in ('today', 'library', 'other')),
  started_at timestamptz not null default now()
);

create index lesson_session_start_started_at_idx
  on public.lesson_session_start (started_at desc);

create index lesson_session_start_user_lesson_started_idx
  on public.lesson_session_start (user_id, lesson_id, started_at desc);

alter table public.lesson_session_start enable row level security;

create policy lesson_session_start_select_own
  on public.lesson_session_start
  for select
  to noidi_app
  using (user_id = auth.uid());

create policy lesson_session_start_insert_own
  on public.lesson_session_start
  for insert
  to noidi_app
  with check (user_id = auth.uid());

grant select, insert on public.lesson_session_start to noidi_app;

create or replace function public.admin_today_session_stats(p_days integer default 7)
returns table (today_sessions bigint, total_sessions bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 7), 90));
  v_from timestamptz := now() - make_interval(days => v_days);
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    count(*) filter (where s.source = 'today')::bigint as today_sessions,
    count(*)::bigint as total_sessions
  from public.lesson_session_start s
  where s.started_at >= v_from;
end;
$$;

revoke all on function public.admin_today_session_stats(integer) from public;
grant execute on function public.admin_today_session_stats(integer) to noidi_app;
