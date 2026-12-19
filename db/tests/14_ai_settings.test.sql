begin;
select plan(21);

-- Dọn sạch dữ liệu sẵn có trên 4 bảng trong transaction (rollback ở cuối) để test chạy độc lập.
delete from public.ai_setting_event;
delete from public.summary_benchmark_run;
delete from public.ai_setting;
delete from public.summary_grade_log;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'learner@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@test.local');
insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'test');

-- Dữ liệu mẫu do system (owner) chèn trước để kiểm tra RLS select
insert into public.ai_setting (id, content_provider, content_model, content_effort, summary_provider, summary_model, updated_by)
values (1, 'anthropic', 'claude-opus-5-5', 'medium', 'anthropic', 'claude-haiku-4-5-20251001', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');

insert into public.summary_benchmark_run (id, actor_id, provider, model, status, total_cases, completed_cases, runs_per_case, avg_score, max_diff, p95_latency_ms, schema_errors, passed)
values ('11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'anthropic', 'claude-haiku-4-5-20251001', 'completed', 20, 20, 3, 82.5, 2.0, 900, 0, true);

insert into public.ai_setting_event (actor_id, kind, from_provider, from_model, to_provider, to_model, benchmark_run_id)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'summary_model', 'openai', 'gpt-4o-mini', 'anthropic', 'claude-haiku-4-5-20251001', '11111111-1111-4111-8111-111111111111');

insert into public.summary_grade_log (provider, model, status, latency_ms, attempts)
values ('anthropic', 'claude-haiku-4-5-20251001', 'ok', 650, 1);

-- 1. summary_grade_log không có cột nhạy cảm / nội dung người học
select is(
  (select count(*)::int from information_schema.columns
   where table_schema = 'public' and table_name = 'summary_grade_log'
     and column_name in ('user_id', 'text', 'feedback', 'rubric')),
  0,
  'summary_grade_log không có cột user_id, text, feedback, rubric'
);

-- 2. User thường không thấy và không ghi được 4 bảng
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'learner@test.local';

select is((select count(*)::int from public.ai_setting), 0, 'user thường SELECT ai_setting trả 0 dòng');
select is((select count(*)::int from public.summary_benchmark_run), 0, 'user thường SELECT summary_benchmark_run trả 0 dòng');
select is((select count(*)::int from public.ai_setting_event), 0, 'user thường SELECT ai_setting_event trả 0 dòng');
select is((select count(*)::int from public.summary_grade_log), 0, 'user thường SELECT summary_grade_log trả 0 dòng');

select throws_ok(
  $$insert into public.ai_setting (id, content_provider, content_model, content_effort, summary_provider, summary_model)
    values (1, 'openai', 'gpt-6.1-sol', 'medium', 'openai', 'gpt-4o-mini')$$,
  '42501', null, 'user thường không INSERT được ai_setting'
);
select throws_ok(
  $$insert into public.summary_benchmark_run (provider, model, status) values ('openai', 'gpt-4o-mini', 'running')$$,
  '42501', null, 'user thường không INSERT được summary_benchmark_run'
);
select throws_ok(
  $$insert into public.ai_setting_event (kind, to_provider, to_model) values ('content_default', 'openai', 'gpt-6.1-sol')$$,
  '42501', null, 'user thường không INSERT được ai_setting_event'
);
select throws_ok(
  $$insert into public.summary_grade_log (provider, model, status, latency_ms, attempts) values ('openai', 'gpt-4o-mini', 'ok', 100, 1)$$,
  '42501', null, 'user thường không INSERT được summary_grade_log'
);

-- UPDATE của user thường bị RLS chặn (0 dòng bị ảnh hưởng, giá trị không đổi)
update public.ai_setting set content_model = 'hacked' where id = 1;
update public.summary_benchmark_run set status = 'failed' where id = '11111111-1111-4111-8111-111111111111';

-- 3. Admin đọc/ghi được theo đúng quyền
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin@test.local';

select is((select content_model from public.ai_setting where id = 1), 'claude-opus-5-5', 'user thường không UPDATE được ai_setting và admin SELECT được');
select is((select status from public.summary_benchmark_run where id = '11111111-1111-4111-8111-111111111111'), 'completed', 'user thường không UPDATE được summary_benchmark_run và admin SELECT được');
select is((select count(*)::int from public.ai_setting_event), 1, 'admin SELECT được ai_setting_event');
select is((select count(*)::int from public.summary_grade_log), 1, 'admin SELECT được summary_grade_log');

select lives_ok(
  $$update public.ai_setting set content_provider = 'openai', content_model = 'gpt-6.1-sol', content_effort = 'high' where id = 1$$,
  'admin UPDATE được ai_setting'
);
select is((select content_model from public.ai_setting where id = 1), 'gpt-6.1-sol', 'giá trị ai_setting sau khi admin UPDATE');

select throws_ok(
  $$insert into public.ai_setting (id, content_provider, content_model, content_effort, summary_provider, summary_model)
    values (2, 'openai', 'gpt-6.1-sol', 'medium', 'openai', 'gpt-4o-mini')$$,
  '23514', null, 'không thể INSERT id = 2 vào ai_setting'
);

select lives_ok(
  $$insert into public.summary_benchmark_run (id, actor_id, provider, model, status)
    values ('22222222-2222-4222-8222-222222222222', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'openai', 'gpt-4o-mini', 'running')$$,
  'admin INSERT được summary_benchmark_run'
);
select lives_ok(
  $$update public.summary_benchmark_run set status = 'completed', completed_cases = 20, passed = true, max_diff = 1.5, schema_errors = 0
    where id = '22222222-2222-4222-8222-222222222222'$$,
  'admin UPDATE được summary_benchmark_run'
);
select lives_ok(
  $$insert into public.ai_setting_event (actor_id, kind, from_provider, from_model, to_provider, to_model)
    values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'content_default', 'anthropic', 'claude-opus-5-5', 'openai', 'gpt-6.1-sol')$$,
  'admin INSERT được ai_setting_event'
);
select throws_ok(
  $$insert into public.summary_grade_log (provider, model, status, latency_ms, attempts) values ('openai', 'gpt-4o-mini', 'ok', 100, 1)$$,
  '42501', null, 'admin qua noidi_app không INSERT trực tiếp summary_grade_log (chỉ system ghi)'
);

-- Admin xóa rồi insert lại id = 1 không được (không có quyền DELETE), nên test upsert via ON CONFLICT DO UPDATE
select lives_ok(
  $$insert into public.ai_setting (id, content_provider, content_model, content_effort, summary_provider, summary_model)
    values (1, 'gemini', 'gemini-3.5-flash', 'medium', 'anthropic', 'claude-haiku-4-5-20251001')
    on conflict (id) do update set content_provider = excluded.content_provider, content_model = excluded.content_model$$,
  'admin upsert được ai_setting với id = 1'
);

reset role;
select * from finish();
rollback;
