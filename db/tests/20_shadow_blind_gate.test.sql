begin;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'gate-a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'gate-b@test.local');

insert into public.profile (user_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
on conflict (user_id) do nothing;

-- 1. Cột profile.shadow_blind_require_pass tồn tại và mặc định true
select has_column(
  'public', 'profile', 'shadow_blind_require_pass',
  'profile có cột shadow_blind_require_pass'
);
select col_not_null(
  'public', 'profile', 'shadow_blind_require_pass',
  'profile.shadow_blind_require_pass không cho phép null'
);
select col_default_is(
  'public', 'profile', 'shadow_blind_require_pass', 'true',
  'profile.shadow_blind_require_pass mặc định là true'
);
select is(
  (select shadow_blind_require_pass from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  true,
  'dòng profile mới nhận shadow_blind_require_pass = true'
);

-- 2. RLS chủ nhân: user A đọc và cập nhật được false/true
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'gate-a@test.local';

select lives_ok(
  $$update public.profile set shadow_blind_require_pass = false where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  'user A cập nhật được shadow_blind_require_pass thành false'
);
select is(
  (select shadow_blind_require_pass from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  false,
  'user A đọc được shadow_blind_require_pass = false sau khi cập nhật'
);
select lives_ok(
  $$update public.profile set shadow_blind_require_pass = true where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  'user A bật lại được shadow_blind_require_pass thành true'
);

-- 3. RLS người khác: user B không đọc/cập nhật được dòng của user A
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = 'gate-b@test.local';

select is(
  (select count(*)::int from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'user B không đọc được dòng profile của user A'
);

update public.profile
set shadow_blind_require_pass = false
where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

reset role;

select is(
  (select shadow_blind_require_pass from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  true,
  'user B không cập nhật được shadow_blind_require_pass của user A'
);

select * from finish();
rollback;
