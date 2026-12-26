begin;
select no_plan();

select has_column('public', 'profile', 'onboarding_completed_at', 'profile có cột onboarding_completed_at');
select has_column('public', 'profile', 'onboarding_fit_feedback', 'profile có cột onboarding_fit_feedback');
select has_table('public', 'placement_item', 'có bảng placement_item');
select has_table('public', 'placement_attempt', 'có bảng placement_attempt');

delete from public.placement_attempt;
delete from public.placement_item;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'learner-a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'learner-b@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@test.local')
on conflict (id) do nothing;

insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'placement test')
on conflict (user_id) do nothing;

insert into public.lesson (id, slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license, status, version)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'placement-pub-lesson',
    'Published Placement Lesson',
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
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'placement-draft-lesson',
    'Draft Placement Lesson',
    'work',
    'B2',
    'en-US',
    60000,
    140,
    '{}'::jsonb,
    'original-tts',
    'owned',
    'draft',
    1
  )
on conflict (id) do update set status = excluded.status;

-- 1. Kiểm tra constraint trên profile
insert into public.profile (user_id, goal, onboarding_completed_at, onboarding_fit_feedback)
values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'meetings_work',
  now(),
  'just_right'
)
on conflict (user_id) do update
  set goal = excluded.goal,
      onboarding_completed_at = excluded.onboarding_completed_at,
      onboarding_fit_feedback = excluded.onboarding_fit_feedback;

select is(
  (select onboarding_fit_feedback from public.profile where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'just_right',
  'profile lưu được onboarding_fit_feedback hợp lệ'
);

select throws_ok(
  $$update public.profile set onboarding_fit_feedback = 'invalid_value'
    where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  '23514',
  null,
  'profile từ chối onboarding_fit_feedback ngoài enum'
);

select throws_ok(
  $$insert into public.placement_attempt (user_id, goal)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'unknown_goal')$$,
  '23514',
  null,
  'placement_attempt từ chối goal ngoài enum'
);

-- 2. Admin tạo/sửa/xóa placement_item
set local role noidi_app;
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin@test.local';

select lives_ok(
  $$insert into public.placement_item (id, band, lesson_id, segment_id, question, options, answer_index, updated_by)
    values (
      '33333333-3333-4333-8333-333333333333',
      'B1',
      '11111111-1111-4111-8111-111111111111',
      's1',
      'Người nói muốn làm gì tiếp theo?',
      '["Gửi báo cáo", "Họp nhóm", "Nghỉ trưa"]'::jsonb,
      1,
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    )$$,
  'admin INSERT được placement_item thuộc bài published'
);

select lives_ok(
  $$insert into public.placement_item (id, band, lesson_id, segment_id, question, options, answer_index, updated_by)
    values (
      '44444444-4444-4444-8444-444444444444',
      'B2',
      '22222222-2222-4222-8222-222222222222',
      's2',
      'Nội dung chính của đoạn là gì?',
      '["Kế hoạch quý", "Đổi lịch họp"]'::jsonb,
      0,
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    )$$,
  'admin INSERT được placement_item thuộc bài draft'
);

select lives_ok(
  $$update public.placement_item set answer_index = 0 where id = '33333333-3333-4333-8333-333333333333'$$,
  'admin UPDATE được placement_item'
);

select is((select count(*)::int from public.placement_item), 2, 'admin thấy đủ 2 placement_item');

-- 3. Learner A chỉ SELECT được placement_item của bài published, không INSERT/UPDATE/DELETE được
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'learner-a@test.local';

select is((select count(*)::int from public.placement_item), 1, 'learner chỉ thấy placement_item thuộc bài published');
select is((select band from public.placement_item), 'B1', 'learner chỉ thấy band B1 của bài published');

select throws_ok(
  $$insert into public.placement_item (band, lesson_id, segment_id, question, options, answer_index)
    values ('A2', '11111111-1111-4111-8111-111111111111', 's1', 'Câu hỏi thử nghiệm?', '["A", "B"]'::jsonb, 0)$$,
  '42501',
  null,
  'learner không INSERT được placement_item'
);

update public.placement_item set question = 'Hacked question?' where id = '33333333-3333-4333-8333-333333333333';
delete from public.placement_item where id = '33333333-3333-4333-8333-333333333333';

-- 4. Learner A tạo placement_attempt của mình
select lives_ok(
  $$insert into public.placement_attempt (id, user_id, goal, daily_minutes, timezone)
    values (
      '55555555-5555-4555-8555-555555555555',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'meetings_work',
      15,
      'Asia/Ho_Chi_Minh'
    )$$,
  'learner A tạo được placement_attempt của mình'
);

select is((select count(*)::int from public.placement_attempt), 1, 'learner A đọc được placement_attempt của mình');

-- 5. Learner B không đọc/sửa/xóa được placement_attempt của Learner A
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = 'learner-b@test.local';

select is((select count(*)::int from public.placement_attempt), 0, 'learner B không đọc được placement_attempt của A');

select throws_ok(
  $$insert into public.placement_attempt (user_id, goal)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'news')$$,
  '42501',
  null,
  'learner B không INSERT hộ placement_attempt cho A'
);

update public.placement_attempt set goal = 'news' where id = '55555555-5555-4555-8555-555555555555';
delete from public.placement_attempt where id = '55555555-5555-4555-8555-555555555555';

-- 6. Admin đọc được placement_attempt và xác nhận dữ liệu không bị learner sửa/xóa
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin@test.local';

select is(
  (select question from public.placement_item where id = '33333333-3333-4333-8333-333333333333'),
  'Người nói muốn làm gì tiếp theo?',
  'learner không UPDATE/DELETE được placement_item'
);

select is(
  (select goal from public.placement_attempt where id = '55555555-5555-4555-8555-555555555555'),
  'meetings_work',
  'admin đọc được placement_attempt và learner B không sửa/xóa được'
);

select lives_ok(
  $$delete from public.placement_item where id = '44444444-4444-4444-8444-444444444444'$$,
  'admin DELETE được placement_item'
);

select is((select count(*)::int from public.placement_item), 1, 'admin đã xóa được 1 placement_item');

reset role;
select * from finish();
rollback;
