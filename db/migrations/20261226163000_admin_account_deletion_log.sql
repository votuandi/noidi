-- db/migrations/20261226163000_admin_account_deletion_log.sql
-- E07-US05: Nhật ký xóa tài khoản người học do admin thực hiện (chỉ system() ghi, chỉ admin đọc).

create table public.admin_account_deletion_log (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null,
  target_email_masked text not null check (char_length(target_email_masked) between 3 and 254),
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text not null check (char_length(actor_email) between 3 and 254),
  reason text check (reason is null or char_length(reason) <= 200),
  deleted_files integer not null default 0 check (deleted_files >= 0),
  deleted_at timestamptz not null default now()
);

create index admin_account_deletion_log_deleted_at_idx
  on public.admin_account_deletion_log (deleted_at desc);

comment on table public.admin_account_deletion_log is
  'Nhật ký kiểm toán khi admin xóa tài khoản người học hộ người dùng thử; lưu email đã che để không giữ PII sau xóa.';

alter table public.admin_account_deletion_log enable row level security;

create policy admin_account_deletion_log_admin_select
  on public.admin_account_deletion_log
  for select
  to noidi_app
  using (public.is_admin());

grant select on public.admin_account_deletion_log to noidi_app;
