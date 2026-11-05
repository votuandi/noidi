-- E00-US02 · Hồ sơ tự tạo khi đăng ký + vai trò admin.
-- * Mọi user mới trong auth.users có ngay một dòng public.profile (trigger), bất kể đăng nhập bằng đường nào.
-- * Vai trò admin nằm ở bảng riêng public.admin_user: người dùng chỉ đọc được dòng của mình, không ghi được gì;
--   cấp/thu quyền chỉ bằng service role (`npm run admin:grant|admin:revoke -- <email>`).
--   Không đặt vai trò trong profile vì chủ nhân có quyền sửa cả dòng profile.

-- Hồ sơ cho user mới ---------------------------------------------------------------

create or replace function public.handle_new_user()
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

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- User có trước migration này.
insert into public.profile (user_id)
select id from auth.users
on conflict (user_id) do nothing;

-- Vai trò admin ----------------------------------------------------------------------

create table public.admin_user (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text check (note is null or char_length(note) <= 200),
  granted_at timestamptz not null default now()
);

comment on table public.admin_user is 'Tài khoản có vai trò admin. Chỉ service role ghi; người dùng chỉ đọc dòng của mình.';

alter table public.admin_user enable row level security;

create policy "admin_user: chủ nhân đọc" on public.admin_user
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Phòng thủ thêm ngoài RLS: client không có quyền ghi ở mức bảng, anon không có quyền gì.
revoke all on public.admin_user from anon;
revoke insert, update, delete, truncate, references, trigger on public.admin_user from authenticated;

-- Người gọi có phải admin không. Security invoker: chỉ đọc qua RLS dòng của chính người gọi.
create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from public.admin_user where user_id = (select auth.uid()));
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
