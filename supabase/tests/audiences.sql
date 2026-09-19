-- Run in the isolated fixture database; every fixture and mutation rolls back.
begin;
create function pg_temp.assert_true(value boolean, label text) returns void language plpgsql as $$
begin if value is distinct from true then raise exception 'FAILED: %', label; end if; end $$;
create function pg_temp.assert_denied(statement text, expected text) returns void language plpgsql as $$
begin
  begin execute statement;
  exception when others then
    if sqlerrm not ilike '%' || expected || '%' then raise exception 'Unexpected error for %: %', statement, sqlerrm; end if;
    return;
  end;
  raise exception 'FAILED: operation unexpectedly succeeded: %', statement;
end $$;

insert into auth.users(id,email) values
('a0000000-0000-4000-8000-000000000001','team-owner@test.invalid'),
('a0000000-0000-4000-8000-000000000002','staff@test.invalid'),
('a0000000-0000-4000-8000-000000000003','regular@test.invalid');
insert into public.servers(id,name,tag,owner_id) values('b0000000-0000-4000-8000-000000000001','Audience test','AT','a0000000-0000-4000-8000-000000000001');
insert into public.memberships(server_id,user_id) select 'b0000000-0000-4000-8000-000000000001',id from auth.users where id::text like 'a0000000%';
insert into public.roles(id,server_id,name,is_staff,permissions) values
('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','Team',true,array['space.view','message.send','agent.ask']);
insert into public.roles(id,server_id,name,reputation_threshold,permissions) values
('c0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001','Earned',5,array['space.view','message.send','agent.ask','manage.server','moderate.ban']);
insert into public.member_roles(role_id,server_id,user_id) values('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002');
update public.memberships set reputation=1000 where user_id='a0000000-0000-4000-8000-000000000003';
insert into public.spaces(id,server_id,name,type,audience) values
('d0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','Confidential','knowledge','team'),
('d0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001','Member notes','knowledge','community');
insert into public.knowledge_articles(id,server_id,space_id,audience,title,body,summary) values
('e0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001','team','Private plan','Private text','Private summary'),
('e0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002','community','Member guide','Member text','Member summary');
insert into public.events(id,server_id,audience,title,starts_at,proposal_status) values('f0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','team','Private offsite',now()+interval '1 day','approved');
set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true(not public.is_team_member('b0000000-0000-4000-8000-000000000001'),'reputation is not Team access');
select pg_temp.assert_true(not public.has_server_permission('b0000000-0000-4000-8000-000000000001','manage.server'),'earned standing cannot manage server');
select pg_temp.assert_true(not public.has_server_permission('b0000000-0000-4000-8000-000000000001','moderate.ban'),'earned standing cannot ban');
select pg_temp.assert_true((select count(*)=1 from public.spaces where server_id='b0000000-0000-4000-8000-000000000001'),'only Community spaces readable');
select pg_temp.assert_true((select count(*)=1 from public.knowledge_articles where server_id='b0000000-0000-4000-8000-000000000001'),'only Community articles readable');
select pg_temp.assert_true((select count(*)=1 from public.agent_corpus('b0000000-0000-4000-8000-000000000001',40)),'Sib corpus only Community articles');
select pg_temp.assert_true((select count(*)=0 from public.events where id='f0000000-0000-4000-8000-000000000001'),'team event hidden');
select pg_temp.assert_denied($q$select public.set_rsvp('f0000000-0000-4000-8000-000000000001','going')$q$,'unavailable');
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true(public.is_team_member('b0000000-0000-4000-8000-000000000001'),'assigned staff access');
select pg_temp.assert_true((select count(*)=2 from public.knowledge_articles where server_id='b0000000-0000-4000-8000-000000000001'),'staff can read both audiences');
select pg_temp.assert_true((select count(*)=2 from public.agent_corpus('b0000000-0000-4000-8000-000000000001',40)),'staff corpus includes team sources');
select pg_temp.assert_true(public.set_rsvp('f0000000-0000-4000-8000-000000000001','going')='going','staff can RSVP');
reset role;
delete from public.member_roles where role_id='c0000000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.assert_true(not public.is_team_member('b0000000-0000-4000-8000-000000000001'),'staff revocation applies immediately');
select pg_temp.assert_true((select count(*)=0 from public.knowledge_articles where id='e0000000-0000-4000-8000-000000000001'),'revocation removes team notes');
rollback;
