begin;
select plan(18);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@test.local');
insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'test');

-- Tạo 1 bài draft để kiểm tra RLS chặn ghi cho bài chưa published
insert into public.lesson (slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license, status)
values ('draft-listening-result', 'Bài nháp kiểm tra', 'meetings', 'B1', 'en-US', 1000, 120, '{"audio":"draft/v1/audio.m4a","video":null}', 'original-tts', 'owned', 'draft');

-- 1. User A insert kết quả cho bài published thành công; bài draft bị RLS chặn
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'a@test.local';

select lives_ok(
  $$insert into public.listening_test_result
      (user_id, lesson_id, content_version, attempt_no, mcq_score, overall_score, missed_segment_ids)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      (select id from public.lesson where slug = 'standup-delay-b1'),
      1, 1, 60.00, 60.00, array['s1', 's2']
    )$$,
  'user A thêm kết quả lượt 1 cho bài published thành công'
);

select throws_ok(
  $$insert into public.listening_test_result
      (user_id, lesson_id, content_version, attempt_no, mcq_score, overall_score)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      (select id from public.lesson where slug = 'draft-listening-result'),
      1, 1, 80.00, 80.00
    )$$,
  '42501', null, 'user A không thể thêm kết quả cho bài draft'
);

-- 2. Ràng buộc check: > 5 câu nghe sót hoặc không có phần nào bị chặn (23514)
select throws_ok(
  $$insert into public.listening_test_result
      (user_id, lesson_id, content_version, attempt_no, mcq_score, overall_score, missed_segment_ids)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      (select id from public.lesson where slug = 'standup-delay-b1'),
      1, 9, 50.00, 50.00, array['s1', 's2', 's3', 's4', 's5', 's6']
    )$$,
  '23514', null, 'missed_segment_ids vượt quá 5 phần tử bị check constraint chặn'
);

select throws_ok(
  $$insert into public.listening_test_result
      (user_id, lesson_id, content_version, attempt_no, overall_score)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      (select id from public.lesson where slug = 'standup-delay-b1'),
      1, 10, 50.00
    )$$,
  '23514', null, 'thiếu tất cả điểm thành phần bị listening_test_result_has_part chặn'
);

-- 3. User A không update / delete được dòng của chính mình
select throws_ok(
  $$update public.listening_test_result set overall_score = 100.00 where attempt_no = 1$$,
  '42501', null, 'user A không có quyền UPDATE listening_test_result'
);

select throws_ok(
  $$delete from public.listening_test_result where attempt_no = 1$$,
  '42501', null, 'user A không có quyền DELETE listening_test_result'
);

-- User A làm lại lần 2 (điểm 80, missed ['s2'])
select lives_ok(
  $$insert into public.listening_test_result
      (user_id, lesson_id, content_version, attempt_no, mcq_score, overall_score, missed_segment_ids)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      (select id from public.lesson where slug = 'standup-delay-b1'),
      1, 2, 80.00, 80.00, array['s2']
    )$$,
  'user A thêm kết quả lượt 2 thành công'
);

-- 4. User thường không gọi được 2 RPC admin
select throws_ok(
  $$select * from public.admin_lesson_listening_stats((select id from public.lesson where slug = 'standup-delay-b1'))$$,
  '42501', null, 'user thường không gọi được admin_lesson_listening_stats'
);

select throws_ok(
  $$select * from public.admin_lessons_listening_overview()$$,
  '42501', null, 'user thường không gọi được admin_lessons_listening_overview'
);

-- 5. User B không select / insert được dòng của User A, nhưng insert dòng của mình được
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = 'b@test.local';

select is(
  (select count(*)::int from public.listening_test_result where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'user B không đọc được kết quả của user A'
);

select throws_ok(
  $$insert into public.listening_test_result
      (user_id, lesson_id, content_version, attempt_no, mcq_score, overall_score)
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      (select id from public.lesson where slug = 'standup-delay-b1'),
      1, 3, 90.00, 90.00
    )$$,
  '42501', null, 'user B không insert được kết quả dưới danh nghĩa user A'
);

select lives_ok(
  $$insert into public.listening_test_result
      (user_id, lesson_id, content_version, attempt_no, mcq_score, overall_score, missed_segment_ids)
    values (
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      (select id from public.lesson where slug = 'standup-delay-b1'),
      1, 1, 100.00, 100.00, array['s2', 's3']
    )$$,
  'user B thêm kết quả lượt 1 (điểm 100, missed s2/s3) thành công'
);

-- 6. Admin không SELECT trực tiếp được dòng của user khác trên listening_test_result
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin@test.local';

select is(
  (select count(*)::int from public.listening_test_result),
  0,
  'admin không đọc trực tiếp được listening_test_result của người học'
);

-- 7. Admin gọi admin_lesson_listening_stats nhận đúng số liệu gộp (mỗi người tính bản mới nhất: (80+100)/2 = 90)
select is(
  (select learner_count from public.admin_lesson_listening_stats((select id from public.lesson where slug = 'standup-delay-b1'))),
  2,
  'admin_lesson_listening_stats trả learner_count = 2 (không đếm trùng người làm lại)'
);

select is(
  (select avg_score from public.admin_lesson_listening_stats((select id from public.lesson where slug = 'standup-delay-b1'))),
  90.00::numeric(5, 2),
  'admin_lesson_listening_stats tính avg_score theo bản mới nhất mỗi người (80+100)/2 = 90.00'
);

select is(
  (select top_missed -> 0 ->> 'segmentId' from public.admin_lesson_listening_stats((select id from public.lesson where slug = 'standup-delay-b1'))),
  's2',
  'top_missed đứng đầu là s2'
);

select is(
  (select (top_missed -> 0 ->> 'missCount')::int from public.admin_lesson_listening_stats((select id from public.lesson where slug = 'standup-delay-b1'))),
  2,
  'top_missed của s2 có missCount = 2 (từ lượt mới nhất của A và B)'
);

-- 8. Admin gọi admin_lessons_listening_overview trả đúng số liệu gộp cho bài
select is(
  (select learner_count || ':' || avg_score::text
   from public.admin_lessons_listening_overview()
   where lesson_id = (select id from public.lesson where slug = 'standup-delay-b1')),
  '2:90.00',
  'admin_lessons_listening_overview trả đúng learner_count và avg_score'
);

reset role;
select * from finish();
rollback;
