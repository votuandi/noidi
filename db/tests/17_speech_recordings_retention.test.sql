begin;
select plan(16);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'rec-a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'rec-b@test.local');

insert into public.profile (user_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
on conflict (user_id) do nothing;

-- 1. Cột profile.recording_retention_days tồn tại, mặc định 30
select has_column(
  'public', 'profile', 'recording_retention_days',
  'profile có cột recording_retention_days'
);
select col_default_is(
  'public', 'profile', 'recording_retention_days', '30',
  'profile.recording_retention_days mặc định là 30'
);
select is(
  (select recording_retention_days from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  30,
  'dòng profile mới nhận recording_retention_days = 30'
);

-- 2. Chấp nhận 0, 7, 30, 90 và từ chối giá trị ngoài tập cho phép
select lives_ok(
  $$update public.profile set recording_retention_days = 0 where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  'recording_retention_days chấp nhận 0'
);
select lives_ok(
  $$update public.profile set recording_retention_days = 7 where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  'recording_retention_days chấp nhận 7'
);
select lives_ok(
  $$update public.profile set recording_retention_days = 30 where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  'recording_retention_days chấp nhận 30'
);
select lives_ok(
  $$update public.profile set recording_retention_days = 90 where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  'recording_retention_days chấp nhận 90'
);
select throws_ok(
  $$update public.profile set recording_retention_days = 15 where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  '23514', null, 'recording_retention_days từ chối 15'
);
select throws_ok(
  $$update public.profile set recording_retention_days = -1 where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  '23514', null, 'recording_retention_days từ chối -1'
);

-- 3. Cột speech_attempt.audio_expires_at và constraint audio_path is not null or audio_expires_at is null
select has_column(
  'public', 'speech_attempt', 'audio_expires_at',
  'speech_attempt có cột audio_expires_at'
);
select throws_ok(
  $$insert into public.speech_attempt (user_id, lesson_id, segment_id, mode, audio_path, audio_expires_at)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      (select id from public.lesson where slug = 'standup-delay-b1'),
      's1', 'repeat', null, now() + interval '30 days'
    )$$,
  '23514', null, 'chặn audio_expires_at khác null khi audio_path là null'
);

-- 4. RLS speech_attempt: user A tạo và đọc được bản ghi của mình; user B không đọc/sửa/xóa được
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'rec-a@test.local';

select lives_ok(
  $$insert into public.speech_attempt (id, user_id, lesson_id, segment_id, mode, audio_path, audio_expires_at, overall)
    values (
      '11111111-1111-4111-8111-111111111111',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      (select id from public.lesson where slug = 'standup-delay-b1'),
      's1', 'repeat',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/attempt-1.wav',
      now() + interval '30 days',
      82
    )$$,
  'user A tạo speech_attempt có audio_path và audio_expires_at'
);
select is(
  (
    select audio_path
    from public.speech_attempt
    where id = '11111111-1111-4111-8111-111111111111'
      and audio_expires_at is not null
  ),
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/attempt-1.wav',
  'user A đọc được audio_path và audio_expires_at của chính mình'
);

set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = 'rec-b@test.local';

select is(
  (select count(*)::int from public.speech_attempt where id = '11111111-1111-4111-8111-111111111111'),
  0,
  'user B không đọc được speech_attempt của user A'
);

update public.speech_attempt
set audio_path = null, audio_expires_at = null
where id = '11111111-1111-4111-8111-111111111111';

delete from public.speech_attempt
where id = '11111111-1111-4111-8111-111111111111';

reset role;

select is(
  (select count(*)::int from public.speech_attempt where id = '11111111-1111-4111-8111-111111111111'),
  1,
  'user B không xóa được speech_attempt của user A'
);
select is(
  (select audio_path from public.speech_attempt where id = '11111111-1111-4111-8111-111111111111'),
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/attempt-1.wav',
  'user B không sửa được audio_path của user A'
);

select * from finish();
rollback;
