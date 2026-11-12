begin;
select plan(28);
select has_column('public', 'lesson', 'published_version', 'có published_version');
select has_column('public', 'lesson_content', 'media', 'có media theo phiên bản');
insert into auth.users (id, email) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ingest-admin@test.local'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','ingest-learner@test.local');
insert into public.admin_user(user_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

create temp table p as select
  '{"id":"ingest-test","title":"Bản 1","topic":"meetings","cefr":"B1","accent":"en-US","durationMs":1000,"wpm":120,"source":"original-tts","license":"owned","media":{"audio":"audio.m4a","video":null},"segments":[]}'::jsonb as v1,
  '{"id":"ingest-test","title":"Bản 2","topic":"meetings","cefr":"B1","accent":"en-GB","durationMs":2000,"wpm":130,"source":"original-tts","license":"owned","media":{"audio":"audio.m4a","video":null},"segments":[]}'::jsonb as v2;
grant select on p to noidi_app;

-- (a) noidi_app không gọi được.
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select throws_ok($$select public.ingest_lesson_draft((select v1 from p), '{"audio":"ingest-test/v1/audio.m4a","video":null}', 1, null, null)$$, '42501', null, 'noidi_app (kể cả admin) không gọi ingest');
reset role;

-- (c) sai media / sai phiên bản.
select throws_ok($$select public.ingest_lesson_draft((select v1 from p), '{"audio":"ingest-test/v2/audio.m4a","video":null}', 1, null, null)$$, 'P0001', 'invalid_payload', 'media không khớp phiên bản');
select throws_ok($$select public.ingest_lesson_draft((select v1 from p), '{"audio":"ingest-test/v2/audio.m4a","video":null}', 2, null, null)$$, 'P0001', 'stale_version', 'bài mới phải là v1');

-- (b) bài mới.
select is(public.ingest_lesson_draft((select v1 from p), '{"audio":"ingest-test/v1/audio.m4a","video":null}', 1, null, null), 1, 'tạo v1');
select results_eq($$select status, version, published_version from public.lesson where slug = 'ingest-test'$$,
  $$values ('draft'::text, 1, null::integer)$$, 'bài mới là nháp v1');
select is((select c.media ->> 'audio' from public.lesson_content c join public.lesson l on l.id = c.lesson_id where l.slug = 'ingest-test' and c.version = 1), 'ingest-test/v1/audio.m4a', 'media của v1');

-- Xuất bản v1.
set local role noidi_app;
select lives_ok($$select public.save_lesson_review((select id from public.lesson where slug = 'ingest-test'), 1,
  '{"listened":true,"timing":true,"translation":true,"tests":true,"source_license":true,"no_internal":true}'::jsonb, 'original-tts', 'owned')$$, 'checklist v1');
select lives_ok($$select public.publish_lesson((select id from public.lesson where slug = 'ingest-test'), 1)$$, 'xuất bản v1');
-- (f) không có bản chờ → không xuất bản lại.
select throws_ok($$select public.publish_lesson((select id from public.lesson where slug = 'ingest-test'), 1)$$, 'P0001', 'invalid_transition', 'không có bản chờ');
reset role;
select is((select published_version from public.lesson where slug = 'ingest-test'), 1, 'published_version = 1');

-- (d) đưa lại bài đang xuất bản.
select is(public.ingest_lesson_draft((select v2 from p), '{"audio":"ingest-test/v2/audio.m4a","video":null}', 2, null, null), 2, 'tạo v2');
select results_eq($$select status, version, published_version, title, media ->> 'audio', accent from public.lesson where slug = 'ingest-test'$$,
  $$values ('published'::text, 2, 1, 'Bản 1'::text, 'ingest-test/v1/audio.m4a'::text, 'en-US'::text)$$, 'người học vẫn thấy v1');

-- (e) xuất bản v2.
set local role noidi_app;
select lives_ok($$select public.save_lesson_review((select id from public.lesson where slug = 'ingest-test'), 2,
  '{"listened":true,"timing":true,"translation":true,"tests":true,"source_license":true,"no_internal":true}'::jsonb, 'original-tts', 'owned')$$, 'checklist v2');
select lives_ok($$select public.publish_lesson((select id from public.lesson where slug = 'ingest-test'), 2)$$, 'xuất bản v2 khi đang published');
reset role;
select results_eq($$select published_version, title, media ->> 'audio', accent, duration_ms from public.lesson where slug = 'ingest-test'$$,
  $$values (2, 'Bản 2'::text, 'ingest-test/v2/audio.m4a'::text, 'en-GB'::text, 2000)$$, 'metadata + media từ v2');
select results_eq($$select from_status, to_status from public.lesson_status_event e join public.lesson l on l.id = e.lesson_id where l.slug = 'ingest-test' and e.version = 2$$,
  $$values ('published'::text, 'published'::text)$$, 'event published → published');

-- (g) save_lesson_content: không có bản chờ → có hiệu lực ngay, chép media.
set local role noidi_app;
select is(public.save_lesson_content((select id from public.lesson where slug = 'ingest-test'), 2, (select v2 from p)), 3, 'sửa phụ đề → v3');
reset role;
select results_eq($$select version, published_version from public.lesson where slug = 'ingest-test'$$, $$values (3, 3)$$, 'v3 có hiệu lực ngay');
select is((select c.media ->> 'audio' from public.lesson_content c join public.lesson l on l.id = c.lesson_id where l.slug = 'ingest-test' and c.version = 3), 'ingest-test/v2/audio.m4a', 'v3 dùng media của v2');
-- Có bản chờ → chỉ tăng version.
select is(public.ingest_lesson_draft((select v2 from p), '{"audio":"ingest-test/v4/audio.m4a","video":null}', 4, null, null), 4, 'tạo v4 chờ');
set local role noidi_app;
select is(public.save_lesson_content((select id from public.lesson where slug = 'ingest-test'), 4, (select v2 from p)), 5, 'sửa bản chờ → v5');
reset role;
select results_eq($$select version, published_version from public.lesson where slug = 'ingest-test'$$, $$values (5, 3)$$, 'bản chờ không lên người học');

-- (h) bài archived → nháp + event.
set local role noidi_app;
select lives_ok($$select public.archive_lesson((select id from public.lesson where slug = 'ingest-test'))$$, 'gỡ bài');
reset role;
select is(public.ingest_lesson_draft((select v1 from p), '{"audio":"ingest-test/v6/audio.m4a","video":null}', 6, null, null), 6, 'đưa lại bài đã gỡ');
select results_eq($$select status, version, title from public.lesson where slug = 'ingest-test'$$, $$values ('draft'::text, 6, 'Bản 1'::text)$$, 'archived → draft, metadata mới');
select is((select count(*)::int from public.lesson_status_event e join public.lesson l on l.id = e.lesson_id where l.slug = 'ingest-test' and e.from_status = 'archived' and e.to_status = 'draft'), 1, 'event archived → draft');

select * from finish();
rollback;
