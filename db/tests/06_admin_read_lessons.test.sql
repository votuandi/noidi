begin;
select plan(10);

-- A: admin; B: người học thường. Seed có 2 bài published.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'admin@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'learner@test.local');
insert into public.admin_user (user_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.lesson (slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license, status) values
  ('admin-draft', 'Bài nháp', 'meetings', 'B1', 'en-US', 1000, 120, '{"audio":"admin-draft/v1/audio.m4a","video":null}', 'original-tts', 'owned', 'draft'),
  ('admin-archived', 'Bài đã gỡ', 'meetings', 'B1', 'en-US', 1000, 120, '{"audio":"admin-archived/v1/audio.m4a","video":null}', 'original-tts', 'owned', 'archived');
insert into public.lesson_content (lesson_id, version, payload)
select id, 1, '{"admin":true}'::jsonb from public.lesson where slug in ('admin-draft', 'admin-archived');

set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = '';
select is((select count(*)::int from public.lesson), 4, 'admin thấy cả 4 bài');
select is((select count(*)::int from public.lesson where status in ('draft', 'archived')), 2, 'admin thấy bài draft và archived');
select is((select count(*)::int from public.lesson_content where payload = '{"admin":true}'::jsonb), 2, 'admin thấy nội dung bài chưa xuất bản');
select throws_ok($$insert into public.lesson (slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license)
values ('admin-forbidden', 'Không được ghi', 'meetings', 'B1', 'en-US', 1000, 120, '{"audio":"audio.m4a"}', 'original-tts', 'owned')$$, '42501', null, 'admin không thêm bài học qua client');
select throws_ok($$update public.lesson set title = 'x' where slug = 'admin-draft'$$, '42501', null, 'noidi_app không có quyền sửa bảng lesson');
reset role;
select is((select title from public.lesson where slug = 'admin-draft'), 'Bài nháp', 'admin không sửa được bài học qua client');

set local role noidi_app;
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = '';
select is((select count(*)::int from public.lesson where status <> 'published'), 0, 'người học không thấy bài draft/archived');
select is((select count(*)::int from public.lesson_content where payload = '{"admin":true}'::jsonb), 0, 'người học không thấy nội dung chưa xuất bản');
reset role;

set local role noidi_app;
set local app.user_id = '';
set local app.user_email = '';
select is((select count(*)::int from public.lesson where status <> 'published'), 0, 'khách không thấy bài draft/archived');
select is((select count(*)::int from public.lesson_content where payload = '{"admin":true}'::jsonb), 0, 'khách không thấy nội dung chưa xuất bản');
reset role;

select * from finish();
rollback;
