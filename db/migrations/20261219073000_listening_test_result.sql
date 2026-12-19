-- Kết quả tổng hợp bài nghe (E04-US05):
-- Lưu lịch sử từng lượt tổng kết (chỉ thêm mới, không sửa/xóa) và 2 RPC gộp ẩn danh cho admin.

create table public.listening_test_result (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lesson (id),
  content_version integer not null check (content_version >= 1),
  attempt_no integer not null check (attempt_no >= 1),
  mcq_score numeric(5, 2) check (mcq_score between 0 and 100),
  gap_score numeric(5, 2) check (gap_score between 0 and 100),
  dictation_score numeric(5, 2) check (dictation_score between 0 and 100),
  summary_score numeric(5, 2) check (summary_score between 0 and 100),
  overall_score numeric(5, 2) not null check (overall_score between 0 and 100),
  error_stats jsonb not null default '{}'::jsonb,
  missed_segment_ids text[] not null default '{}'::text[],
  missed_details jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint listening_test_result_user_lesson_attempt_uq unique (user_id, lesson_id, attempt_no),
  constraint listening_test_result_has_part check (
    mcq_score is not null or gap_score is not null or dictation_score is not null or summary_score is not null
  ),
  constraint listening_test_result_missed_max check (cardinality(missed_segment_ids) <= 5)
);

comment on table public.listening_test_result is
  'Kết quả tổng hợp bài nghe theo từng lần làm của người học; chỉ chủ nhân được đọc/thêm mới, không sửa/xóa.';

create index listening_test_result_user_lesson_idx
  on public.listening_test_result (user_id, lesson_id, created_at desc);
create index listening_test_result_lesson_idx
  on public.listening_test_result (lesson_id, created_at desc);
create index listening_test_result_user_recent_idx
  on public.listening_test_result (user_id, created_at desc);

alter table public.listening_test_result enable row level security;

create policy "listening_test_result: chủ nhân đọc" on public.listening_test_result
  for select to noidi_app using ((select auth.uid()) = user_id);
create policy "listening_test_result: chủ nhân thêm cho bài published" on public.listening_test_result
  for insert to noidi_app
  with check ((select auth.uid()) = user_id and public.lesson_is_published(lesson_id));

grant select, insert on public.listening_test_result to noidi_app;

-- Admin RPC 1: chi tiết gộp 1 bài (không user_id, không email, mỗi người tính bản ghi mới nhất)
create function public.admin_lesson_listening_stats(p_lesson_id uuid)
returns table (
  learner_count integer,
  avg_score numeric(5, 2),
  top_missed jsonb
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  with latest_per_user as (
    select distinct on (r.user_id) r.overall_score, r.missed_segment_ids
    from public.listening_test_result r
    where r.lesson_id = p_lesson_id
    order by r.user_id, r.attempt_no desc, r.created_at desc
  ),
  missed_counts as (
    select u.seg_id, count(*)::int as miss_count
    from latest_per_user
    cross join lateral (
      select distinct seg_id
      from unnest(latest_per_user.missed_segment_ids) as seg_id
    ) u
    group by u.seg_id
    order by miss_count desc, u.seg_id asc
    limit 3
  )
  select
    (select count(*)::int from latest_per_user) as learner_count,
    (select round(avg(overall_score), 2)::numeric(5, 2) from latest_per_user) as avg_score,
    coalesce(
      (select jsonb_agg(jsonb_build_object('segmentId', seg_id, 'missCount', miss_count) order by miss_count desc, seg_id asc) from missed_counts),
      '[]'::jsonb
    ) as top_missed;
end;
$$;

revoke all on function public.admin_lesson_listening_stats(uuid) from public;
grant execute on function public.admin_lesson_listening_stats(uuid) to noidi_app;

-- Admin RPC 2: tổng quan gộp danh sách bài
create function public.admin_lessons_listening_overview()
returns table (
  lesson_id uuid,
  learner_count integer,
  avg_score numeric(5, 2)
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  with latest_per_user as (
    select distinct on (r.lesson_id, r.user_id) r.lesson_id, r.overall_score
    from public.listening_test_result r
    order by r.lesson_id, r.user_id, r.attempt_no desc, r.created_at desc
  )
  select
    l.lesson_id,
    count(*)::int as learner_count,
    round(avg(l.overall_score), 2)::numeric(5, 2) as avg_score
  from latest_per_user l
  group by l.lesson_id;
end;
$$;

revoke all on function public.admin_lessons_listening_overview() from public;
grant execute on function public.admin_lessons_listening_overview() to noidi_app;
