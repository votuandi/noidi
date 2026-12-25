-- E03-US06: Nghe khi di chuyển — thống kê phút/giây commute trong daily_activity và RPC cho admin.

alter table public.daily_activity
  add column commute_minutes integer not null default 0 check (commute_minutes >= 0),
  add column commute_seconds integer not null default 0 check (commute_seconds >= 0);

alter table public.daily_activity
  add constraint daily_activity_commute_le_total_check
  check (commute_minutes <= minutes);

comment on column public.daily_activity.commute_minutes is
  'Số phút nghe ở chế độ Nghe khi di chuyển trong ngày (đã được cộng vào minutes).';
comment on column public.daily_activity.commute_seconds is
  'Tổng số giây nghe khi di chuyển trong ngày để cộng dồn chính xác thành phút nguyên.';

create or replace function public.admin_commute_stats(p_days integer default 7)
returns table (commute_minutes bigint, total_minutes bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 7), 90));
  v_from date := ((now() at time zone 'Asia/Ho_Chi_Minh')::date - (v_days - 1));
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    coalesce(sum(d.commute_minutes), 0)::bigint as commute_minutes,
    coalesce(sum(d.minutes), 0)::bigint as total_minutes
  from public.daily_activity d
  where d.date >= v_from;
end;
$$;

revoke all on function public.admin_commute_stats(integer) from public;
grant execute on function public.admin_commute_stats(integer) to noidi_app;
