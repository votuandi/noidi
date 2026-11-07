-- Baseline Postgres của NóiĐi (2026-11-07): gộp 6 migration thời Supabase (E00-US02, E00-US03, E01-US05,
-- E01-US08, E02-US02) thành một file chạy trên Postgres 17 thuần. Quyết định: docs/adr/0003-postgres-tu-quan-ly.md.
--
-- Mô hình phân quyền:
--   * Owner của schema (role chạy migration, ví dụ `noidi`) bỏ qua RLS — tương đương service role cũ. Chỉ dùng ở
--     server cho việc hệ thống: đăng nhập/phiên (schema auth), script, pipeline, RPC security definer.
--   * `noidi_app`: role của mọi truy vấn thay mặt người học/admin. Server mở transaction, `set local role noidi_app`
--     và đặt `app.user_id` / `app.user_email` (src/lib/db/index.ts → withUser). Không có user thì app.user_id rỗng
--     (tương đương anon cũ). RLS + GRANT tường minh giới hạn role này.
--   * auth.uid() / auth.email() đọc hai biến trên, nên policy và RPC giữ nguyên cách viết thời Supabase.
--   * Mỗi bảng mới trong public: bật RLS, viết policy `to noidi_app`, GRANT tường minh (mặc định role không có quyền gì).

-- Role và schema -----------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'noidi_app') then
    -- nologin: server dùng `set local role`. Môi trường nào cần đăng nhập thẳng bằng role này thì tự `alter role`.
    create role noidi_app nologin;
  end if;
end;
$$;

-- Role chạy migration phải được `set role noidi_app` (superuser thì vốn được; role thường cần quyền thành viên).
do $$
begin
  if not pg_has_role(current_user, 'noidi_app', 'member') then
    execute format('grant noidi_app to %I', current_user);
  end if;
end;
$$;

create schema auth;
revoke all on schema auth from public;
grant usage on schema auth to noidi_app;

revoke all on schema public from public;
grant usage on schema public to noidi_app;

create function auth.uid()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid;
$$;

create function auth.email()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('app.user_email', true), '');
$$;

revoke execute on function auth.uid(), auth.email() from public;
grant execute on function auth.uid(), auth.email() to noidi_app;

-- Tài khoản và phiên (chỉ owner đọc/ghi; noidi_app không có quyền trên bảng nào trong schema auth) --------------

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table auth.users is 'Tài khoản. Email luôn chữ thường; một email một tài khoản (Google và email cùng địa chỉ dùng chung).';

create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('email', 'google')),
  provider_user_id text not null check (char_length(provider_user_id) between 1 and 255),
  email text,
  created_at timestamptz not null default now(),
  last_sign_in_at timestamptz,
  unique (provider, provider_user_id)
);

create index identities_user_idx on auth.identities (user_id);

create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- SHA-256 (hex) của token trong cookie; DB không giữ token gốc.
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  user_agent text check (char_length(user_agent) <= 512)
);

create index sessions_user_idx on auth.sessions (user_id);
create index sessions_expires_idx on auth.sessions (expires_at);

