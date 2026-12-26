-- E07-US04: Quyền riêng tư bản ghi — thời điểm người học chọn thời hạn lưu và nhật ký job xóa bản ghi quá hạn.

alter table public.profile
  add column recording_consent_at timestamptz;

comment on column public.profile.recording_consent_at is
  'Thời điểm người học xác nhận lựa chọn lưu bản ghi giọng nói lần đầu; null = chưa chọn.';

create table public.recording_cleanup_run (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null check (status in ('running', 'ok', 'error')),
  deleted_files integer not null default 0 check (deleted_files >= 0),
  cleared_rows integer not null default 0 check (cleared_rows >= 0),
  error_message text
);

create index recording_cleanup_run_started_idx
  on public.recording_cleanup_run (started_at desc);

comment on table public.recording_cleanup_run is
  'Nhật ký tổng hợp từng lần chạy job xóa bản ghi quá hạn (không lưu user_id hay đường dẫn file).';

alter table public.recording_cleanup_run enable row level security;

create policy recording_cleanup_run_admin_select
  on public.recording_cleanup_run
  for select
  to noidi_app
  using (public.is_admin());

grant select on public.recording_cleanup_run to noidi_app;
