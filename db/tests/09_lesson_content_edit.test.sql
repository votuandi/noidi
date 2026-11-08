begin;
select plan(8);
select has_column('public', 'lesson_progress', 'content_version', 'có phiên bản tiến độ');
insert into auth.users (id, email) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','edit-admin@test.local'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','edit-learner@test.local');
insert into public.admin_user(user_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.lesson(id,slug,title,topic,cefr,accent,duration_ms,wpm,media,status) values
 ('11111111-1111-4111-8111-111111111111','edit-test','Sửa','meetings','B1','en-US',1000,120,'{"audio":"edit-test/v1/audio.m4a"}','draft');
insert into public.lesson_content(lesson_id,version,payload) values
 ('11111111-1111-4111-8111-111111111111',1,'{"id":"edit-test","segments":[]}');
set local role noidi_app;
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select throws_ok($$select public.save_lesson_content('11111111-1111-4111-8111-111111111111',1,'{}')$$,'42501','forbidden','người học không sửa');
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select throws_ok($$select public.save_lesson_content('11111111-1111-4111-8111-111111111111',2,'{}')$$,'P0001','stale_version','chặn bản cũ');
select throws_ok($$select public.save_lesson_content('11111111-1111-4111-8111-111111111111',1,'{"id":"other","segments":[]}')$$,'P0001','invalid_payload','chặn sai slug');
select is(public.save_lesson_content('11111111-1111-4111-8111-111111111111',1,'{"id":"edit-test","segments":[]}'),2,'trả phiên bản mới');
select is((select version from public.lesson where slug='edit-test'),2,'lesson lên phiên bản');
select is((select count(*)::int from public.lesson_content where lesson_id='11111111-1111-4111-8111-111111111111' and version=1),1,'giữ v1');
select is((select count(*)::int from public.lesson_content where lesson_id='11111111-1111-4111-8111-111111111111' and version=2),1,'có v2');
reset role;
select * from finish();
rollback;
