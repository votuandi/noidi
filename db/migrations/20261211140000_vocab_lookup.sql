-- E03-US05: Snapshot cho vocab_item, cache nghĩa theo ngữ cảnh câu, bộ đếm ẩn danh, dedup & quota tra từ.

-- 1. Snapshot cho vocab_item (nullable cho dữ liệu cũ)
alter table public.vocab_item
  add column content_version integer check (content_version >= 1),
  add column context_text text check (context_text is null or char_length(context_text) <= 500),
  add column start_ms integer check (start_ms is null or start_ms >= 0),
  add column end_ms integer check (end_ms is null or end_ms > start_ms),
  add column ipa text check (ipa is null or char_length(ipa) <= 120),
  add column meaning_vi text check (meaning_vi is null or char_length(meaning_vi) <= 300),
  add column meaning_source text check (meaning_source in ('approved', 'auto_dict', 'auto_ai')),
  add constraint vocab_item_time_pair check ((start_ms is null) = (end_ms is null));

-- 2. Cache nghĩa theo ngữ cảnh câu (không có danh tính người tra)
create table public.vocab_lookup_cache (
  lesson_id uuid not null references public.lesson (id) on delete cascade,
  content_version integer not null check (content_version >= 1),
  segment_id text not null check (segment_id ~ '^s[1-9][0-9]*$'),
  term_key text not null check (char_length(term_key) between 1 and 60),
  ipa text not null default '' check (char_length(ipa) <= 120),
  meaning_vi text not null check (char_length(meaning_vi) between 1 and 300),
  meaning_source text not null check (meaning_source in ('auto_dict', 'auto_ai')),
  provider_model text not null default '' check (char_length(provider_model) <= 80),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (lesson_id, content_version, segment_id, term_key)
);

-- 3. Bộ đếm tổng hợp theo bài và từ chuẩn hóa (KHÔNG user_id, IP, timestamp sự kiện)
create table public.vocab_lookup_count (
  lesson_id uuid not null references public.lesson (id) on delete cascade,
  term_key text not null check (char_length(term_key) between 1 and 60),
  display_term text not null check (char_length(display_term) between 1 and 60),
  lookup_count integer not null default 0 check (lookup_count >= 0),
  primary key (lesson_id, term_key)
);

-- 4. Idempotency TTL chống đếm trùng khi retry (KHÔNG user_id, term, câu)
create table public.vocab_lookup_dedup (
  request_hash text primary key check (char_length(request_hash) = 64),
  expires_at timestamptz not null
);
create index vocab_lookup_dedup_expires_idx on public.vocab_lookup_dedup (expires_at);

-- 5. Quota tạm cache-miss theo phút/người (KHÔNG lưu từ hay câu)
create table public.vocab_lookup_quota (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket timestamptz not null,
  miss_count integer not null default 0 check (miss_count >= 0),
  primary key (user_id, bucket)
);

-- RLS cho 4 bảng mới
alter table public.vocab_lookup_cache enable row level security;
alter table public.vocab_lookup_count enable row level security;
alter table public.vocab_lookup_dedup enable row level security;
alter table public.vocab_lookup_quota enable row level security;

-- Chỉ cho noidi_app đọc vocab_lookup_cache (bài đã xuất bản hoặc admin); không cấp ghi trực tiếp.
grant select on public.vocab_lookup_cache to noidi_app;
create policy vocab_lookup_cache_select on public.vocab_lookup_cache
  for select to noidi_app
  using (public.lesson_is_published(lesson_id) or (select public.is_admin()));

-- Ba bảng nội bộ chỉ truy cập qua RPC security definer; policy chặn tường minh cho noidi_app.
create policy vocab_lookup_count_deny on public.vocab_lookup_count
  for all to noidi_app using (false) with check (false);
create policy vocab_lookup_dedup_deny on public.vocab_lookup_dedup
  for all to noidi_app using (false) with check (false);
create policy vocab_lookup_quota_deny on public.vocab_lookup_quota
  for all to noidi_app using (false) with check (false);

