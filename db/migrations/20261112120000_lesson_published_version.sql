-- E01-US04: phiên bản người học thấy tách khỏi phiên bản mới nhất; media theo phiên bản; ghi gói nháp.
alter table public.lesson add column published_version integer
  check (published_version is null or (published_version >= 1 and published_version <= version));
comment on column public.lesson.published_version is
  'Phiên bản người học thấy (E01-US04). null = bằng version (dòng cũ/chưa từng có bản nháp mới). version = phiên bản mới nhất admin làm việc.';
update public.lesson set published_version = version where status in ('published', 'archived');

alter table public.lesson_content add column media jsonb
  check (media is null or jsonb_typeof(media -> 'audio') = 'string');
comment on column public.lesson_content.media is 'Đường dẫn media trong kho của phiên bản này; null = dùng lesson.media (dòng cũ).';
update public.lesson_content c set media = l.media from public.lesson l where l.id = c.lesson_id;

-- Chỉ owner (system()/script) gọi: không grant cho noidi_app.
create function public.ingest_lesson_draft(p_payload jsonb, p_media jsonb, p_version integer, p_actor_id uuid, p_actor_email text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_lesson public.lesson%rowtype;
  v_slug text := p_payload ->> 'id';
begin
  if jsonb_typeof(p_payload) is distinct from 'object' or v_slug is null
     or v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) > 80
     or jsonb_typeof(p_payload -> 'segments') is distinct from 'array'
     or jsonb_typeof(p_media -> 'audio') is distinct from 'string'
     or p_version is null or p_version < 1
     or (p_media ->> 'audio') is distinct from (v_slug || '/v' || p_version || '/' || (p_payload #>> '{media,audio}')) then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  select * into v_lesson from public.lesson where slug = v_slug for update;
  if not found then
    if p_version <> 1 then raise exception 'stale_version' using errcode = 'P0001'; end if;
    insert into public.lesson (slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license, status, version, situation)
    values (v_slug, p_payload ->> 'title', p_payload ->> 'topic', p_payload ->> 'cefr', p_payload ->> 'accent',
            (p_payload ->> 'durationMs')::integer, (p_payload ->> 'wpm')::integer, p_media,
            p_payload ->> 'source', p_payload ->> 'license', 'draft', 1, p_payload ->> 'situation')
    returning * into v_lesson;
  else
    if p_version <> v_lesson.version + 1 then raise exception 'stale_version' using errcode = 'P0001'; end if;
    if v_lesson.status = 'published' then
      -- Người học vẫn dùng phiên bản đã xuất bản (metadata, media giữ nguyên) tới khi publish_lesson.
      update public.lesson set published_version = coalesce(published_version, version), version = p_version
      where id = v_lesson.id;
    else
      update public.lesson set version = p_version, status = 'draft',
        title = p_payload ->> 'title', topic = p_payload ->> 'topic', cefr = p_payload ->> 'cefr',
        accent = p_payload ->> 'accent', duration_ms = (p_payload ->> 'durationMs')::integer,
        wpm = (p_payload ->> 'wpm')::integer, situation = p_payload ->> 'situation', media = p_media
      where id = v_lesson.id;
      if v_lesson.status = 'archived' then
        insert into public.lesson_status_event (lesson_id, version, from_status, to_status, actor_id, actor_email)
        values (v_lesson.id, p_version, 'archived', 'draft', p_actor_id, p_actor_email);
      end if;
    end if;
  end if;
  insert into public.lesson_content (lesson_id, version, payload, media) values (v_lesson.id, p_version, p_payload, p_media);
  return p_version;
end;
$$;
revoke execute on function public.ingest_lesson_draft(jsonb, jsonb, integer, uuid, text) from public;

create or replace function public.publish_lesson(p_lesson_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_lesson public.lesson%rowtype;
  v_review public.lesson_review%rowtype;
  v_payload jsonb;
  v_media jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_lesson from public.lesson where id = p_lesson_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_version is distinct from v_lesson.version then raise exception 'stale_version' using errcode = 'P0001'; end if;
  if not (v_lesson.status in ('draft', 'archived') or (v_lesson.status = 'published'
      and v_lesson.published_version is not null and v_lesson.version > v_lesson.published_version)) then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  select payload, media into v_payload, v_media from public.lesson_content where lesson_id = p_lesson_id and version = p_version;
  if not found then raise exception 'missing_content' using errcode = 'P0001'; end if;
  select * into v_review from public.lesson_review where lesson_id = p_lesson_id and version = p_version;
  if not found or not (v_review.listened and v_review.timing and v_review.translation and v_review.tests
      and v_review.source_license and v_review.no_internal) then
    raise exception 'checklist_incomplete' using errcode = 'P0001';
  end if;
  if v_lesson.source is null then raise exception 'missing_source' using errcode = 'P0001'; end if;
  if v_lesson.license is null then raise exception 'missing_license' using errcode = 'P0001'; end if;
  if not public.is_commercial_license(v_lesson.license) then raise exception 'noncommercial_license' using errcode = 'P0001'; end if;

  -- Metadata hiển thị lấy từ phiên bản được xuất bản; payload thiếu trường (dòng cũ) thì giữ giá trị đang có.
  -- source/license do form kiểm duyệt (save_lesson_review) quản lý, không chép từ payload.
  update public.lesson set status = 'published', published_version = p_version,
    title = coalesce(v_payload ->> 'title', title), topic = coalesce(v_payload ->> 'topic', topic),
    cefr = coalesce(v_payload ->> 'cefr', cefr), accent = coalesce(v_payload ->> 'accent', accent),
    duration_ms = coalesce((v_payload ->> 'durationMs')::integer, duration_ms),
    wpm = coalesce((v_payload ->> 'wpm')::integer, wpm),
    situation = coalesce(v_payload ->> 'situation', situation), media = coalesce(v_media, media)
  where id = p_lesson_id;
  insert into public.lesson_status_event (lesson_id, version, from_status, to_status, actor_id, actor_email)
  values (p_lesson_id, p_version, v_lesson.status, 'published', auth.uid(), auth.email());
end;
$$;

create or replace function public.save_lesson_content(p_lesson_id uuid, p_version integer, p_payload jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_lesson public.lesson%rowtype;
  v_media jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_lesson from public.lesson where id = p_lesson_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_version is distinct from v_lesson.version then raise exception 'stale_version' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_payload) is distinct from 'object' or (p_payload ->> 'id') is distinct from v_lesson.slug
     or jsonb_typeof(p_payload -> 'segments') is distinct from 'array' then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  select coalesce(c.media, v_lesson.media) into v_media from public.lesson_content c
  where c.lesson_id = p_lesson_id and c.version = v_lesson.version;
  insert into public.lesson_content (lesson_id, version, payload, media)
  values (p_lesson_id, v_lesson.version + 1, p_payload, coalesce(v_media, v_lesson.media));
  -- Bài đang xuất bản không có bản chờ: sửa phụ đề có hiệu lực ngay (hành vi E03-US03).
  if v_lesson.status = 'published' and coalesce(v_lesson.published_version, v_lesson.version) = v_lesson.version then
    update public.lesson set version = v_lesson.version + 1, published_version = v_lesson.version + 1 where id = p_lesson_id;
  else
    update public.lesson set version = v_lesson.version + 1 where id = p_lesson_id;
  end if;
  return v_lesson.version + 1;
end;
$$;
