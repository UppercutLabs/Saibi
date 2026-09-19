begin;
create function pg_temp.assert_true(value boolean,label text) returns void language plpgsql as $$ begin if value is distinct from true then raise exception 'FAILED: %',label; end if; end $$;
insert into auth.users(id,email) values
('a1000000-0000-4000-8000-000000000001','history-owner@test.invalid'),
('a1000000-0000-4000-8000-000000000002','history-reader@test.invalid'),
('a1000000-0000-4000-8000-000000000003','history-outsider@test.invalid');
update public.profiles set handle='reader' where id='a1000000-0000-4000-8000-000000000002';
insert into public.servers(id,name,tag,owner_id) values('b1000000-0000-4000-8000-000000000001','History','HT','a1000000-0000-4000-8000-000000000001');
insert into public.memberships(server_id,user_id,joined_at) values
('b1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','2000-01-01'),
('b1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000002','2000-01-01');
insert into public.spaces(id,server_id,name,type) values('d1000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','history','chat');
insert into public.messages(id,space_id,author_id,body,sent_at)
select ('e1000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'d1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001',case when i%10=0 then '@reader please look' else 'Historical message '||i end,'2001-01-01 00:00:00.123456Z' from generate_series(1,1505)i;
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=60 from public.search_community('b1000000-0000-4000-8000-000000000001','Historical','message')),'server search reaches persisted message history');
select pg_temp.assert_true((select count(*)=150 from public.notifications),'mentions produce durable inbox entries');
select pg_temp.assert_true((select sum(unread_count)=150 from public.inbox_attention()),'attention badges equal unread inbox entries');
insert into public.notification_preferences(user_id,server_id,mode) values(auth.uid(),'b1000000-0000-4000-8000-000000000001','muted');
select pg_temp.assert_true((select count(*)=0 from public.inbox_attention()),'muting hides existing attention badges');
update public.notification_preferences set mode='mentions' where user_id=auth.uid();
select pg_temp.assert_true((select count(*)=51 from public.message_history('d1000000-0000-4000-8000-000000000001')),'bounded first page plus sentinel');
select pg_temp.assert_true((select id='e1000000-0000-4000-8000-000000001505' from public.message_history('d1000000-0000-4000-8000-000000000001') limit 1),'newest message after 1505 rows');
select pg_temp.assert_true((select max(id::text)='e1000000-0000-4000-8000-000000001455' from public.message_history('d1000000-0000-4000-8000-000000000001',null,'2001-01-01 00:00:00.123456Z','e1000000-0000-4000-8000-000000001456')),'timestamp ties paginate without repeats');
select pg_temp.assert_true((select unread_count=1505 and mention_count=150 from public.space_unread_summary() where space_id='d1000000-0000-4000-8000-000000000001'),'unread is independent of loaded page');
insert into public.space_reads(user_id,space_id,last_read_at) values('a1000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000001','2001-01-01 00:00:00.123456Z');
select pg_temp.assert_true((select unread_count=0 from public.space_unread_summary() where space_id='d1000000-0000-4000-8000-000000000001'),'microsecond receipt matches message');
update public.space_reads set last_read_at='2000-01-01' where space_id='d1000000-0000-4000-8000-000000000001';
select pg_temp.assert_true((select unread_count=0 from public.space_unread_summary() where space_id='d1000000-0000-4000-8000-000000000001'),'old device cannot move receipt backwards');
select public.mark_server_history_read('b1000000-0000-4000-8000-000000000001');
select pg_temp.assert_true((select sum(unread_count)=0 from public.space_unread_summary()),'mark server read clears all accessible conversations');
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true((select count(*)=0 from public.message_history('d1000000-0000-4000-8000-000000000001')),'outsider cannot read paginated history');
select pg_temp.assert_true((select count(*)=0 from public.space_unread_summary()),'outsider cannot read activity counts');
select pg_temp.assert_true((select count(*)=0 from public.notifications),'outsider cannot read another inbox');
reset role;
delete from public.memberships where server_id='b1000000-0000-4000-8000-000000000001' and user_id='a1000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.message_history('d1000000-0000-4000-8000-000000000001')),'removed member loses history');
select pg_temp.assert_true((select count(*)=0 from public.notifications),'revocation also removes inbox entries');
select pg_temp.assert_true((select count(*)=1 and min(revision)>1 from public.user_sync_state),'revocation signal remains readable only by affected user');
rollback;
