begin;
select plan(24);

-- Dọn sạch dữ liệu sẵn có trong transaction (rollback ở cuối) để test chạy độc lập.
delete from public.speech_usage_log;
delete from public.ai_setting_event;
delete from public.ai_setting;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'learner-a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'learner-b@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@test.local');
insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'test');

-- 1. Cột mới của ai_setting: default 'azure' và 300, chặn giá trị ngoài khoảng
insert into public.ai_setting (id, content_provider, content_model, content_effort, summary_provider, summary_model, updated_by)
values (1, 'anthropic', 'claude-opus-5-5', 'medium', 'anthropic', 'claude-haiku-4-5-20251001', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');

select is((select speech_provider from public.ai_setting where id = 1), 'azure', 'speech_provider default là azure');
select is((select speech_daily_limit_seconds from public.ai_setting where id = 1), 300, 'speech_daily_limit_seconds default là 300');
select is(
  (
    select array[
      speech_color_thresholds -> 'default' ->> 'good',
      speech_color_thresholds -> 'default' ->> 'warn',
      speech_color_thresholds -> 'A2' ->> 'good',
      speech_color_thresholds -> 'A2' ->> 'warn'
    ]
    from public.ai_setting
    where id = 1
  ),
  array['80', '60', '70', '50'],
  'speech_color_thresholds default là 80/60 và A2 là 70/50'
);

select throws_ok(
  $$update public.ai_setting set speech_color_thresholds = '{"default":{"good":60,"warn":60},"A2":{"good":70,"warn":50},"B1":{"good":80,"warn":60},"B2":{"good":80,"warn":60}}'::jsonb where id = 1$$,
  '23514', null, 'chặn speech_color_thresholds có warn >= good'
);
select throws_ok(
  $$update public.ai_setting set speech_color_thresholds = '{"default":{"good":101,"warn":60},"A2":{"good":70,"warn":50},"B1":{"good":80,"warn":60},"B2":{"good":80,"warn":60}}'::jsonb where id = 1$$,
  '23514', null, 'chặn speech_color_thresholds có good > 100'
);

select throws_ok(
  $$update public.ai_setting set speech_daily_limit_seconds = -1 where id = 1$$,
  '23514', null, 'chặn speech_daily_limit_seconds < 0'
);
select throws_ok(
  $$update public.ai_setting set speech_daily_limit_seconds = 3601 where id = 1$$,
  '23514', null, 'chặn speech_daily_limit_seconds > 3600'
);
select throws_ok(
  $$update public.ai_setting set speech_provider = 'google' where id = 1$$,
  '23514', null, 'chặn speech_provider ngoài (azure, fake)'
);

select lives_ok(
  $$insert into public.ai_setting_event (actor_id, kind, from_provider, from_model, to_provider, to_model)
    values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'speech_settings', 'azure', '300s', 'fake', '30s')$$,
  'ai_setting_event chấp nhận kind = speech_settings'
);

-- Đặt giới hạn 30 giây để kiểm tra users_hit_limit_today
update public.ai_setting set speech_daily_limit_seconds = 30 where id = 1;

-- Dữ liệu mẫu do system chèn
insert into public.speech_usage_log (user_id, usage_date, provider, audio_seconds, latency_ms, status, created_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'azure', 20.50, 400, 'ok', now()),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'azure', 12.00, 600, 'ok', now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'azure', 10.00, 800, 'ok', now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'azure', 5.00, 9000, 'timeout', now());

-- 2 & 3 & 4. User thường qua noidi_app
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'learner-a@test.local';

select is(
  (select count(*)::int from public.speech_usage_log),
  2,
  'user A SELECT speech_usage_log chỉ thấy 2 dòng của chính mình'
);
select is(
  (select count(*)::int from public.speech_usage_log where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  0,
  'user A không thấy dòng speech_usage_log của user B'
);

select throws_ok(
  $$insert into public.speech_usage_log (user_id, usage_date, provider, audio_seconds, latency_ms, status)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', current_date, 'azure', 1.00, 100, 'ok')$$,
  '42501', null, 'user thường bị chặn INSERT speech_usage_log'
);
select throws_ok(
  $$update public.speech_usage_log set audio_seconds = 0 where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  '42501', null, 'user thường bị chặn UPDATE speech_usage_log'
);
select throws_ok(
  $$delete from public.speech_usage_log where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  '42501', null, 'user thường bị chặn DELETE speech_usage_log'
);
select throws_ok(
  $$select * from public.admin_speech_stats('Asia/Ho_Chi_Minh')$$,
  '42501', null, 'user thường gọi admin_speech_stats bị 42501'
);
with updated as (
  update public.ai_setting
  set speech_color_thresholds = '{"default":{"good":75,"warn":55},"A2":{"good":65,"warn":45},"B1":{"good":75,"warn":55},"B2":{"good":85,"warn":65}}'::jsonb
  where id = 1
  returning 1
)
select is(
  (select count(*)::int from updated),
  0,
  'user thường qua noidi_app bị RLS chặn UPDATE speech_color_thresholds'
);

-- 5. Admin qua noidi_app
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin@test.local';

select is(
  (select count(*)::int from public.speech_usage_log),
  4,
  'admin SELECT thấy toàn bộ dòng speech_usage_log'
);
select throws_ok(
  $$insert into public.speech_usage_log (user_id, usage_date, provider, audio_seconds, latency_ms, status)
    values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', current_date, 'azure', 1.00, 100, 'ok')$$,
  '42501', null, 'admin qua noidi_app bị chặn INSERT speech_usage_log'
);
select throws_ok(
  $$update public.speech_usage_log set audio_seconds = 0$$,
  '42501', null, 'admin qua noidi_app bị chặn UPDATE speech_usage_log'
);
select throws_ok(
  $$delete from public.speech_usage_log$$,
  '42501', null, 'admin qua noidi_app bị chặn DELETE speech_usage_log'
);

select is(
  (select seconds_today from public.admin_speech_stats('Asia/Ho_Chi_Minh')),
  42.50::numeric,
  'admin_speech_stats trả đúng seconds_today (chỉ tính status = ok)'
);
select is(
  (select users_hit_limit_today from public.admin_speech_stats('Asia/Ho_Chi_Minh')),
  1,
  'admin_speech_stats trả đúng users_hit_limit_today'
);
select is(
  (select p95_latency_ms_7d from public.admin_speech_stats('Asia/Ho_Chi_Minh')),
  780,
  'admin_speech_stats trả đúng p95_latency_ms_7d'
);
select is(
  (select total_assessments_7d from public.admin_speech_stats('Asia/Ho_Chi_Minh')),
  3,
  'admin_speech_stats trả đúng total_assessments_7d'
);

reset role;
select * from finish();
rollback;
