-- E01-US05 · Admin duyệt, xuất bản và gỡ bài.
-- * lesson_review: checklist kiểm duyệt 6 mục theo (lesson_id, version); phiên bản mới → checklist làm lại.
-- * lesson_status_event: lịch sử đổi trạng thái (ai, khi nào).
-- * Ghi chỉ qua RPC security definer, mỗi hàm kiểm is_admin() đầu tiên; client không ghi trực tiếp bảng nào.
-- * source/license được để trống khi nháp; bài published phải có nguồn và giấy phép dùng thương mại (CHECK).
-- * Người học đang học dở (có lesson_progress) vẫn đọc được bài archived và nội dung của nó.

-- Nguồn và giấy phép ---------------------------------------------------------

alter table public.lesson alter column source drop not null;
alter table public.lesson alter column license drop not null;
alter table public.lesson drop constraint lesson_license_check;
-- Bốn giá trị NC/ND chỉ để ghi nhận và chặn xuất bản kèm lý do; schema gói bài không có chúng.
alter table public.lesson add constraint lesson_license_check check (license in (
  'owned', 'consent', 'contract', 'public-domain', 'cc-by', 'cc-by-sa',
  'cc-by-nc', 'cc-by-nd', 'cc-by-nc-sa', 'cc-by-nc-nd'));

create or replace function public.is_commercial_license(p_license text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_license in ('owned', 'consent', 'contract', 'public-domain', 'cc-by', 'cc-by-sa'), false);
$$;

revoke execute on function public.is_commercial_license(text) from public, anon;
grant execute on function public.is_commercial_license(text) to authenticated, service_role;

alter table public.lesson add constraint lesson_published_licensed check (
  status <> 'published' or (source is not null and public.is_commercial_license(license)));

-- Checklist kiểm duyệt ---------------------------------------------------------

create table public.lesson_review (
  lesson_id uuid not null,
  version integer not null,
  listened boolean not null default false,
  timing boolean not null default false,
  translation boolean not null default false,
  tests boolean not null default false,
  source_license boolean not null default false,
  no_internal boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (lesson_id, version),
  foreign key (lesson_id, version) references public.lesson_content (lesson_id, version) on delete cascade
);

comment on table public.lesson_review is 'Checklist kiểm duyệt (mục 7 Kế hoạch nội dung) theo phiên bản bài. Ghi qua save_lesson_review().';

create table public.lesson_status_event (
  id bigint generated always as identity primary key,
  lesson_id uuid not null references public.lesson (id) on delete cascade,
  version integer not null,
  from_status text not null,
  to_status text not null check (to_status in ('draft', 'published', 'archived')),
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text,
  created_at timestamptz not null default now()
);

comment on table public.lesson_status_event is 'Lịch sử đổi trạng thái bài học. Ghi qua publish_lesson()/archive_lesson().';
create index lesson_status_event_lesson_idx on public.lesson_status_event (lesson_id, created_at desc);

alter table public.lesson_review enable row level security;
alter table public.lesson_status_event enable row level security;

create policy "lesson_review: admin đọc" on public.lesson_review
  for select to authenticated using ((select public.is_admin()));
create policy "lesson_status_event: admin đọc" on public.lesson_status_event
  for select to authenticated using ((select public.is_admin()));

revoke all on public.lesson_review, public.lesson_status_event from anon;
revoke insert, update, delete, truncate, references, trigger on public.lesson_review, public.lesson_status_event from authenticated;

-- Người học đang học dở đọc được bài đã gỡ ---------------------------------------
-- Policy đọc bài archived tin vào lesson_progress, nên lesson_progress phải không tự tạo được cho bài
-- chưa xuất bản và không đổi được lesson_id/user_id của dòng đã có (nếu không, ai cũng tự mở khóa bài đã gỡ).

-- Security definer để không đi qua RLS của lesson (policy archived của lesson đọc lesson_progress → đệ quy).
create or replace function public.lesson_is_published(p_lesson_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.lesson where id = p_lesson_id and status = 'published');
$$;

revoke execute on function public.lesson_is_published(uuid) from public, anon;
grant execute on function public.lesson_is_published(uuid) to authenticated;

drop policy "lesson_progress: chủ nhân thêm" on public.lesson_progress;
create policy "lesson_progress: chủ nhân thêm cho bài published" on public.lesson_progress
  for insert to authenticated
  with check ((select auth.uid()) = user_id and public.lesson_is_published(lesson_id));

create or replace function public.lesson_progress_keep_keys()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id or new.lesson_id is distinct from old.lesson_id then
    raise exception 'lesson_progress_keys_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger lesson_progress_keep_keys before update on public.lesson_progress
  for each row execute function public.lesson_progress_keep_keys();

create policy "lesson: người đang học đọc bài archived" on public.lesson
  for select to authenticated
  using (status = 'archived' and exists (
    select 1 from public.lesson_progress p
    where p.lesson_id = lesson.id and p.user_id = (select auth.uid())));

