-- E00-US02 · Profile tự tạo khi đăng ký; vai trò admin không tự cấp được qua API.
begin;
select plan(22);

-- Cấu trúc ------------------------------------------------------------------------
select has_table('public', 'admin_user', 'admin_user: bảng tồn tại');
select hasnt_column('public', 'profile', 'role', 'profile: không có cột vai trò (chủ nhân sửa được profile)');
select has_trigger('auth', 'users', 'on_auth_user_created', 'auth.users có trigger tạo profile');
select ok(not has_function_privilege('noidi_app', 'public.handle_new_user()', 'execute'), 'noidi_app không gọi được handle_new_user');
select ok(not has_function_privilege('public', 'public.is_admin()', 'execute'), 'PUBLIC không gọi được is_admin (chỉ noidi_app)');

-- Trigger tạo profile ----------------------------------------------------------------
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@test.local');

select is((select count(*)::int from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 1, 'user mới có đúng 1 dòng profile');
select is((select timezone from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 'Asia/Ho_Chi_Minh', 'profile mới có giá trị mặc định');

-- A là admin, B không.
insert into public.admin_user (user_id, note) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'test');

-- B: người dùng thường -------------------------------------------------------------
set local role noidi_app;
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = '';

select is((select count(*)::int from public.admin_user), 0, 'admin_user: B không thấy dòng của A');
select is(public.is_admin(), false, 'is_admin: B không phải admin');
select throws_ok($$insert into public.admin_user (user_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$, '42501', null, 'admin_user: B không tự thêm mình');
select throws_ok($$insert into public.admin_user (user_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') on conflict (user_id) do update set note = 'x'$$, '42501', null, 'admin_user: B không upsert');
select throws_ok($$update public.admin_user set user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', null, 'admin_user: B không sửa dòng nào');
select throws_ok($$delete from public.admin_user$$, '42501', null, 'admin_user: B không xóa dòng nào');
select is((select count(*)::int from public.profile), 1, 'profile: B chỉ thấy dòng của mình');
select is((select count(*)::int from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'profile: B không đọc profile của A');
reset role;

-- A: admin ------------------------------------------------------------------------
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = '';

select is((select count(*)::int from public.admin_user), 1, 'admin_user: A thấy dòng của mình');
select is(public.is_admin(), true, 'is_admin: A là admin');
select throws_ok($$delete from public.admin_user where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$, '42501', null, 'admin_user: admin cũng không tự sửa bảng qua API');
reset role;

-- khách (chưa đăng nhập) -----------------------------------------------------------------------------
set local role noidi_app;
set local app.user_id = '';
set local app.user_email = '';
select is((select count(*)::int from public.admin_user), 0, 'admin_user: khách không thấy dòng nào');
select is(public.is_admin(), false, 'is_admin: khách không phải admin');
reset role;

-- Thu quyền có hiệu lực ngay; xóa user xóa luôn vai trò -----------------------------
delete from public.admin_user where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = '';
select is(public.is_admin(), false, 'is_admin: thu quyền xong A không còn là admin');
reset role;

insert into public.admin_user (user_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
delete from auth.users where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select is((select count(*)::int from public.admin_user where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'xóa user thì xóa dòng admin_user');

select * from finish();
rollback;
