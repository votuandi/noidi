-- E03-US02: mỗi lượt nghe hoàn thành là một dòng; lesson_progress.listen_passes = số lượt đã xong,
-- lesson_progress.step = 'listen' (đang nghe lượt listen_passes + 1) hoặc 'test' (xong lượt 3 / nhảy tới bài test).
create table public.listen_pass (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lesson (id),
  content_version integer not null check (content_version >= 1),
  pass smallint not null check (pass between 1 and 3),
  captions_used boolean not null default false,
  main_idea_answer smallint check (main_idea_answer between 0 and 3),
  main_idea_correct boolean,
  self_rating smallint check (self_rating in (0, 25, 50, 75, 100)),
  completed_at timestamptz not null default now(),
  -- Câu ý chính chỉ ở lượt 1; tự đánh giá chỉ ở lượt 1 và 3.
  constraint listen_pass_main_idea_pass check (pass = 1 or (main_idea_answer is null and main_idea_correct is null)),
  constraint listen_pass_main_idea_pair check ((main_idea_answer is null) = (main_idea_correct is null)),
  constraint listen_pass_rating_pass check (pass <> 2 or self_rating is null)
);

comment on table public.listen_pass is 'Lượt nghe hoàn thành (E03-US02). Chỉ server ghi qua POST /api/listen-pass; không sửa, không xóa.';

create index listen_pass_user_lesson_idx on public.listen_pass (user_id, lesson_id, pass);
create index listen_pass_completed_idx on public.listen_pass (completed_at);

-- step để text tự do: các story sau thêm bước (shadowing, summary…); route chỉ chuyển 'listen' → 'test'.
alter table public.lesson_progress add constraint lesson_progress_listen_passes_max check (listen_passes <= 3);

alter table public.listen_pass enable row level security;

create policy "listen_pass: chủ nhân đọc" on public.listen_pass
  for select to noidi_app using ((select auth.uid()) = user_id);
create policy "listen_pass: chủ nhân thêm cho bài published" on public.listen_pass
  for insert to noidi_app
  with check ((select auth.uid()) = user_id and public.lesson_is_published(lesson_id));

grant select, insert on public.listen_pass to noidi_app;

-- Dashboard admin: tổng số lượt nghe hoàn thành trong p_days ngày gần nhất, mọi người học.
create function public.admin_listen_pass_count(p_days integer)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_days is null or p_days < 1 or p_days > 365 then raise exception 'invalid_days' using errcode = '22023'; end if;
  return (select count(*)::integer from public.listen_pass where completed_at >= now() - make_interval(days => p_days));
end;
$$;

revoke all on function public.admin_listen_pass_count(integer) from public;
grant execute on function public.admin_listen_pass_count(integer) to noidi_app;
