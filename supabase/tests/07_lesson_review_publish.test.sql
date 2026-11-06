begin;
select plan(24);

-- A: admin; B: người học đang học dở bài r-archived; C: người học khác.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'admin@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'learner@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'other@test.local');
insert into public.admin_user (user_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.lesson (id, slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license, status) values
  ('11111111-1111-4111-8111-111111111111', 'r-draft', 'Nháp', 'meetings', 'B1', 'en-US', 1000, 120, '{"audio":"r-draft/v1/audio.m4a"}', null, null, 'draft'),
  ('22222222-2222-4222-8222-222222222222', 'r-archived', 'Đã gỡ', 'meetings', 'B1', 'en-US', 1000, 120, '{"audio":"r-archived/v1/audio.m4a"}', 'original-tts', 'owned', 'archived');
insert into public.lesson_content (lesson_id, version, payload) values
  ('11111111-1111-4111-8111-111111111111', 1, '{"v":1}'),
  ('11111111-1111-4111-8111-111111111111', 2, '{"v":2}'),
  ('22222222-2222-4222-8222-222222222222', 1, '{"archived":true}');
insert into public.lesson_progress (user_id, lesson_id, step) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'listen');

-- Ràng buộc: bài published phải có nguồn + giấy phép thương mại.
select throws_ok($$update public.lesson set status = 'published' where slug = 'r-draft'$$, '23514', null, 'CHECK chặn published thiếu nguồn/giấy phép');
select throws_ok($$update public.lesson set license = 'cc-by-nc', status = 'published', source = 'cc-licensed' where slug = 'r-draft'$$, '23514', null, 'CHECK chặn published giấy phép NC');

-- Người học B (có progress) và C --------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","email":"learner@test.local"}';
select is((select count(*)::int from public.lesson where slug = 'r-archived'), 1, 'người đang học dở đọc được bài archived');
select is((select count(*)::int from public.lesson_content where payload = '{"archived":true}'::jsonb), 1, 'người đang học dở đọc được nội dung bài archived');
select is((select count(*)::int from public.lesson where slug = 'r-draft'), 0, 'người học không đọc bài draft');
select throws_ok($$select public.publish_lesson('11111111-1111-4111-8111-111111111111', 1)$$, '42501', 'forbidden', 'người học không xuất bản được');
select throws_ok($$select public.archive_lesson('22222222-2222-4222-8222-222222222222')$$, '42501', 'forbidden', 'người học không gỡ được');
select throws_ok($$select public.save_lesson_review('11111111-1111-4111-8111-111111111111', 1, '{}'::jsonb, null, null)$$, '42501', 'forbidden', 'người học không lưu checklist được');
select throws_ok($$insert into public.lesson_review (lesson_id, version) values ('11111111-1111-4111-8111-111111111111', 1)$$, '42501', null, 'người học không ghi thẳng lesson_review');
select throws_ok($$insert into public.lesson_status_event (lesson_id, version, from_status, to_status) values ('11111111-1111-4111-8111-111111111111', 1, 'draft', 'published')$$, '42501', null, 'người học không ghi thẳng lịch sử');
select is((select count(*)::int from public.lesson_review), 0, 'người học không đọc lesson_review');

set local request.jwt.claims = '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}';
select is((select count(*)::int from public.lesson where status <> 'published'), 0, 'người học không có progress không thấy bài archived');
select is((select count(*)::int from public.lesson_content where payload = '{"archived":true}'::jsonb), 0, 'người học không có progress không thấy nội dung archived');
reset role;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$select public.publish_lesson('11111111-1111-4111-8111-111111111111', 1)$$, '42501', null, 'anon không gọi được RPC');
reset role;

-- Admin ----------------------------------------------------------------------------
-- Lesson r-draft đang ở version 1 dù đã có content v2 (giả lập trước khi lên phiên bản mới).
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","email":"admin@test.local"}';
select throws_ok($$select public.publish_lesson('11111111-1111-4111-8111-111111111111', 1)$$, 'P0001', 'checklist_incomplete', 'chưa có checklist → chặn');
select lives_ok($$select public.save_lesson_review('11111111-1111-4111-8111-111111111111', 1,
  '{"listened":true,"timing":true,"translation":true,"tests":true,"source_license":true,"no_internal":true}'::jsonb, null, null)$$, 'admin lưu checklist đủ');
select throws_ok($$select public.publish_lesson('11111111-1111-4111-8111-111111111111', 1)$$, 'P0001', 'missing_source', 'thiếu nguồn → chặn');
select lives_ok($$select public.save_lesson_review('11111111-1111-4111-8111-111111111111', 1,
  '{"listened":true,"timing":true,"translation":true,"tests":true,"source_license":true,"no_internal":true}'::jsonb, 'cc-licensed', 'cc-by-nc')$$, 'lưu được giấy phép NC khi nháp');
select throws_ok($$select public.publish_lesson('11111111-1111-4111-8111-111111111111', 1)$$, 'P0001', 'noncommercial_license', 'giấy phép NC → chặn');
select throws_ok($$select public.save_lesson_review('11111111-1111-4111-8111-111111111111', 2, '{}'::jsonb, null, null)$$, 'P0001', 'stale_version', 'phiên bản không khớp → từ chối');
select lives_ok($$select public.save_lesson_review('11111111-1111-4111-8111-111111111111', 1,
  '{"listened":true,"timing":true,"translation":true,"tests":true,"source_license":true,"no_internal":true}'::jsonb, 'cc-licensed', 'cc-by')$$, 'đổi sang CC BY');
select lives_ok($$select public.publish_lesson('11111111-1111-4111-8111-111111111111', 1)$$, 'đủ điều kiện → xuất bản');
select results_eq($$select from_status, to_status, actor_email from public.lesson_status_event where lesson_id = '11111111-1111-4111-8111-111111111111'$$,
  $$values ('draft'::text, 'published'::text, 'admin@test.local'::text)$$, 'ghi lịch sử kèm người làm');
reset role;

-- Phiên bản mới: checklist làm lại.
update public.lesson set version = 2, status = 'archived' where slug = 'r-draft';
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","email":"admin@test.local"}';
select throws_ok($$select public.publish_lesson('11111111-1111-4111-8111-111111111111', 2)$$, 'P0001', 'checklist_incomplete', 'phiên bản mới cần checklist mới');
reset role;

select * from finish();
rollback;
