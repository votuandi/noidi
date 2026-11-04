begin;
select plan(8);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@test.local');
insert into storage.objects (bucket_id, name, owner_id)
values ('recordings', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/b.wav', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$insert into storage.objects (bucket_id, name) values ('recordings', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a.wav')$$, 'A thêm bản ghi trong thư mục của mình');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('recordings', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/x.wav')$$, '42501', null, 'A không thêm bản ghi cho B');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('recordings', 'khong-co-thu-muc.wav')$$, '42501', null, 'A không thêm bản ghi ngoài thư mục');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('lessons', 'x/v1/audio.m4a')$$, '42501', null, 'A không ghi bucket lessons');
-- Không có policy select: kể cả chủ nhân cũng không tự đọc/ký URL; URL ký ≤ 1 giờ chỉ tạo ở server bằng khóa secret.
select is((select count(*)::int from storage.objects where bucket_id = 'recordings'), 0, 'A không đọc trực tiếp được bản ghi nào, kể cả của mình');
-- Storage chặn DELETE trực tiếp bằng trigger protect_delete; Storage API bật cờ này trước khi xóa, RLS vẫn áp dụng.
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'recordings';
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'recordings' and name = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/b.wav'), 1, 'A không xóa được bản ghi của B');
select is((select count(*)::int from storage.objects where bucket_id = 'recordings' and name = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a.wav'), 1, 'A không tự xóa bản ghi (xóa ở server)');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from storage.objects where bucket_id = 'recordings'), 0, 'anon không thấy recordings');
reset role;

select * from finish();
rollback;