-- 4 RPC security definer
create function public.upsert_vocab_lookup_cache(
  p_lesson_id uuid,
  p_content_version integer,
  p_segment_id text,
  p_term_key text,
  p_ipa text,
  p_meaning_vi text,
  p_meaning_source text,
  p_provider_model text,
  p_ttl_days integer default 30
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_published_version integer;
begin
  if auth.uid() is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_content_version is null or p_content_version < 1 then
    raise exception 'invalid_version' using errcode = 'P0001';
  end if;
  if p_meaning_source is null or p_meaning_source not in ('auto_dict', 'auto_ai') then
    raise exception 'invalid_source' using errcode = 'P0001';
  end if;
  if p_ttl_days is null or p_ttl_days < 1 or p_ttl_days > 90 then
    raise exception 'invalid_ttl' using errcode = 'P0001';
  end if;

  select coalesce(l.published_version, l.version) into v_published_version
  from public.lesson l
  where l.id = p_lesson_id and l.status = 'published';

  if not found or p_content_version > v_published_version then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  insert into public.vocab_lookup_cache (
    lesson_id, content_version, segment_id, term_key,
    ipa, meaning_vi, meaning_source, provider_model,
    expires_at, updated_at
  )
  values (
    p_lesson_id, p_content_version, p_segment_id, p_term_key,
    coalesce(p_ipa, ''), p_meaning_vi, p_meaning_source, coalesce(p_provider_model, ''),
    now() + make_interval(days => p_ttl_days), now()
  )
  on conflict (lesson_id, content_version, segment_id, term_key) do update set
    ipa = excluded.ipa,
    meaning_vi = excluded.meaning_vi,
    meaning_source = excluded.meaning_source,
    provider_model = excluded.provider_model,
    expires_at = excluded.expires_at,
    updated_at = now();
end;
$$;

create function public.record_vocab_lookup(
  p_lesson_id uuid,
  p_term_key text,
  p_display_term text,
  p_request_hash text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer := 0;
begin
  if auth.uid() is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if not public.lesson_is_published(p_lesson_id) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  delete from public.vocab_lookup_dedup where expires_at <= now();

  insert into public.vocab_lookup_dedup (request_hash, expires_at)
  values (p_request_hash, now() + interval '15 minutes')
  on conflict (request_hash) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return false;
  end if;

  insert into public.vocab_lookup_count (lesson_id, term_key, display_term, lookup_count)
  values (p_lesson_id, p_term_key, p_display_term, 1)
  on conflict (lesson_id, term_key) do update set
    lookup_count = public.vocab_lookup_count.lookup_count + 1;

  return true;
end;
$$;

create function public.consume_vocab_lookup_quota(p_limit integer default 20)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_bucket timestamptz := date_trunc('minute', now());
  v_count integer;
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'invalid_limit' using errcode = 'P0001';
  end if;

  delete from public.vocab_lookup_quota
  where user_id = v_uid and bucket < now() - interval '5 minutes';

  insert into public.vocab_lookup_quota (user_id, bucket, miss_count)
  values (v_uid, v_bucket, 1)
  on conflict (user_id, bucket) do update set
    miss_count = public.vocab_lookup_quota.miss_count + 1
  where public.vocab_lookup_quota.miss_count < p_limit
  returning miss_count into v_count;

  return v_count is not null;
end;
$$;

create function public.admin_vocab_lookup_counts(p_slug text)
returns table (
  term_key text,
  display_term text,
  lookup_count integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select c.term_key, c.display_term, c.lookup_count
  from public.vocab_lookup_count c
  join public.lesson l on l.id = c.lesson_id
  where l.slug = p_slug
  order by c.lookup_count desc, c.term_key asc;
end;
$$;

revoke all on function public.upsert_vocab_lookup_cache(uuid, integer, text, text, text, text, text, text, integer) from public;
revoke all on function public.record_vocab_lookup(uuid, text, text, text) from public;
revoke all on function public.consume_vocab_lookup_quota(integer) from public;
revoke all on function public.admin_vocab_lookup_counts(text) from public;

grant execute on function public.upsert_vocab_lookup_cache(uuid, integer, text, text, text, text, text, text, integer) to noidi_app;
grant execute on function public.record_vocab_lookup(uuid, text, text, text) to noidi_app;
grant execute on function public.consume_vocab_lookup_quota(integer) to noidi_app;
grant execute on function public.admin_vocab_lookup_counts(text) to noidi_app;
