begin;
select no_plan();
select has_column('public','daily_activity','last_activity_at','audio timestamp');
select has_column('public','profile','reminder_enabled','opt-in');
select has_column('public','daily_activity','active_seconds','seconds');

select set_config('test.a',gen_random_uuid()::text,true),
       set_config('test.b',gen_random_uuid()::text,true);
insert into auth.users(id,email)
select id::uuid,id||'@example.com' from unnest(array[current_setting('test.a'),current_setting('test.b')]) id;
select throws_ok($$insert into public.daily_activity(user_id,date,active_seconds)
 values(current_setting('test.a')::uuid,current_date,-1)$$,'23514',null,'negative seconds');

insert into public.reminder_log(user_id,local_date,channel,status,is_test)
select current_setting('test.a')::uuid,current_date,'push',s,t
from (values ('sent',false),('sent',true),('sent',true),('failed',false),('failed',false)) v(s,t);
select throws_ok($$insert into public.reminder_log(user_id,local_date,channel,status)
 values(current_setting('test.a')::uuid,current_date,'email','sent')$$,'23505',null,'one real reminder');
-- Hẹn 23:59 hôm qua, gửi lúc 00:00 hôm nay.
insert into public.reminder_log(user_id,local_date,target_date,channel,status)
 values(current_setting('test.b')::uuid,current_date,current_date-1,'email','sent');
select throws_ok($$insert into public.reminder_log(user_id,local_date,target_date,channel,status)
 values(current_setting('test.b')::uuid,current_date,current_date,'push','pending')$$,'23505',null,'same send date, new target at 00:05');
select throws_ok($$insert into public.reminder_log(user_id,local_date,target_date,channel,status)
 values(current_setting('test.b')::uuid,current_date-1,current_date-1,'push','pending')$$,'23505',null,'same target on another send date');

insert into public.reminder_log(user_id,local_date,target_date,channel,status)
 values(current_setting('test.b')::uuid,current_date-2,current_date-2,'push','pending');
select throws_ok($$insert into public.reminder_log(user_id,local_date,target_date,channel,status)
 values(current_setting('test.b')::uuid,current_date-2,current_date-3,'email','pending')$$,'23505',null,'pending blocks second claim');
select throws_ok($$insert into public.reminder_log(user_id,local_date,target_date,channel,status)
 values(current_setting('test.b')::uuid,current_date-1,current_date-2,'email','sent')$$,'23505',null,'pending blocks second delivery for same target');

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
 perform set_config('request.jwt.claim.sub',u,true);
 perform set_config('request.jwt.claims',json_build_object('sub',u)::text,true);
 perform set_config('app.user_id',u,true);
end $$;
set local role noidi_app;
select pg_temp.as_user(current_setting('test.a'));
insert into public.push_subscription(user_id,endpoint,p256dh,auth)
 values(auth.uid(),'https://example.com/sub',repeat('a',32),repeat('b',16));
select is((select count(*) from public.push_subscription),1::bigint,'A reads own');
select throws_ok($$update public.push_subscription set endpoint='http://example.com/sub'$$,'23514',null,'https only');
select is((select count(*) from public.reminder_log),5::bigint,'only own logs');
select throws_ok($$insert into public.reminder_log default values$$,'42501',null,'no insert');
select throws_ok($$update public.reminder_log set status='sent'$$,'42501',null,'no update');
select throws_ok($$delete from public.reminder_log$$,'42501',null,'no delete');
select throws_ok($$select * from public.admin_reminder_stats_today()$$,'42501',null,'non-admin');
select pg_temp.as_user(current_setting('test.b'));
select is((select count(*) from public.push_subscription),0::bigint,'B cannot read');
select throws_ok($$insert into public.push_subscription(user_id,endpoint,p256dh,auth)
 values(auth.uid(),'https://example.com/sub',repeat('a',32),repeat('b',16))$$,'23505',null,'B cannot reuse endpoint of A');
update public.push_subscription set user_agent='changed';
delete from public.push_subscription;
select pg_temp.as_user(current_setting('test.a'));
select is((select count(*) from public.push_subscription where user_agent is null),1::bigint,'B cannot change or delete');
delete from public.push_subscription;
select is((select count(*) from public.push_subscription),0::bigint,'A deletes own');
reset role;
insert into public.admin_user(user_id) values(current_setting('test.a')::uuid);
set local role noidi_app;
select is((select count(*) from public.reminder_log),7::bigint,'admin reads all');
select results_eq('select * from public.admin_reminder_stats_today()', 'values (2,1,1)', 'only real successes');
select results_eq($$select * from public.admin_reminder_stats_today('Bad/Timezone')$$,
 $$select * from public.admin_reminder_stats_today('Asia/Ho_Chi_Minh')$$, 'invalid timezone falls back with logs');
select * from finish();
rollback;
