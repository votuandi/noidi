begin;
select plan(23);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a-sr@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b-sr@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin-sr@test.local');

insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'test score reports');

insert into public.speech_attempt (id, user_id, lesson_id, segment_id, mode, audio_path) values
  (
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.lesson where slug = 'standup-delay-b1'),
    's1',
    'shadowing',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/reported.wav'
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.lesson where slug = 'standup-delay-b1'),
    's2',
    'shadowing',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/private.wav'
  );

-- 1. Cột mới và ràng buộc check
select is(
  (select count(*)::int from information_schema.columns
   where table_schema = 'public' and table_name = 'score_report'
     and column_name in ('status', 'admin_note', 'reviewed_by', 'reviewed_at', 'phonemes')),
  5,
  'score_report có đủ 5 cột mới'
);

select throws_ok(
  $$insert into public.score_report (attempt_id, user_id, reason, status)
    values ('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'other', 'invalid')$$,
  '23514', null, 'chặn giá trị status không hợp lệ'
);

select throws_ok(
  $$insert into public.score_report (attempt_id, user_id, reason, note)
    values ('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'other', repeat('a', 501))$$,
  '23514', null, 'chặn note dài hơn 500 ký tự'
);

select throws_ok(
  $$insert into public.score_report (attempt_id, user_id, reason, admin_note)
    values ('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'other', repeat('a', 1001))$$,
  '23514', null, 'chặn admin_note dài hơn 1000 ký tự'
);

-- 2. Người học A tạo báo cáo cho attempt của mình, chặn trùng, chặn điền cột admin, chặn UPDATE
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'a-sr@test.local';

select lives_ok(
  $$insert into public.score_report (id, attempt_id, user_id, reason, note, phonemes)
    values ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'correct_marked_wrong', 'Đọc rõ âm cuối', array['θ', 's'])$$,
  'A tạo báo cáo cho attempt của mình thành công'
);

select is(
  (select status from public.score_report where id = '33333333-3333-4333-8333-333333333333'),
  'new',
  'status mặc định là new'
);

select throws_ok(
  $$insert into public.score_report (attempt_id, user_id, reason)
    values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'other')$$,
  '23505', null, 'A bị chặn khi báo cáo trùng cùng attempt_id'
);

select throws_ok(
  $$insert into public.score_report (attempt_id, user_id, reason, status)
    values ('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'other', 'reviewed')$$,
  '42501', null, 'A bị chặn khi tự điền status=reviewed'
);

select throws_ok(
  $$insert into public.score_report (attempt_id, user_id, reason, admin_note)
    values ('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'other', 'giả mạo')$$,
  '42501', null, 'A bị chặn khi tự điền admin_note'
);

update public.score_report
set status = 'reviewed', admin_note = 'hack'
where id = '33333333-3333-4333-8333-333333333333';

select is(
  (select status from public.score_report where id = '33333333-3333-4333-8333-333333333333'),
  'new',
  'A không thể UPDATE status của score_report'
);

select is(
  (select admin_note from public.score_report where id = '33333333-3333-4333-8333-333333333333'),
  null,
  'A không thể UPDATE admin_note của score_report'
);

-- 3. Người học B không đọc được score_report của A và không tạo báo cáo cho attempt của A
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = 'b-sr@test.local';

select is(
  (select count(*)::int from public.score_report where id = '33333333-3333-4333-8333-333333333333'),
  0,
  'B không đọc được score_report của A'
);

select throws_ok(
  $$insert into public.score_report (attempt_id, user_id, reason)
    values ('22222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'other')$$,
  '42501', null, 'B không tạo được score_report cho attempt của A'
);

-- 4. Admin đọc và cập nhật score_report của A
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin-sr@test.local';

select is(
  (select count(*)::int from public.score_report where id = '33333333-3333-4333-8333-333333333333'),
  1,
  'admin đọc được score_report của A'
);

select lives_ok(
  $$update public.score_report
    set status = 'reviewed',
        admin_note = 'Đã nghe lại, chấm hơi khắt khe âm /θ/',
        reviewed_by = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        reviewed_at = now()
    where id = '33333333-3333-4333-8333-333333333333'$$,
  'admin cập nhật được status và admin_note'
);

select is(
  (select status from public.score_report where id = '33333333-3333-4333-8333-333333333333'),
  'reviewed',
  'status đã đổi thành reviewed'
);

select is(
  (select admin_note from public.score_report where id = '33333333-3333-4333-8333-333333333333'),
  'Đã nghe lại, chấm hơi khắt khe âm /θ/',
  'admin_note đã được lưu'
);

select is(
  (select reviewed_by::text from public.score_report where id = '33333333-3333-4333-8333-333333333333'),
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'reviewed_by lưu đúng id admin'
);

-- 5. AC #3: Admin chỉ đọc được speech_attempt có gắn score_report
select is(
  (select count(*)::int from public.speech_attempt where id = '11111111-1111-4111-8111-111111111111'),
  1,
  'admin đọc được speech_attempt có gắn score_report'
);

select is(
  (select count(*)::int from public.speech_attempt where id = '22222222-2222-4222-8222-222222222222'),
  0,
  'admin không đọc được speech_attempt không có score_report'
);

-- 6. Biên bảo mật bổ sung
update public.speech_attempt
set mode = 'tampered'
where id = '11111111-1111-4111-8111-111111111111';

select is(
  (select mode from public.speech_attempt where id = '11111111-1111-4111-8111-111111111111'),
  'shadowing',
  'admin không sửa được speech_attempt của người học A'
);

select throws_ok(
  $$update public.score_report set reason = 'tampered' where id = '33333333-3333-4333-8333-333333333333'$$,
  '42501', null, 'admin không có quyền UPDATE cột reason của score_report'
);

set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = 'b-sr@test.local';

select is(
  public.speech_attempt_has_score_report('11111111-1111-4111-8111-111111111111'),
  false,
  'non-admin gọi speech_attempt_has_score_report luôn trả false'
);

reset role;
select * from finish();
rollback;