create policy "lesson_content: người đang học đọc nội dung bài archived" on public.lesson_content
  for select to authenticated
  using (exists (
    select 1 from public.lesson l
    join public.lesson_progress p on p.lesson_id = l.id and p.user_id = (select auth.uid())
    where l.id = lesson_content.lesson_id and l.status = 'archived'));

-- RPC ----------------------------------------------------------------------------
-- Lỗi nghiệp vụ: errcode P0001, message là mã ổn định (web ánh xạ sang tiếng Việt):
--   not_found, stale_version, invalid_items, invalid_transition, missing_content,
--   checklist_incomplete, missing_source, missing_license, noncommercial_license.
-- Không phải admin: errcode 42501, message forbidden.

create or replace function public.save_lesson_review(
  p_lesson_id uuid, p_version integer, p_items jsonb, p_source text, p_license text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lesson%rowtype;
  v_key text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_lesson from public.lesson where id = p_lesson_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_version is distinct from v_lesson.version then raise exception 'stale_version' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_items) is distinct from 'object' then raise exception 'invalid_items' using errcode = 'P0001'; end if;
  foreach v_key in array array['listened', 'timing', 'translation', 'tests', 'source_license', 'no_internal'] loop
    if jsonb_typeof(p_items -> v_key) is distinct from 'boolean' then raise exception 'invalid_items' using errcode = 'P0001'; end if;
  end loop;
  if not exists (select 1 from public.lesson_content where lesson_id = p_lesson_id and version = p_version) then
    raise exception 'missing_content' using errcode = 'P0001';
  end if;

  -- CHECK của lesson chặn giá trị lạ và chặn bài published mất nguồn/giấy phép thương mại (23514).
  update public.lesson set source = nullif(p_source, ''), license = nullif(p_license, '') where id = p_lesson_id;

  insert into public.lesson_review as r (lesson_id, version, listened, timing, translation, tests, source_license, no_internal, updated_by, updated_at)
  values (p_lesson_id, p_version, (p_items ->> 'listened')::boolean, (p_items ->> 'timing')::boolean,
    (p_items ->> 'translation')::boolean, (p_items ->> 'tests')::boolean, (p_items ->> 'source_license')::boolean,
    (p_items ->> 'no_internal')::boolean, auth.uid(), now())
  on conflict (lesson_id, version) do update set
    listened = excluded.listened, timing = excluded.timing, translation = excluded.translation, tests = excluded.tests,
    source_license = excluded.source_license, no_internal = excluded.no_internal,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
end;
$$;

create or replace function public.publish_lesson(p_lesson_id uuid, p_version integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lesson%rowtype;
  v_review public.lesson_review%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_lesson from public.lesson where id = p_lesson_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_version is distinct from v_lesson.version then raise exception 'stale_version' using errcode = 'P0001'; end if;
  if v_lesson.status not in ('draft', 'archived') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.lesson_content where lesson_id = p_lesson_id and version = p_version) then
    raise exception 'missing_content' using errcode = 'P0001';
  end if;
  select * into v_review from public.lesson_review where lesson_id = p_lesson_id and version = p_version;
  if not found or not (v_review.listened and v_review.timing and v_review.translation and v_review.tests
      and v_review.source_license and v_review.no_internal) then
    raise exception 'checklist_incomplete' using errcode = 'P0001';
  end if;
  if v_lesson.source is null then raise exception 'missing_source' using errcode = 'P0001'; end if;
  if v_lesson.license is null then raise exception 'missing_license' using errcode = 'P0001'; end if;
  if not public.is_commercial_license(v_lesson.license) then raise exception 'noncommercial_license' using errcode = 'P0001'; end if;

  update public.lesson set status = 'published' where id = p_lesson_id;
  insert into public.lesson_status_event (lesson_id, version, from_status, to_status, actor_id, actor_email)
  values (p_lesson_id, p_version, v_lesson.status, 'published', auth.uid(), auth.jwt() ->> 'email');
end;
$$;

create or replace function public.archive_lesson(p_lesson_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lesson%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_lesson from public.lesson where id = p_lesson_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_lesson.status <> 'published' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;

  update public.lesson set status = 'archived' where id = p_lesson_id;
  insert into public.lesson_status_event (lesson_id, version, from_status, to_status, actor_id, actor_email)
  values (p_lesson_id, v_lesson.version, 'published', 'archived', auth.uid(), auth.jwt() ->> 'email');
end;
$$;

revoke execute on function public.save_lesson_review(uuid, integer, jsonb, text, text) from public, anon;
revoke execute on function public.publish_lesson(uuid, integer) from public, anon;
revoke execute on function public.archive_lesson(uuid) from public, anon;
grant execute on function public.save_lesson_review(uuid, integer, jsonb, text, text) to authenticated;
grant execute on function public.publish_lesson(uuid, integer) to authenticated;
grant execute on function public.archive_lesson(uuid) to authenticated;
