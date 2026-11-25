begin;
select plan(13);
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@test.local');
insert into public.admin_user (user_id) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
insert into public.listen_pass (user_id, lesson_id, content_version, pass, self_rating, main_idea_answer, main_idea_correct, completed_at) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 1, 1, 50, 2, true, now() - interval '1 day'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 1, 2, null, null, null, now() - interval '8 days');

select throws_ok($$insert into public.listen_pass (user_id, lesson_id, content_version, pass) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 1, 4)$$, '23514', null, 'pass chỉ 1–3');
select throws_ok($$insert into public.listen_pass (user_id, lesson_id, content_version, pass, self_rating) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 1, 1, 30)$$, '23514', null, 'self_rating chỉ 5 mức');
select throws_ok($$insert into public.listen_pass (user_id, lesson_id, content_version, pass, self_rating) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 1, 2, 50)$$, '23514', null, 'lượt 2 không có tự đánh giá');
select throws_ok($$insert into public.listen_pass (user_id, lesson_id, content_version, pass, main_idea_answer, main_idea_correct) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 1, 3, 1, false)$$, '23514', null, 'câu ý chính chỉ ở lượt 1');
insert into public.lesson_progress (user_id, lesson_id, step) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 'listen');
select throws_ok($$update public.lesson_progress set listen_passes = 4$$, '23514', null, 'listen_passes tối đa 3');

set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = '';
select is((select count(*)::int from public.listen_pass), 0, 'A không thấy lượt của B');
select throws_ok($$insert into public.listen_pass (user_id, lesson_id, content_version, pass) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 1, 1)$$, '42501', null, 'A không thêm lượt cho B');
select lives_ok($$insert into public.listen_pass (user_id, lesson_id, content_version, pass, self_rating) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 1, 1, 75)$$, 'A thêm lượt của mình');
select throws_ok($$update public.listen_pass set self_rating = 100$$, '42501', null, 'không ai sửa lượt đã ghi');
select throws_ok($$delete from public.listen_pass$$, '42501', null, 'không ai xóa lượt đã ghi');
select throws_ok($$select public.admin_listen_pass_count(7)$$, '42501', null, 'người học không gọi được hàm đếm admin');

set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
select is(public.admin_listen_pass_count(7), 2, 'admin đếm lượt trong 7 ngày (bỏ lượt 8 ngày trước)');
select throws_ok($$select public.admin_listen_pass_count(0)$$, '22023', null, 'số ngày phải hợp lệ');
reset role;
select * from finish();
rollback;
