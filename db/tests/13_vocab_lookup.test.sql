begin;
select plan(17);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@test.local');
insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'test');

-- 1. Cột snapshot & ràng buộc vocab_item_time_pair
select ok(
  exists(select 1 from pg_constraint where conname = 'vocab_item_time_pair' and conrelid = 'public.vocab_item'::regclass),
  'có constraint vocab_item_time_pair'
);
select throws_ok(
  $$insert into public.vocab_item (user_id, lesson_id, term, start_ms) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 'half-time', 100)$$,
  '23514', null, 'không cho chỉ có start_ms mà thiếu end_ms'
);
select throws_ok(
  $$insert into public.vocab_item (user_id, lesson_id, term, start_ms, end_ms) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 'bad-range', 500, 500)$$,
  '23514', null, 'end_ms phải lớn hơn start_ms'
);
select lives_ok(
  $$insert into public.vocab_item (user_id, lesson_id, segment_id, term, content_version, context_text, start_ms, end_ms, ipa, meaning_vi, meaning_source)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (select id from public.lesson where slug = 'standup-delay-b1'), 's1', 'blocked', 1, 'We are blocked on staging.', 100, 450, '/blɑːkt/', 'Bị chặn', 'auto_dict')$$,
  'lưu snapshot đầy đủ hợp lệ'
);

-- 2. vocab_lookup_count không có cột lưu danh tính/thời gian sự kiện
select is(
  (select count(*)::int from information_schema.columns
   where table_schema = 'public' and table_name = 'vocab_lookup_count'
     and column_name in ('user_id', 'ip', 'ip_address', 'session_id', 'created_at', 'updated_at')),
  0,
  'vocab_lookup_count không lưu user_id, IP hay timestamp sự kiện'
);

-- 3. Quyền tối thiểu với noidi_app (học viên A)
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'a@test.local';

select throws_ok(
  $$insert into public.vocab_lookup_cache (lesson_id, content_version, segment_id, term_key, meaning_vi, meaning_source, expires_at)
    values ((select id from public.lesson where slug = 'standup-delay-b1'), 1, 's1', 'test', 'thử', 'auto_dict', now() + interval '1 day')$$,
  '42501', null, 'noidi_app không insert trực tiếp vocab_lookup_cache'
);
select throws_ok(
  $$select * from public.vocab_lookup_count$$,
  '42501', null, 'noidi_app không đọc trực tiếp vocab_lookup_count'
);
select throws_ok(
  $$select * from public.vocab_lookup_dedup$$,
  '42501', null, 'noidi_app không đọc trực tiếp vocab_lookup_dedup'
);
select throws_ok(
  $$select * from public.vocab_lookup_quota$$,
  '42501', null, 'noidi_app không đọc trực tiếp vocab_lookup_quota'
);

-- 4. RPC upsert_vocab_lookup_cache + đọc cache qua RLS
select lives_ok(
  $$select public.upsert_vocab_lookup_cache(
    (select id from public.lesson where slug = 'standup-delay-b1'),
    1, 's1', 'blocked', '/blɑːkt/', 'Bị chặn', 'auto_dict', 'gpt-4.1-mini', 30
  )$$,
  'upsert_vocab_lookup_cache thành công cho bài published'
);
select is(
  (select meaning_vi from public.vocab_lookup_cache
   where lesson_id = (select id from public.lesson where slug = 'standup-delay-b1')
     and content_version = 1 and segment_id = 's1' and term_key = 'blocked'),
  'Bị chặn',
  'đọc được cache của bài published'
);

-- 5. RPC record_vocab_lookup chống đếm trùng cùng request_hash
select is(
  public.record_vocab_lookup(
    (select id from public.lesson where slug = 'standup-delay-b1'),
    'blocked', 'blocked', repeat('a', 64)
  ),
  true,
  'record_vocab_lookup lần đầu trả true'
);
select is(
  public.record_vocab_lookup(
    (select id from public.lesson where slug = 'standup-delay-b1'),
    'blocked', 'blocked', repeat('a', 64)
  ),
  false,
  'record_vocab_lookup retry cùng request_hash trả false'
);

-- 6. RPC consume_vocab_lookup_quota(2) chặn lần thứ 3
select is(
  (select public.consume_vocab_lookup_quota(2) and public.consume_vocab_lookup_quota(2) and not public.consume_vocab_lookup_quota(2)),
  true,
  'consume_vocab_lookup_quota(2) cho 2 lần và chặn lần thứ 3'
);

-- 7. admin_vocab_lookup_counts từ chối học viên (42501)
select throws_ok(
  $$select * from public.admin_vocab_lookup_counts('standup-delay-b1')$$,
  '42501', null, 'học viên không gọi được admin_vocab_lookup_counts'
);

-- 8. RLS vocab_item cô lập user A/B
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = 'b@test.local';
select is(
  (select count(*)::int from public.vocab_item where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'user B không thấy vocab_item của user A'
);

-- 9. Admin gọi admin_vocab_lookup_counts thấy đúng count = 1 (không tăng 2 lần khi retry)
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin@test.local';
select is(
  (select lookup_count from public.admin_vocab_lookup_counts('standup-delay-b1') where term_key = 'blocked'),
  1,
  'admin thấy lookup_count = 1 sau 1 lần tra + 1 lần retry'
);

reset role;
select * from finish();
rollback;
