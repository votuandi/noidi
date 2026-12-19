alter table public.vn_error_rule
  add column slug text,
  add column status text not null default 'draft' check (status in ('draft', 'approved')),
  add column minimal_pairs jsonb not null default '[]'::jsonb,
  add column drills jsonb not null default '[]'::jsonb,
  add column priority integer not null default 100 check (priority between 1 and 1000),
  add column approved_by uuid references auth.users (id) on delete set null,
  add column approved_at timestamptz,
  add column updated_by uuid references auth.users (id) on delete set null,
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now();

update public.vn_error_rule
set slug = 'rule-' || substr(id::text, 1, 8)
where slug is null;

alter table public.vn_error_rule
  alter column slug set not null,
  add constraint vn_error_rule_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) <= 80),
  add constraint vn_error_rule_slug_unique unique (slug),
  add constraint vn_error_rule_minimal_pairs_array check (jsonb_typeof(minimal_pairs) = 'array'),
  add constraint vn_error_rule_drills_array check (jsonb_typeof(drills) = 'array');

create index vn_error_rule_status_priority_idx on public.vn_error_rule (status, priority, created_at desc);

create trigger vn_error_rule_set_updated_at before update on public.vn_error_rule
  for each row execute function public.set_updated_at();

comment on table public.vn_error_rule is 'Lỗi phát âm đặc trưng của người Việt; người học chỉ đọc luật approved, admin đọc/ghi toàn bộ qua RLS.';

drop policy if exists "vn_error_rule: ai cũng đọc" on public.vn_error_rule;

create policy "vn_error_rule: người học đọc luật đã duyệt" on public.vn_error_rule
  for select to noidi_app
  using (status = 'approved');

create policy "vn_error_rule: admin đọc mọi luật" on public.vn_error_rule
  for select to noidi_app
  using ((select public.is_admin()));

create policy "vn_error_rule: admin thêm" on public.vn_error_rule
  for insert to noidi_app
  with check ((select public.is_admin()));

create policy "vn_error_rule: admin sửa" on public.vn_error_rule
  for update to noidi_app
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "vn_error_rule: admin xóa" on public.vn_error_rule
  for delete to noidi_app
  using ((select public.is_admin()));

grant insert, update, delete on public.vn_error_rule to noidi_app;

create table public.vn_error_rule_match_log (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references public.vn_error_rule (id) on delete cascade,
  matched_at timestamptz not null default now()
);

create index vn_error_rule_match_log_rule_time_idx on public.vn_error_rule_match_log (rule_id, matched_at desc);

comment on table public.vn_error_rule_match_log is 'Log ẩn danh số lần luật lỗi khớp khi người học chấm phát âm; không lưu user_id.';

alter table public.vn_error_rule_match_log enable row level security;

create policy "vn_error_rule_match_log: admin đọc" on public.vn_error_rule_match_log
  for select to noidi_app
  using ((select public.is_admin()));

grant select on public.vn_error_rule_match_log to noidi_app;
