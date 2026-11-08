alter table public.lesson_progress add column content_version integer check (content_version >= 1);
comment on column public.lesson_progress.content_version is
  'Phiên bản nội dung người học đang học dở (E03-US03); null = phiên bản hiện hành. Chỉ điền một lần.';
create function public.save_lesson_content(p_lesson_id uuid, p_version integer, p_payload jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_lesson public.lesson%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_lesson from public.lesson where id = p_lesson_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_version is distinct from v_lesson.version then raise exception 'stale_version' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_payload) is distinct from 'object' or (p_payload ->> 'id') is distinct from v_lesson.slug
     or jsonb_typeof(p_payload -> 'segments') is distinct from 'array' then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  insert into public.lesson_content (lesson_id, version, payload) values (p_lesson_id, v_lesson.version + 1, p_payload);
  update public.lesson set version = v_lesson.version + 1 where id = p_lesson_id;
  return v_lesson.version + 1;
end;
$$;
revoke execute on function public.save_lesson_content(uuid, integer, jsonb) from public;
grant execute on function public.save_lesson_content(uuid, integer, jsonb) to noidi_app;
