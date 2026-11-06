begin;
select plan(55);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@test.local');

-- Trigger on_auth_user_created (E00-US02) đã tạo profile cho mỗi user.
update public.profile set goal = 'ban-dau'
where user_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.lesson_progress (user_id, lesson_id, step) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 'listening'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 'listening');
insert into public.test_attempt (user_id, lesson_id, type, answers, score) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 'mcq', '{}'::jsonb, 80),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 'mcq', '{}'::jsonb, 80);
insert into public.summary_attempt (user_id, lesson_id, text, lang) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 'Initial summary', 'en'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 'Initial summary', 'en');
insert into public.speech_attempt (id, user_id, lesson_id, segment_id, mode) values
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 's1', 'shadowing'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 's1', 'shadowing');
insert into public.phoneme_stat (user_id, phoneme, attempts) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 't', 1),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 't', 1);
insert into public.vocab_item (user_id, term) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'initial'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'initial');
insert into public.daily_activity (user_id, date, minutes) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '2026-11-03', 10),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '2026-11-03', 10);
insert into public.score_report (attempt_id, user_id, reason)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Điểm chưa đúng');

-- profile
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.profile), 1, 'profile: A chỉ thấy dòng của mình');
select is((select count(*)::int from public.profile where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'profile: A không đọc dòng của B');
select throws_ok($$insert into public.profile (user_id, goal) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'ban-dau')$$, '42501', null, 'profile: A không thêm dòng cho B');
update public.profile set goal = 'da-sua' where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.profile where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
reset role;
select is((select count(*)::int from public.profile where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'profile: A không xóa được dòng của B');
select is((select goal from public.profile where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 'ban-dau', 'profile: A không sửa được dòng của B');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.profile), 0, 'profile: anon không đọc được');
reset role;

-- lesson_progress
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.lesson_progress), 1, 'lesson_progress: A chỉ thấy dòng của mình');
select is((select count(*)::int from public.lesson_progress where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'lesson_progress: A không đọc dòng của B');
select throws_ok($$insert into public.lesson_progress (user_id, lesson_id, step) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 'listening')$$, '42501', null, 'lesson_progress: A không thêm dòng cho B');
update public.lesson_progress set step = 'changed' where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.lesson_progress where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
reset role;
select is((select count(*)::int from public.lesson_progress where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'lesson_progress: A không xóa được dòng của B');
select is((select step from public.lesson_progress where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 'listening', 'lesson_progress: A không sửa được dòng của B');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.lesson_progress), 0, 'lesson_progress: anon không đọc được');
reset role;

-- test_attempt
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.test_attempt), 1, 'test_attempt: A chỉ thấy dòng của mình');
select is((select count(*)::int from public.test_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'test_attempt: A không đọc dòng của B');
select throws_ok($$insert into public.test_attempt (user_id, lesson_id, type, answers, score) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 'mcq', '{}'::jsonb, 80)$$, '42501', null, 'test_attempt: A không thêm dòng cho B');
update public.test_attempt set score = 0 where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.test_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
reset role;
select is((select count(*)::int from public.test_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'test_attempt: A không xóa được dòng của B');
select is((select score from public.test_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 80::numeric, 'test_attempt: A không sửa được dòng của B');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.test_attempt), 0, 'test_attempt: anon không đọc được');
reset role;

-- summary_attempt
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.summary_attempt), 1, 'summary_attempt: A chỉ thấy dòng của mình');
select is((select count(*)::int from public.summary_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'summary_attempt: A không đọc dòng của B');
select throws_ok($$insert into public.summary_attempt (user_id, lesson_id, text, lang) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 'Initial summary', 'en')$$, '42501', null, 'summary_attempt: A không thêm dòng cho B');
update public.summary_attempt set text = 'Changed summary' where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.summary_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
reset role;
select is((select count(*)::int from public.summary_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'summary_attempt: A không xóa được dòng của B');
select is((select text from public.summary_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 'Initial summary', 'summary_attempt: A không sửa được dòng của B');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.summary_attempt), 0, 'summary_attempt: anon không đọc được');
reset role;

