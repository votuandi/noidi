begin;
select plan(6);
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@test.local');
select ok(exists(select 1 from pg_constraint where conname = 'vocab_item_user_lesson_term_key' and conrelid = 'public.vocab_item'::regclass), 'constraint có tên ổn định');
insert into public.vocab_item (user_id, lesson_id, term) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 'finished'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (select id from public.lesson where slug = 'standup-delay-b1'), 'finished');
select throws_ok($$insert into public.vocab_item (user_id, lesson_id, term) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 'finished')$$, '23505', null, 'không thêm trùng');
select throws_ok($$insert into public.vocab_item (user_id, term) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', repeat('a', 61))$$, '23514', null, 'term tối đa 60 ký tự');
select lives_ok($$insert into public.vocab_item (user_id, term) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'initial'), ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'initial')$$, 'lesson null vẫn cho trùng');
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = '';
select is((select count(*)::int from public.vocab_item where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'A không thấy B');
with removed as (delete from public.vocab_item where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' returning id)
select is((select count(*)::int from removed), 0, 'A không xóa B');
reset role;
select * from finish();
rollback;
