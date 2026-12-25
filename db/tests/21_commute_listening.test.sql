begin;
select plan(13);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a-commute@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b-commute@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin-commute@test.local');

insert into public.admin_user (user_id, note) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'test commute stats');

-- 1. Cột mới và ràng buộc CHECK trên daily_activity
select is(
  (select count(*)::int from information_schema.columns
   where table_schema = 'public' and table_name = 'daily_activity'
     and column_name in ('commute_minutes', 'commute_seconds')),
  2,
  'daily_activity có đủ 2 cột commute_minutes và commute_seconds'
);

select throws_ok(
  $$insert into public.daily_activity (user_id, date, minutes, commute_minutes, commute_seconds)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (now() at time zone 'Asia/Ho_Chi_Minh')::date, 5, -1, 0)$$,
  '23514', null, 'chặn commute_minutes âm'
);

select throws_ok(
  $$insert into public.daily_activity (user_id, date, minutes, commute_minutes, commute_seconds)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (now() at time zone 'Asia/Ho_Chi_Minh')::date, 5, 0, -10)$$,
  '23514', null, 'chặn commute_seconds âm'
);

select throws_ok(
  $$insert into public.daily_activity (user_id, date, minutes, commute_minutes, commute_seconds)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (now() at time zone 'Asia/Ho_Chi_Minh')::date, 5, 6, 360)$$,
  '23514', null, 'chặn commute_minutes lớn hơn minutes'
);

-- Dữ liệu mẫu: hôm nay, 3 ngày trước (trong cửa sổ 7 ngày) và 10 ngày trước (ngoài cửa sổ 7 ngày)
insert into public.daily_activity (user_id, date, minutes, commute_minutes, commute_seconds) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (now() at time zone 'Asia/Ho_Chi_Minh')::date - 3,
    12, 4, 250
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    (now() at time zone 'Asia/Ho_Chi_Minh')::date - 10,
    50, 20, 1200
  );

-- 2. RLS của daily_activity với role noidi_app
set local role noidi_app;
set local app.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local app.user_email = 'a-commute@test.local';

select lives_ok(
  $$insert into public.daily_activity (user_id, date, minutes, commute_minutes, commute_seconds)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (now() at time zone 'Asia/Ho_Chi_Minh')::date, 8, 3, 200)$$,
  'A ghi được daily_activity hôm nay của chính mình'
);

select is(
  (select commute_minutes from public.daily_activity
   where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and date = (now() at time zone 'Asia/Ho_Chi_Minh')::date),
  3,
  'A đọc lại đúng commute_minutes của mình'
);

-- User thường gọi admin_commute_stats bị từ chối 42501
select throws_ok(
  $$select * from public.admin_commute_stats(7)$$,
  '42501', null, 'user thường không được gọi admin_commute_stats'
);

-- Người học B không đọc/ghi được dòng của A
set local app.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local app.user_email = 'b-commute@test.local';

select is(
  (select count(*)::int from public.daily_activity
   where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'B không đọc được daily_activity của A'
);

select throws_ok(
  $$insert into public.daily_activity (user_id, date, minutes, commute_minutes, commute_seconds)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (now() at time zone 'Asia/Ho_Chi_Minh')::date - 1, 5, 2, 120)$$,
  '42501', null, 'B không thể ghi daily_activity thay cho A'
);

select lives_ok(
  $$insert into public.daily_activity (user_id, date, minutes, commute_minutes, commute_seconds)
    values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (now() at time zone 'Asia/Ho_Chi_Minh')::date, 10, 5, 310)$$,
  'B ghi được daily_activity của chính mình'
);

-- 3. Admin gọi admin_commute_stats(7) nhận đúng tổng 7 ngày gần nhất
-- Trong 7 ngày: A (12/4 + 8/3) + B (10/5) = total 30, commute 12 (bỏ qua dòng -10 ngày của B)
set local app.user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
set local app.user_email = 'admin-commute@test.local';

select lives_ok(
  $$select * from public.admin_commute_stats(7)$$,
  'admin gọi admin_commute_stats(7) thành công'
);

select is(
  (select commute_minutes from public.admin_commute_stats(7)),
  12::bigint,
  'admin_commute_stats(7) tính đúng tổng commute_minutes trong 7 ngày'
);

select is(
  (select total_minutes from public.admin_commute_stats(7)),
  30::bigint,
  'admin_commute_stats(7) tính đúng tổng total_minutes trong 7 ngày'
);

select * from finish();
rollback;
