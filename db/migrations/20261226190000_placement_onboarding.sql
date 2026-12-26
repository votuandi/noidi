alter table public.profile
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists onboarding_fit_feedback text
    check (onboarding_fit_feedback is null or onboarding_fit_feedback in ('too_easy', 'just_right', 'too_hard'));

create table public.placement_item (
  id uuid primary key default gen_random_uuid(),
  band text not null unique check (band in ('A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+')),
  lesson_id uuid not null references public.lesson (id) on delete cascade,
  segment_id text not null check (segment_id ~ '^s[1-9][0-9]*$'),
  question text not null check (char_length(trim(question)) between 5 and 300),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 4),
  answer_index integer not null check (answer_index >= 0 and answer_index < jsonb_array_length(options)),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index placement_item_lesson_idx on public.placement_item (lesson_id);

create trigger placement_item_set_updated_at before update on public.placement_item
  for each row execute function public.set_updated_at();

alter table public.placement_item enable row level security;

create policy placement_item_admin_all on public.placement_item
  for all to noidi_app
  using (public.is_admin())
  with check (public.is_admin());

create policy placement_item_learner_select on public.placement_item
  for select to noidi_app
  using (
    exists (
      select 1 from public.lesson l
      where l.id = placement_item.lesson_id and l.status = 'published'
    )
  );

grant select, insert, update, delete on public.placement_item to noidi_app;

create table public.placement_attempt (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal text check (goal is null or goal in ('meetings_work', 'presentations', 'daily_conversation', 'news')),
  daily_minutes integer check (daily_minutes is null or daily_minutes in (10, 15, 20)),
  reminder_time time,
  reminder_enabled boolean not null default false,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  listening_results jsonb not null default '[]'::jsonb,
  speaking_results jsonb not null default '[]'::jsonb,
  stopped_early boolean not null default false,
  highest_band text check (highest_band is null or highest_band in ('A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+')),
  listen_level text check (listen_level is null or listen_level in ('A2', 'B1', 'B2')),
  speak_level text check (speak_level is null or speak_level in ('A2', 'B1', 'B2')),
  skipped_speaking boolean not null default false,
  recommended_lesson_slug text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index placement_attempt_user_idx on public.placement_attempt (user_id, created_at desc);

create trigger placement_attempt_set_updated_at before update on public.placement_attempt
  for each row execute function public.set_updated_at();

alter table public.placement_attempt enable row level security;

create policy placement_attempt_own_all on public.placement_attempt
  for all to noidi_app
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy placement_attempt_admin_select on public.placement_attempt
  for select to noidi_app
  using (public.is_admin());

grant select, insert, update, delete on public.placement_attempt to noidi_app;
