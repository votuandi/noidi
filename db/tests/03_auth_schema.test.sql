-- Postgres tự quản lý: phiên/tài khoản ở schema auth chỉ owner đọc ghi; auth.uid()/auth.email() đọc biến phiên.
begin;
select plan(12);

select has_table('auth', 'users', 'auth.users tồn tại');
select has_table('auth', 'sessions', 'auth.sessions tồn tại');
select has_table('auth', 'email_tokens', 'auth.email_tokens tồn tại');
select has_table('auth', 'identities', 'auth.identities tồn tại');
select throws_ok($$insert into auth.users (email) values ('Hoa@Test.local')$$, '23514', null, 'email phải viết thường');

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local');

set local role noidi_app;
set local app.user_id = '';
set local app.user_email = '';
select is(auth.uid(), null, 'khách: auth.uid() là null');
select throws_ok($$select count(*) from auth.users$$, '42501', null, 'noidi_app không đọc auth.users');
select throws_ok($$select count(*) from auth.sessions$$, '42501', null, 'noidi_app không đọc auth.sessions');
select throws_ok($$select count(*) from auth.email_tokens$$, '42501', null, 'noidi_app không đọc auth.email_tokens');
select throws_ok($$insert into auth.sessions (user_id, token_hash, expires_at) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', repeat('a', 64), now() + interval '1 day')$$, '42501', null, 'noidi_app không tự tạo phiên');

set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'a@test.local';
select is(auth.uid(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, 'auth.uid() đọc app.user_id');
select is(auth.email(), 'a@test.local', 'auth.email() đọc app.user_email');
reset role;

select * from finish();
rollback;
