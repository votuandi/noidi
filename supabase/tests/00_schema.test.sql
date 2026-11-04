begin;
select plan(15);

select has_table('public', 'lesson', 'lesson: bảng tồn tại');
select has_table('public', 'lesson_content', 'lesson_content: bảng tồn tại');
select has_table('public', 'profile', 'profile: bảng tồn tại');
select has_table('public', 'lesson_progress', 'lesson_progress: bảng tồn tại');
select has_table('public', 'test_attempt', 'test_attempt: bảng tồn tại');
select has_table('public', 'summary_attempt', 'summary_attempt: bảng tồn tại');
select has_table('public', 'speech_attempt', 'speech_attempt: bảng tồn tại');
select has_table('public', 'phoneme_stat', 'phoneme_stat: bảng tồn tại');
select has_table('public', 'vocab_item', 'vocab_item: bảng tồn tại');
select has_table('public', 'daily_activity', 'daily_activity: bảng tồn tại');
select has_table('public', 'vn_error_rule', 'vn_error_rule: bảng tồn tại');
select has_table('public', 'score_report', 'score_report: bảng tồn tại');

select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0, 'mọi bảng public bật RLS');
select is((select count(*)::int from pg_tables t where schemaname = 'public' and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename)), 0, 'mọi bảng public có ít nhất một policy');
select results_eq('select id, public from storage.buckets where id in (''lessons'', ''recordings'') order by id', $$values ('lessons'::text, true), ('recordings'::text, false)$$, 'bucket lessons công khai, recordings riêng tư');

select * from finish();
rollback;
