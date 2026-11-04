-- E00-US03 · Bảng lõi của NóiĐi theo docs/plan/03-software-plan.md mục 3.
-- Nội dung bài học: lesson + lesson_content (JSONB, chỉ đọc, có phiên bản).
-- Dữ liệu người dùng: bảng chuẩn hóa, khóa ngoại tới auth.users ON DELETE CASCADE.
-- Mọi bảng bật RLS; chính sách nằm ở migration 20261103120100_rls_and_storage.sql.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Bài học ------------------------------------------------------------------

create table public.lesson (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 1 and 120),
  topic text not null check (topic ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  cefr text not null check (cefr in ('A2', 'B1', 'B2')),
  accent text not null check (accent ~ '^en-[A-Z]{2}$'),
  duration_ms integer not null check (duration_ms > 0),
  wpm integer not null check (wpm between 60 and 250),
  -- Đường dẫn trong bucket `lessons`: {"audio": "<slug>/v<version>/audio.m4a", "video": null}
  media jsonb not null check (jsonb_typeof(media -> 'audio') = 'string'),
  source text not null check (source in ('original-tts', 'original-recorded', 'public-domain', 'cc-licensed')),
  license text not null check (license in ('owned', 'consent', 'contract', 'public-domain', 'cc-by', 'cc-by-sa')),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.lesson is 'Bài học; status draft → published → archived; version là phiên bản nội dung hiện hành.';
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

-- Hồ sơ và tiến độ -----------------------------------------------------------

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

-- Bài kiểm tra ---------------------------------------------------------------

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

-- Luyện nói ------------------------------------------------------------------

create table public.speech_attempt (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lesson (id),
  segment_id text not null check (segment_id ~ '^s[1-9][0-9]*$'),
  mode text not null,
  -- Đường dẫn trong bucket `recordings`: "<user_id>/<tên file>.wav" (khớp recordingPath()); null khi không lưu bản ghi.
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

-- Sổ từ, hoạt động ngày --------------------------------------------------------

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

-- Tham chiếu và báo lỗi chấm ----------------------------------------------------

create table public.vn_error_rule (
  id uuid primary key default gen_random_uuid(),
  match jsonb not null,
  title_vi text not null,
  explain_vi text not null,
  tip_vi text not null,
  drill_segment_ids text[] not null default '{}'
);

comment on table public.vn_error_rule is 'Lỗi phát âm đặc trưng của người Việt; ai cũng đọc, chỉ service role ghi.';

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

-- Bật RLS cho mọi bảng ---------------------------------------------------------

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
