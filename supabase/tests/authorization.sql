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
('10000000-0000-4000-8000-000000000001','owner@test.invalid'),
('10000000-0000-4000-8000-000000000002','member@test.invalid'),
('10000000-0000-4000-8000-000000000003','outsider@test.invalid'),
('10000000-0000-4000-8000-000000000004','banned@test.invalid');
insert into public.servers(id,name,tag,owner_id) values
('20000000-0000-4000-8000-000000000001','Invite test','IT','10000000-0000-4000-8000-000000000001');
insert into public.memberships(server_id,user_id) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
update public.roles set permissions=array['space.view','message.send','agent.ask'] where server_id='20000000-0000-4000-8000-000000000001' and is_default;
insert into public.spaces(id,server_id,type,name,permission_overrides) values
('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','chat','Community','[]'),
('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','chat','Secret team','[{"roleId":null,"permission":"space.view","effect":"deny"}]');
insert into public.messages(id,space_id,author_id,body) values
('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Hello'),
('40000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Private content');
insert into public.invites(code,server_id,created_by,max_uses,expires_at,revoked) values
('TEST2345','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',1,now()+interval '1 day',false),
('DEAD2345','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',null,now()-interval '1 day',false),
('GONE2345','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',null,null,true),
('OPEN2345','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',null,null,false);
insert into public.server_bans(server_id,user_id,banned_by) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001');
insert into public.events(id,server_id,title,starts_at,proposal_status,capacity) values
('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','A gathering',now()+interval '1 day','approved',1);

set local role anon;
select pg_temp.assert_true((select name='Invite test' from public.preview_invite('test2345')),'anonymous valid preview');
select pg_temp.assert_true((select count(*)=0 from public.preview_invite('DEAD2345')),'expired preview hidden');
select pg_temp.assert_true((select count(*)=0 from public.preview_invite('GONE2345')),'revoked preview hidden');
select pg_temp.assert_denied($q$select public.redeem_invite('TEST2345')$q$,'permission denied');
select pg_temp.assert_denied($q$select public.accept_solutions('60000000-0000-4000-8000-000000000001','[]')$q$,'permission denied');
select pg_temp.assert_denied($q$select public.check_in_attendee('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',true)$q$,'permission denied');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_denied($q$insert into public.memberships(server_id,user_id) values('20000000-0000-4000-8000-000000000001',auth.uid())$q$,'permission denied');
select pg_temp.assert_denied($q$select public.redeem_invite('DEAD2345')$q$,'expired');
select pg_temp.assert_denied($q$select public.redeem_invite('GONE2345')$q$,'revoked');
select pg_temp.assert_true(public.redeem_invite('test2345')='20000000-0000-4000-8000-000000000001','join by valid invitation');
select pg_temp.assert_true(public.redeem_invite('TEST2345')='20000000-0000-4000-8000-000000000001','already joined retry');
reset role;
select pg_temp.assert_true((select uses=1 from public.invites where code='TEST2345'),'retry uses only one slot');
set local role authenticated;
select pg_temp.assert_denied($q$update public.memberships set reputation=99999 where user_id=auth.uid()$q$,'permission denied');
select pg_temp.assert_denied($q$update public.memberships set timeout_until=null where user_id=auth.uid()$q$,'permission denied');
update public.memberships set nickname='My nickname' where user_id=auth.uid();
select pg_temp.assert_true((select nickname='My nickname' from public.memberships where user_id=auth.uid()),'nickname still editable');
select pg_temp.assert_true((select count(*)=1 from public.agent_space_context('30000000-0000-4000-8000-000000000001',20)),'community context remains readable');
select pg_temp.assert_true((select count(*)=0 from public.messages where id='40000000-0000-4000-8000-000000000002'),'private message hidden');
select pg_temp.assert_true((select count(*)=0 from public.agent_space_context('30000000-0000-4000-8000-000000000002',20)),'private agent context hidden');
select pg_temp.assert_true((select spaces::text not like '%Secret team%' from public.agent_server_context('20000000-0000-4000-8000-000000000001')),'private space names hidden');
select pg_temp.assert_denied($q$insert into public.messages(space_id,author_id,body,is_agent) values('30000000-0000-4000-8000-000000000001',auth.uid(),'Fake Sib',true)$q$,'row-level security');
select pg_temp.assert_denied($q$update public.messages set author_id=auth.uid() where id='40000000-0000-4000-8000-000000000001'$q$,'permission denied');
select pg_temp.assert_denied($q$insert into public.event_attendees(event_id,user_id,state,attended_at) values('50000000-0000-4000-8000-000000000001',auth.uid(),'going',now())$q$,'permission denied');
select pg_temp.assert_denied($q$select public.check_in_attendee('50000000-0000-4000-8000-000000000001',auth.uid(),true)$q$,'Only the host');
select pg_temp.assert_true(public.set_rsvp('50000000-0000-4000-8000-000000000001','going')='going','RSVP succeeds');
select pg_temp.assert_denied($q$select public.post_agent_output('60000000-0000-4000-8000-000000000001','Fake','high','{}')$q$,'permission denied');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_denied($q$select public.redeem_invite('TEST2345')$q$,'used up');
select public.redeem_invite('OPEN2345');
select pg_temp.assert_true(public.set_rsvp('50000000-0000-4000-8000-000000000001','going')='waitlisted','capacity enforced');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
select pg_temp.assert_denied($q$select public.redeem_invite('OPEN2345')$q$,'cannot rejoin');

reset role;
insert into public.support_questions(id,space_id,server_id,author_id,title,reputation_pool) values
('60000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','A question',60);
insert into public.support_answers(id,question_id,author_id,body) values
('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','An answer');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_denied($q$select public.accept_solutions('60000000-0000-4000-8000-000000000001','[{"answer_id":"70000000-0000-4000-8000-000000000001","amount":60}]')$q$,'Only the asker');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.accept_solutions('60000000-0000-4000-8000-000000000001','[{"answer_id":"70000000-0000-4000-8000-000000000001","amount":60}]');
select pg_temp.assert_denied($q$select public.accept_solutions('60000000-0000-4000-8000-000000000001','[{"answer_id":"70000000-0000-4000-8000-000000000001","amount":60}]')$q$,'already has');
select pg_temp.assert_true((select reputation=60 from public.memberships where user_id='10000000-0000-4000-8000-000000000002'),'solution credited exactly once');
select public.pin_message('40000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select pinned from public.messages where id='40000000-0000-4000-8000-000000000001'),'owner pin still works');
select public.check_in_attendee('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',true);
select public.check_in_attendee('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=1 from public.passport_stamps where event_id='50000000-0000-4000-8000-000000000001'),'check-in gives one stamp');
rollback;
