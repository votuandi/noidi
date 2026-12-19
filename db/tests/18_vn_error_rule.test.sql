begin;
select plan(19);

delete from public.vn_error_rule_match_log;
delete from public.vn_error_rule;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@test.local');
insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'test');

insert into public.vn_error_rule (id, slug, status, match, title_vi, explain_vi, tip_vi, minimal_pairs, drills)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'approved-final-s',
    'approved',
    '{"phonemes":["s"],"position":"final","errorType":"missing_sound","maxScore":60}'::jsonb,
    'Thiếu âm cuối /s/',
    'Bạn hay bỏ quên âm /s/ ở cuối từ.',
    'Khép răng nhẹ và xì hơi ngắn ở cuối từ.',
    '[{"wordA":"work","wordB":"works","audioPathA":null,"audioPathB":null}]'::jsonb,
    '[{"id":"d1","text":"He works late.","audioPath":"error-rules/approved-final-s/d1.mp3"}]'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'draft-initial-th',
    'draft',
    '{"phonemes":["θ"],"position":"initial","errorType":"mispronunciation","maxScore":60}'::jsonb,
    'Nhầm âm /θ/ đầu từ',
    'Âm /θ/ dễ bị đọc thành /t/ hoặc /s/.',
    'Đặt đầu lưỡi giữa hai hàm răng và thổi hơi nhẹ.',
    '[{"wordA":"think","wordB":"sink","audioPathA":null,"audioPathB":null}]'::jsonb,
    '[{"id":"d1","text":"I think so.","audioPath":null}]'::jsonb
  );

insert into public.vn_error_rule_match_log (rule_id)
values ('11111111-1111-4111-8111-111111111111');

-- 0. vn_error_rule_match_log không lưu user_id
select is(
  (select count(*)::int from information_schema.columns
   where table_schema = 'public' and table_name = 'vn_error_rule_match_log' and column_name = 'user_id'),
  0,
  'vn_error_rule_match_log không có cột user_id'
);

-- 1. Khách (không app.user_id) chỉ thấy luật approved
set local role noidi_app;
set local app.user_id = '';
set local app.user_email = '';

select is((select count(*)::int from public.vn_error_rule), 1, 'khách chỉ thấy 1 luật approved');
select is((select count(*)::int from public.vn_error_rule where status = 'draft'), 0, 'khách không thấy luật draft');
select is((select count(*)::int from public.vn_error_rule_match_log), 0, 'khách không đọc được vn_error_rule_match_log');

-- 2. Người học thường chỉ thấy approved, bị chặn ghi/sửa/xóa và không đọc match_log
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'a@test.local';

select is((select count(*)::int from public.vn_error_rule), 1, 'người học chỉ thấy 1 luật approved');
select is((select count(*)::int from public.vn_error_rule where status = 'draft'), 0, 'người học không thấy luật draft');
select is((select count(*)::int from public.vn_error_rule_match_log), 0, 'người học không đọc được vn_error_rule_match_log');
select throws_ok(
  $$insert into public.vn_error_rule (slug, status, match, title_vi, explain_vi, tip_vi)
    values ('learner-insert', 'draft', '{}'::jsonb, 'x', 'x', 'x')$$,
  '42501', null, 'người học không INSERT được vn_error_rule'
);

update public.vn_error_rule set title_vi = 'hacked' where id = '11111111-1111-4111-8111-111111111111';
delete from public.vn_error_rule where id = '11111111-1111-4111-8111-111111111111';

-- 3. Admin thấy cả draft và approved, thêm/sửa/xóa vn_error_rule, đọc được match_log nhưng không INSERT trực tiếp match_log
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin@test.local';

select is((select title_vi from public.vn_error_rule where id = '11111111-1111-4111-8111-111111111111'), 'Thiếu âm cuối /s/', 'người học không UPDATE/DELETE được vn_error_rule');
select is((select count(*)::int from public.vn_error_rule), 2, 'admin thấy đủ cả draft và approved');
select is((select count(*)::int from public.vn_error_rule_match_log), 1, 'admin đọc được vn_error_rule_match_log');

select lives_ok(
  $$insert into public.vn_error_rule (id, slug, status, match, title_vi, explain_vi, tip_vi)
    values ('33333333-3333-4333-8333-333333333333', 'admin-new-rule', 'draft', '{}'::jsonb, 'Luật mới', 'Giải thích.', 'Mẹo.')$$,
  'admin INSERT được vn_error_rule'
);
select lives_ok(
  $$update public.vn_error_rule set status = 'approved', title_vi = 'Luật đã duyệt'
    where id = '33333333-3333-4333-8333-333333333333'$$,
  'admin UPDATE được vn_error_rule'
);
select is((select status from public.vn_error_rule where id = '33333333-3333-4333-8333-333333333333'), 'approved', 'trạng thái cập nhật thành approved');
select lives_ok(
  $$delete from public.vn_error_rule where id = '33333333-3333-4333-8333-333333333333'$$,
  'admin DELETE được vn_error_rule'
);
select is((select count(*)::int from public.vn_error_rule where id = '33333333-3333-4333-8333-333333333333'), 0, 'luật đã bị xóa bởi admin');
select throws_ok(
  $$insert into public.vn_error_rule_match_log (rule_id) values ('11111111-1111-4111-8111-111111111111')$$,
  '42501', null, 'admin qua noidi_app không INSERT trực tiếp vn_error_rule_match_log'
);
select throws_ok(
  $$insert into public.vn_error_rule (slug, status, match, title_vi, explain_vi, tip_vi)
    values ('Invalid_Slug', 'draft', '{}'::jsonb, 'x', 'x', 'x')$$,
  '23514', null, 'chặn slug sai định dạng'
);
select throws_ok(
  $$insert into public.vn_error_rule (slug, status, match, title_vi, explain_vi, tip_vi)
    values ('approved-final-s', 'draft', '{}'::jsonb, 'x', 'x', 'x')$$,
  '23505', null, 'chặn trùng slug'
);

reset role;
select * from finish();
rollback;