-- speech_attempt
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.speech_attempt), 1, 'speech_attempt: A chỉ thấy dòng của mình');
select is((select count(*)::int from public.speech_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'speech_attempt: A không đọc dòng của B');
select throws_ok($$insert into public.speech_attempt (id, user_id, lesson_id, segment_id, mode) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 's1', 'shadowing')$$, '42501', null, 'speech_attempt: A không thêm dòng cho B');
update public.speech_attempt set mode = 'changed' where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.speech_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
reset role;
select is((select count(*)::int from public.speech_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'speech_attempt: A không xóa được dòng của B');
select is((select mode from public.speech_attempt where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 'shadowing', 'speech_attempt: A không sửa được dòng của B');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.speech_attempt), 0, 'speech_attempt: anon không đọc được');
reset role;

-- phoneme_stat
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.phoneme_stat), 1, 'phoneme_stat: A chỉ thấy dòng của mình');
select is((select count(*)::int from public.phoneme_stat where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'phoneme_stat: A không đọc dòng của B');
select throws_ok($$insert into public.phoneme_stat (user_id, phoneme, attempts) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 's', 1)$$, '42501', null, 'phoneme_stat: A không thêm dòng cho B');
update public.phoneme_stat set attempts = 5 where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.phoneme_stat where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
reset role;
select is((select count(*)::int from public.phoneme_stat where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'phoneme_stat: A không xóa được dòng của B');
select is((select attempts from public.phoneme_stat where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'phoneme_stat: A không sửa được dòng của B');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.phoneme_stat), 0, 'phoneme_stat: anon không đọc được');
reset role;

-- vocab_item
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.vocab_item), 1, 'vocab_item: A chỉ thấy dòng của mình');
select is((select count(*)::int from public.vocab_item where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'vocab_item: A không đọc dòng của B');
select throws_ok($$insert into public.vocab_item (user_id, term) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'initial')$$, '42501', null, 'vocab_item: A không thêm dòng cho B');
update public.vocab_item set term = 'changed' where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.vocab_item where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
reset role;
select is((select count(*)::int from public.vocab_item where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'vocab_item: A không xóa được dòng của B');
select is((select term from public.vocab_item where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 'initial', 'vocab_item: A không sửa được dòng của B');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.vocab_item), 0, 'vocab_item: anon không đọc được');
reset role;

-- daily_activity
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.daily_activity), 1, 'daily_activity: A chỉ thấy dòng của mình');
select is((select count(*)::int from public.daily_activity where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'daily_activity: A không đọc dòng của B');
select throws_ok($$insert into public.daily_activity (user_id, date, minutes) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '2026-11-04', 10)$$, '42501', null, 'daily_activity: A không thêm dòng cho B');
update public.daily_activity set minutes = 20 where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.daily_activity where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
reset role;
select is((select count(*)::int from public.daily_activity where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'daily_activity: A không xóa được dòng của B');
select is((select minutes from public.daily_activity where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 10, 'daily_activity: A không sửa được dòng của B');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.daily_activity), 0, 'daily_activity: anon không đọc được');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.score_report), 0, 'score_report: A không đọc report của B');
select throws_ok($$insert into public.score_report (attempt_id, user_id, reason)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Sai điểm')$$, '42501', null, 'score_report: A không báo attempt của B');
select lives_ok($$insert into public.score_report (attempt_id, user_id, reason)
values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Sai điểm')$$, 'score_report: A báo attempt của mình');
reset role;
select throws_ok($$insert into public.speech_attempt (user_id, lesson_id, segment_id, mode, audio_path)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 's1', 'shadowing', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/x.wav')$$, '23514', null, 'speech_attempt: audio_path phải thuộc user_id');

select throws_ok($$insert into public.speech_attempt (user_id, lesson_id, segment_id, mode, audio_path)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 's1', 'shadowing', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/sub/x.wav')$$, '23514', null, 'speech_attempt: audio_path không có thư mục con');

-- Nhánh with check của policy update: A không chuyển dòng của mình sang B.
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok($$update public.profile set user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$, '42501', null, 'profile: A không chuyển dòng của mình sang B');
select throws_ok($$update public.vocab_item set user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$, '42501', null, 'vocab_item: A không chuyển dòng của mình sang B');
reset role;

select * from finish();
rollback;
