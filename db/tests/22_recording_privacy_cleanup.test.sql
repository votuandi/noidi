begin;
select plan(24);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a-privacy@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b-privacy@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin-privacy@test.local');

insert into public.profile (user_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
on conflict (user_id) do nothing;

insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'test recording cleanup');

-- Chèn bằng owner, giống job dọn bản ghi chạy qua system()
insert into public.recording_cleanup_run (id, status, deleted_files, cleared_rows, finished_at) values
  ('11111111-1111-4111-8111-111111111111', 'ok', 3, 3, now());

-- 1. profile.recording_consent_at
select has_column('public', 'profile', 'recording_consent_at', 'profile có cột recording_consent_at');
select is(
  (select recording_consent_at from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  null::timestamptz,
  'recording_consent_at mặc định null'
);
select is(
  (select relrowsecurity from pg_class where oid = 'public.recording_cleanup_run'::regclass),
  true,
  'recording_cleanup_run bật RLS'
);
select throws_ok(
  $$insert into public.recording_cleanup_run (status) values ('khac')$$,
  '23514', null, 'chặn status ngoài running/ok/error'
);

set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'a-privacy@test.local';

update public.profile set recording_consent_at = now()
where user_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

select isnt(
  (select recording_consent_at from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  null::timestamptz,
  'A cập nhật được recording_consent_at của mình'
);

-- 2. Người học thường không đọc, không ghi được recording_cleanup_run
select is(
  (select count(*)::int from public.recording_cleanup_run), 0,
  'người học thường thấy 0 dòng recording_cleanup_run'
);
select throws_ok(
  $$insert into public.recording_cleanup_run (status) values ('ok')$$,
  '42501', null, 'người học thường không INSERT được'
);
select throws_ok(
  $$update public.recording_cleanup_run set deleted_files = 0$$,
  '42501', null, 'người học thường không UPDATE được'
);
select throws_ok(
  $$delete from public.recording_cleanup_run$$,
  '42501', null, 'người học thường không DELETE được'
);

-- Admin chỉ đọc
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin-privacy@test.local';

select is(
  (select deleted_files from public.recording_cleanup_run where id = '11111111-1111-4111-8111-111111111111'), 3,
  'admin đọc được dòng nhật ký'
);
select throws_ok(
  $$insert into public.recording_cleanup_run (status) values ('ok')$$,
  '42501', null, 'admin không INSERT được'
);
select throws_ok(
  $$update public.recording_cleanup_run set deleted_files = 0$$,
  '42501', null, 'admin không UPDATE được'
);
select throws_ok(
  $$delete from public.recording_cleanup_run$$,
  '42501', null, 'admin không DELETE được'
);

reset role;

select is(
  (select recording_consent_at from public.profile where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  null::timestamptz,
  'A không cập nhật được recording_consent_at của B'
);

-- 3. Xóa auth.users kéo theo mọi dữ liệu của người đó
insert into public.speech_attempt (user_id, lesson_id, segment_id, mode, audio_path, audio_expires_at, overall)
select u.id, l.id, 's1', 'repeat', u.id::text || '/a.wav', now() + interval '30 days', 80
from auth.users u, public.lesson l
where l.slug = 'standup-delay-b1' and u.email in ('a-privacy@test.local', 'b-privacy@test.local');

insert into public.vocab_item (user_id, term, lesson_id)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'blocker', id from public.lesson where slug = 'standup-delay-b1';

insert into public.lesson_progress (user_id, lesson_id, step)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'listen' from public.lesson where slug = 'standup-delay-b1';

insert into auth.sessions (user_id, token_hash, expires_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', repeat('a', 64), now() + interval '1 day');

select is(
  (select (select count(*) from public.speech_attempt where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
        + (select count(*) from public.vocab_item where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
        + (select count(*) from public.lesson_progress where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
        + (select count(*) from auth.sessions where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'))::int,
  4,
  'A có đủ dữ liệu mẫu trước khi xóa tài khoản'
);

select lives_ok(
  $$delete from auth.users where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  'xóa được auth.users của A'
);

select is((select count(*)::int from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'cascade profile');
select is((select count(*)::int from public.speech_attempt where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'cascade speech_attempt');
select is((select count(*)::int from public.vocab_item where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'cascade vocab_item');
select is((select count(*)::int from public.lesson_progress where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'cascade lesson_progress');
select is((select count(*)::int from auth.sessions where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'cascade auth.sessions');

select is(
  (select count(*)::int from public.speech_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1,
  'dữ liệu của B còn nguyên'
);
select is(
  (select count(*)::int from auth.users where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1,
  'tài khoản B còn nguyên'
);

-- Mọi khóa ngoại user_id tới auth.users đều cascade (bảng mới quên cascade sẽ làm hỏng xóa tài khoản)
select is(
  (select count(*)::int
   from pg_constraint c
   join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
   where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
     and a.attname = 'user_id' and c.confdeltype <> 'c'),
  0,
  'mọi cột user_id trỏ tới auth.users đều on delete cascade'
);

select * from finish();
rollback;
