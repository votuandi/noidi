begin;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@test.local');
insert into public.lesson (slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license, status)
values ('draft-only', 'Bài nháp', 'meetings', 'B1', 'en-US', 1000, 120, '{"audio":"draft-only/v1/audio.m4a","video":null}', 'original-tts', 'owned', 'draft');
insert into public.lesson_content (lesson_id, version, payload)
select id, 1, '{}'::jsonb from public.lesson where slug = 'draft-only';
insert into public.vn_error_rule (match, title_vi, explain_vi, tip_vi)
values ('{}', 'Âm cuối', 'Giữ âm cuối', 'Đọc chậm');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.lesson), 2, 'anon thấy đúng 2 bài published');
select is((select count(*)::int from public.lesson where slug = 'draft-only'), 0, 'anon không thấy bài draft');
select is((select count(*)::int from public.lesson_content where payload = '{}'::jsonb), 0, 'anon không thấy nội dung draft');
select is((select count(*)::int from public.vn_error_rule), 1, 'anon đọc vn_error_rule');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.lesson), 2, 'A thấy đúng 2 bài published');
select throws_ok($$insert into public.lesson (slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license)
values ('forbidden', 'Không được ghi', 'meetings', 'B1', 'en-US', 1000, 120, '{"audio":"audio.m4a"}', 'original-tts', 'owned')$$, '42501', null, 'A không thêm bài học');
update public.lesson set title = 'x';
select throws_ok($$insert into public.vn_error_rule (match, title_vi, explain_vi, tip_vi) values ('{}', 'x', 'x', 'x')$$, '42501', null, 'A không thêm vn_error_rule');
select throws_ok($$insert into public.lesson_content (lesson_id, version, payload)
select id, 2, '{}'::jsonb from public.lesson where slug = 'standup-delay-b1'$$, '42501', null, 'A không thêm lesson_content');
reset role;
select is((select title from public.lesson where slug = 'standup-delay-b1'), 'Báo trễ tiến độ trong daily standup', 'A không sửa được tiêu đề bài học');

select * from finish();
rollback;