create table auth.email_tokens (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  -- HMAC-SHA256 (hex, khóa AUTH_SECRET) của mã 6 số và của token trong link; dùng một trong hai là tiêu cả dòng.
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  link_hash text not null unique check (link_hash ~ '^[0-9a-f]{64}$'),
  attempts integer not null default 0 check (attempts >= 0),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index email_tokens_email_idx on auth.email_tokens (email, created_at desc);

revoke all on all tables in schema auth from public;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger users_set_updated_at before update on auth.users
  for each row execute function public.set_updated_at();

-- Bài học --------------------------------------------------------------------------

create function public.is_commercial_license(p_license text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_license in ('owned', 'consent', 'contract', 'public-domain', 'cc-by', 'cc-by-sa'), false);
$$;

create table public.lesson (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 1 and 120),
  topic text not null check (topic ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  cefr text not null check (cefr in ('A2', 'B1', 'B2')),
  accent text not null check (accent ~ '^en-[A-Z]{2}$'),
  duration_ms integer not null check (duration_ms > 0),
  wpm integer not null check (wpm between 60 and 250),
  -- Đường dẫn trong kho `lessons`: {"audio": "<slug>/v<version>/audio.m4a", "video": null}; URL công khai /media/lessons/<đường dẫn>.
  media jsonb not null check (jsonb_typeof(media -> 'audio') = 'string'),
  -- source/license được trống khi nháp; bài published phải có nguồn và giấy phép dùng thương mại.
  -- Bốn giá trị NC/ND chỉ để ghi nhận và chặn xuất bản kèm lý do; schema gói bài không có chúng.
  source text check (source in ('original-tts', 'original-recorded', 'public-domain', 'cc-licensed')),
  license text constraint lesson_license_check check (license in (
    'owned', 'consent', 'contract', 'public-domain', 'cc-by', 'cc-by-sa',
    'cc-by-nc', 'cc-by-nd', 'cc-by-nc-sa', 'cc-by-nc-nd')),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  situation text check (char_length(situation) between 1 and 160),
  constraint lesson_published_licensed check (
    status <> 'published' or (source is not null and public.is_commercial_license(license)))
);

comment on table public.lesson is 'Bài học; status draft → published → archived; version là phiên bản nội dung hiện hành.';
comment on column public.lesson.situation is 'Tình huống tiếng Việt (1–160 ký tự) hiện trên thẻ Thư viện; null thì thẻ ẩn dòng này.';
create index lesson_library_idx on public.lesson (status, topic, cefr, accent, duration_ms);
create trigger lesson_set_updated_at before update on public.lesson
  for each row execute function public.set_updated_at();

create table public.lesson_content (
  lesson_id uuid not null references public.lesson (id) on delete cascade,
  version integer not null check (version >= 1),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (lesson_id, version)
);

comment on table public.lesson_content is 'Gói bài theo packages/lesson-schema; mỗi lần sửa tạo phiên bản mới, không sửa tại chỗ.';

-- Hồ sơ và tiến độ -------------------------------------------------------------------

create table public.profile (
  user_id uuid primary key references auth.users (id) on delete cascade,
  listen_level text check (listen_level in ('A2', 'B1', 'B2')),
  speak_level text check (speak_level in ('A2', 'B1', 'B2')),
  goal text,
  daily_minutes integer check (daily_minutes > 0),
  timezone text not null default 'Asia/Ho_Chi_Minh',
  reminder_time time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profile_set_updated_at before update on public.profile
  for each row execute function public.set_updated_at();

create table public.lesson_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lesson (id),
  step text not null,
  position_ms integer not null default 0 check (position_ms >= 0),
  listen_passes integer not null default 0 check (listen_passes >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);
create trigger lesson_progress_set_updated_at before update on public.lesson_progress
  for each row execute function public.set_updated_at();

-- Bài kiểm tra -----------------------------------------------------------------------

create table public.test_attempt (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lesson (id),
  type text not null check (type in ('mcq', 'gap', 'dictation')),
  answers jsonb not null,
  score numeric(5, 2) not null check (score between 0 and 100),
  created_at timestamptz not null default now()
);

create index test_attempt_user_lesson_idx on public.test_attempt (user_id, lesson_id);
create index test_attempt_lesson_idx on public.test_attempt (lesson_id);

create table public.summary_attempt (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lesson (id),
  text text not null,
  lang text not null check (lang in ('vi', 'en')),
  score numeric(5, 2) check (score between 0 and 100),
  rubric jsonb,
  feedback jsonb,
  model text,
  created_at timestamptz not null default now()
);

create index summary_attempt_user_lesson_idx on public.summary_attempt (user_id, lesson_id);
create index summary_attempt_lesson_idx on public.summary_attempt (lesson_id);

-- Luyện nói --------------------------------------------------------------------------

create table public.speech_attempt (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lesson (id),
  segment_id text not null check (segment_id ~ '^s[1-9][0-9]*$'),
  mode text not null,
  -- Đường dẫn trong kho `recordings`: "<user_id>/<tên file>.wav" (khớp recordingPath()); null khi không lưu bản ghi.
  audio_path text check (audio_path is null or audio_path ~ ('^' || user_id::text || '/[A-Za-z0-9_-][A-Za-z0-9._-]*\.wav$')),
  overall numeric(5, 2) check (overall between 0 and 100),
  accuracy numeric(5, 2) check (accuracy between 0 and 100),
  fluency numeric(5, 2) check (fluency between 0 and 100),
  completeness numeric(5, 2) check (completeness between 0 and 100),
  prosody numeric(5, 2) check (prosody between 0 and 100),
  words jsonb,
  raw jsonb,
  created_at timestamptz not null default now()
);

create index speech_attempt_user_lesson_idx on public.speech_attempt (user_id, lesson_id);
create index speech_attempt_lesson_idx on public.speech_attempt (lesson_id);

create table public.phoneme_stat (
  user_id uuid not null references auth.users (id) on delete cascade,
  phoneme text not null,
  attempts integer not null default 0 check (attempts >= 0),
  avg_score numeric(5, 2) not null default 0 check (avg_score between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, phoneme)
);

create trigger phoneme_stat_set_updated_at before update on public.phoneme_stat
  for each row execute function public.set_updated_at();

-- Sổ từ, hoạt động ngày ----------------------------------------------------------------

create table public.vocab_item (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  term text not null check (char_length(term) > 0),
  lesson_id uuid references public.lesson (id),
  segment_id text check (segment_id ~ '^s[1-9][0-9]*$'),
  ease numeric(4, 2) not null default 2.5 check (ease >= 1.3),
  interval_days integer not null default 0 check (interval_days >= 0),
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index vocab_item_user_due_idx on public.vocab_item (user_id, due_at);
create index vocab_item_lesson_idx on public.vocab_item (lesson_id);

create table public.daily_activity (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  minutes integer not null default 0 check (minutes >= 0),
  sentences_shadowed integer not null default 0 check (sentences_shadowed >= 0),
  lessons_done integer not null default 0 check (lessons_done >= 0),
  primary key (user_id, date)
);

-- Tham chiếu và báo lỗi chấm --------------------------------------------------------------

create table public.vn_error_rule (
  id uuid primary key default gen_random_uuid(),
  match jsonb not null,
  title_vi text not null,
  explain_vi text not null,
  tip_vi text not null,
  drill_segment_ids text[] not null default '{}'
);

comment on table public.vn_error_rule is 'Lỗi phát âm đặc trưng của người Việt; ai cũng đọc, chỉ owner (server/script) ghi.';

create table public.score_report (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.speech_attempt (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null,
  note text,
  created_at timestamptz not null default now()
);

create index score_report_attempt_idx on public.score_report (attempt_id);
create index score_report_user_idx on public.score_report (user_id);

-- Vai trò admin --------------------------------------------------------------------------
-- Bảng riêng: chủ nhân sửa được cả dòng profile nên không đặt vai trò ở đó.
-- Cấp/thu quyền chỉ bằng owner (`npm run admin:grant|admin:revoke -- <email>`).

create table public.admin_user (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text check (note is null or char_length(note) <= 200),
  granted_at timestamptz not null default now()
);

comment on table public.admin_user is 'Tài khoản có vai trò admin. Chỉ owner ghi; người dùng chỉ đọc dòng của mình.';

-- Người gọi có phải admin không. Security invoker: noidi_app chỉ đọc qua RLS dòng của chính mình.
create function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from public.admin_user where user_id = (select auth.uid()));
$$;

-- Hồ sơ tự tạo khi có tài khoản mới, bất kể đăng nhập bằng đường nào.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profile (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Kiểm duyệt và lịch sử trạng thái (E01-US05) -----------------------------------------------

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

-- Security definer để không đi qua RLS của lesson (policy archived của lesson đọc lesson_progress → đệ quy).
create function public.lesson_is_published(p_lesson_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.lesson where id = p_lesson_id and status = 'published');
$$;

-- Policy đọc bài archived tin vào lesson_progress, nên không đổi được lesson_id/user_id của dòng đã có.
create function public.lesson_progress_keep_keys()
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

-- RLS ----------------------------------------------------------------------------------------

alter table public.lesson enable row level security;
alter table public.lesson_content enable row level security;
alter table public.profile enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.test_attempt enable row level security;
alter table public.summary_attempt enable row level security;
alter table public.speech_attempt enable row level security;
alter table public.phoneme_stat enable row level security;
alter table public.vocab_item enable row level security;
alter table public.daily_activity enable row level security;
alter table public.vn_error_rule enable row level security;
alter table public.score_report enable row level security;
alter table public.admin_user enable row level security;
alter table public.lesson_review enable row level security;
alter table public.lesson_status_event enable row level security;

-- Bài học: ai cũng đọc bài published; admin đọc mọi bài; người đang học dở đọc được bài archived.
-- Policy SELECT cộng dồn (OR): truy vấn phía người học phải tự lọc status = 'published'.
create policy "lesson: đọc bài published" on public.lesson
  for select to noidi_app
  using (status = 'published');

create policy "lesson: admin đọc mọi bài" on public.lesson
  for select to noidi_app
  using ((select public.is_admin()));

create policy "lesson: người đang học đọc bài archived" on public.lesson
  for select to noidi_app
  using (status = 'archived' and exists (
    select 1 from public.lesson_progress p
    where p.lesson_id = lesson.id and p.user_id = (select auth.uid())));

create policy "lesson_content: đọc nội dung bài published" on public.lesson_content
  for select to noidi_app
  using (exists (
    select 1 from public.lesson l
    where l.id = lesson_content.lesson_id and l.status = 'published'
  ));

create policy "lesson_content: admin đọc mọi nội dung" on public.lesson_content
  for select to noidi_app
  using ((select public.is_admin()));

create policy "lesson_content: người đang học đọc nội dung bài archived" on public.lesson_content
  for select to noidi_app
  using (exists (
    select 1 from public.lesson l
    join public.lesson_progress p on p.lesson_id = l.id and p.user_id = (select auth.uid())
    where l.id = lesson_content.lesson_id and l.status = 'archived'));

create policy "vn_error_rule: ai cũng đọc" on public.vn_error_rule
  for select to noidi_app
  using (true);

-- Dữ liệu người dùng: đủ bốn thao tác cho chủ nhân (lesson_progress thêm riêng bên dưới).
do $$
declare
  t text;
begin
  foreach t in array array[
    'profile', 'lesson_progress', 'test_attempt', 'summary_attempt', 'speech_attempt',
    'phoneme_stat', 'vocab_item', 'daily_activity'
  ] loop
    execute format(
      'create policy %I on public.%I for select to noidi_app using ((select auth.uid()) = user_id)',
      t || ': chủ nhân đọc', t);
    if t <> 'lesson_progress' then
      execute format(
        'create policy %I on public.%I for insert to noidi_app with check ((select auth.uid()) = user_id)',
        t || ': chủ nhân thêm', t);
    end if;
    execute format(
      'create policy %I on public.%I for update to noidi_app using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t || ': chủ nhân sửa', t);
    execute format(
      'create policy %I on public.%I for delete to noidi_app using ((select auth.uid()) = user_id)',
      t || ': chủ nhân xóa', t);
  end loop;
end;
$$;

create policy "lesson_progress: chủ nhân thêm cho bài published" on public.lesson_progress
  for insert to noidi_app
  with check ((select auth.uid()) = user_id and public.lesson_is_published(lesson_id));

-- Báo chấm sai: chỉ đọc và thêm, chỉ cho lượt chấm của chính mình.
create policy "score_report: chủ nhân đọc" on public.score_report
  for select to noidi_app
  using ((select auth.uid()) = user_id);

create policy "score_report: chủ nhân thêm" on public.score_report
  for insert to noidi_app
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.speech_attempt a
      where a.id = score_report.attempt_id and a.user_id = (select auth.uid())
    )
  );

create policy "admin_user: chủ nhân đọc" on public.admin_user
  for select to noidi_app
  using ((select auth.uid()) = user_id);

create policy "lesson_review: admin đọc" on public.lesson_review
  for select to noidi_app using ((select public.is_admin()));
create policy "lesson_status_event: admin đọc" on public.lesson_status_event
  for select to noidi_app using ((select public.is_admin()));

-- RPC duyệt/xuất bản/gỡ bài ----------------------------------------------------------------------
-- Lỗi nghiệp vụ: errcode P0001, message là mã ổn định (web ánh xạ sang tiếng Việt):
--   not_found, stale_version, invalid_items, invalid_transition, missing_content,
--   checklist_incomplete, missing_source, missing_license, noncommercial_license.
-- Không phải admin: errcode 42501, message forbidden.

create function public.save_lesson_review(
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

create function public.publish_lesson(p_lesson_id uuid, p_version integer)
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
  values (p_lesson_id, p_version, v_lesson.status, 'published', auth.uid(), auth.email());
end;
$$;

create function public.archive_lesson(p_lesson_id uuid)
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
  values (p_lesson_id, v_lesson.version, 'published', 'archived', auth.uid(), auth.email());
end;
$$;

-- Quyền của noidi_app (mặc định: không gì cả) -----------------------------------------------------

grant select on public.lesson, public.lesson_content, public.vn_error_rule, public.admin_user,
  public.lesson_review, public.lesson_status_event to noidi_app;
grant select, insert, update, delete on public.profile, public.lesson_progress, public.test_attempt,
  public.summary_attempt, public.speech_attempt, public.phoneme_stat, public.vocab_item, public.daily_activity to noidi_app;
grant select, insert on public.score_report to noidi_app;

revoke execute on all functions in schema public from public;
grant execute on function public.is_admin(), public.is_commercial_license(text), public.lesson_is_published(uuid),
  public.save_lesson_review(uuid, integer, jsonb, text, text), public.publish_lesson(uuid, integer),
  public.archive_lesson(uuid) to noidi_app;
