begin;
select plan(14);
select has_table('public', 'admin_account_deletion_log', 'Có bảng nhật ký');
select ok((select relrowsecurity from pg_class where oid = 'public.admin_account_deletion_log'::regclass), 'Bật RLS');

insert into auth.users (id,email) values
 ('00000000-0000-4000-8000-000000000051','learner51@example.org'),
 ('00000000-0000-4000-8000-000000000052','admin52@example.org');
insert into public.admin_user (user_id) values ('00000000-0000-4000-8000-000000000052');
insert into public.profile (user_id) values ('00000000-0000-4000-8000-000000000052') on conflict do nothing;
insert into public.daily_activity (user_id,date,minutes) values ('00000000-0000-4000-8000-000000000052',current_date,1);
insert into public.admin_account_deletion_log (target_user_id,target_email_masked,actor_email)
values (gen_random_uuid(),'a***@example.org','admin52@example.org');
select throws_ok($$update public.admin_account_deletion_log set deleted_files = -1$$,'23514',null,'Số file không âm');
select throws_ok($$update public.admin_account_deletion_log set reason = repeat('x',201)$$,'23514',null,'Giới hạn lý do');

set local role noidi_app;
set local app.user_id = '00000000-0000-4000-8000-000000000051';
select is((select count(*) from public.admin_account_deletion_log),0::bigint,'Người học không đọc nhật ký');
select is((select count(*) from public.profile where user_id = '00000000-0000-4000-8000-000000000052'),0::bigint,'Ẩn hồ sơ khác');
select is((select count(*) from public.daily_activity where user_id = '00000000-0000-4000-8000-000000000052'),0::bigint,'Ẩn hoạt động khác');
select throws_ok($$insert into public.admin_account_deletion_log default values$$,'42501',null,'Người học không thêm');
select throws_ok($$update public.admin_account_deletion_log set reason = null$$,'42501',null,'Người học không sửa');
select throws_ok($$delete from public.admin_account_deletion_log$$,'42501',null,'Người học không xóa');

set local app.user_id = '00000000-0000-4000-8000-000000000052';
select is((select count(*) from public.admin_account_deletion_log where actor_email = 'admin52@example.org'),1::bigint,'Admin đọc nhật ký');
select throws_ok($$insert into public.admin_account_deletion_log default values$$,'42501',null,'Admin không thêm');
select throws_ok($$update public.admin_account_deletion_log set reason = null$$,'42501',null,'Admin không sửa');
select throws_ok($$delete from public.admin_account_deletion_log$$,'42501',null,'Admin không xóa');
reset role;
select * from finish();
rollback;
