begin;
select no_plan();

select has_table('public', 'lesson_session_start', 'có bảng lesson_session_start');
select has_function('public', 'admin_today_session_stats', array['integer'], 'có RPC admin_today_session_stats(integer)');

delete from public.lesson_session_start;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'today-a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'today-b@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'today-admin@test.local')
on conflict (id) do nothing;

insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'today session stats test')
on conflict (user_id) do nothing;

insert into public.lesson (id, slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license, status, version)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'today-session-pub-lesson',
    'Today Session Published Lesson',
    'work',
    'B1',
    'en-US',
    60000,
    130,
    '{}'::jsonb,
    'original-tts',
    'owned',
    'published',
    1
  )
on conflict (id) do update set status = excluded.status;

-- 1. CHECK constraint chặn source không hợp lệ
select throws_ok(
  $$insert into public.lesson_session_start (user_id, lesson_id, source)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '11111111-1111-4111-8111-111111111111',
      'invalid'
    )$$,
  '23514',
  null,
  'lesson_session_start từ chối source ngoài enum'
);

-- Seed 1 bản ghi quá 7 ngày trước (phải bị bỏ qua khi thống kê 7 ngày)
insert into public.lesson_session_start (user_id, lesson_id, source, started_at)
values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '11111111-1111-4111-8111-111111111111',
  'today',
  now() - interval '10 days'
);

-- 2. User A ghi & đọc dòng của mình dưới noidi_app
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'today-a@test.local';

select lives_ok(
  $$insert into public.lesson_session_start (user_id, lesson_id, source)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '11111111-1111-4111-8111-111111111111',
      'today'
    )$$,
  'user A INSERT được lesson_session_start của chính mình'
);

select lives_ok(
  $$insert into public.lesson_session_start (user_id, lesson_id, source)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '11111111-1111-4111-8111-111111111111',
      'library'
    )$$,
  'user A INSERT được lesson_session_start nguồn library'
);

select is(
  (select count(*)::int from public.lesson_session_start where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  3,
  'user A đọc được các dòng lesson_session_start của mình'
);

-- 3. User B không đọc được dòng của A và không ghi thay A
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = 'today-b@test.local';

select is(
  (select count(*)::int from public.lesson_session_start),
  0,
  'user B không thấy lesson_session_start của user A'
);

select throws_ok(
  $$insert into public.lesson_session_start (user_id, lesson_id, source)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '11111111-1111-4111-8111-111111111111',
      'today'
    )$$,
  '42501',
  null,
  'user B không INSERT thay user A được'
);

select lives_ok(
  $$insert into public.lesson_session_start (user_id, lesson_id, source)
    values (
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      '11111111-1111-4111-8111-111111111111',
      'today'
    )$$,
  'user B INSERT được lesson_session_start của chính mình'
);

-- 4. User thường gọi admin_today_session_stats(7) bị chặn 42501
select throws_ok(
  $$select * from public.admin_today_session_stats(7)$$,
  '42501',
  null,
  'user thường không gọi được admin_today_session_stats'
);

-- 5. Admin gọi admin_today_session_stats(7) đếm đúng trong cửa sổ 7 ngày
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'today-admin@test.local';

select is(
  (select today_sessions::int from public.admin_today_session_stats(7)),
  2,
  'admin_today_session_stats(7) đếm đúng 2 phiên từ today trong 7 ngày (bỏ qua dòng 10 ngày trước)'
);

select is(
  (select total_sessions::int from public.admin_today_session_stats(7)),
  3,
  'admin_today_session_stats(7) đếm đúng tổng 3 phiên trong 7 ngày'
);

select * from finish();
rollback;
