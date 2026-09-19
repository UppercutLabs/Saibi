begin;
create function pg_temp.assert_true(value boolean,label text) returns void language plpgsql as $$ begin if value is distinct from true then raise exception 'FAILED: %',label; end if; end $$;
create function pg_temp.assert_denied(statement text,expected text) returns void language plpgsql as $$ begin begin execute statement; exception when others then if sqlerrm not ilike '%'||expected||'%' then raise exception 'Unexpected error: %',sqlerrm; end if; return; end; raise exception 'FAILED: unexpectedly allowed'; end $$;
insert into auth.users(id,email) values
('a2000000-0000-4000-8000-000000000001','workflow-owner@test.invalid'),
('a2000000-0000-4000-8000-000000000002','workflow-staff@test.invalid'),
('a2000000-0000-4000-8000-000000000003','workflow-member@test.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000001',true);
select public.create_server('Workflows','WF','Test workflow') as server_id \gset
reset role;
insert into public.memberships(server_id,user_id) values(:'server_id','a2000000-0000-4000-8000-000000000002'),(:'server_id','a2000000-0000-4000-8000-000000000003');
insert into public.member_roles(server_id,user_id,role_id) select :'server_id','a2000000-0000-4000-8000-000000000002',id from public.roles where server_id=:'server_id' and is_staff;
select id as chat_id from public.spaces where server_id=:'server_id' and type='chat' and audience='community' limit 1 \gset
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000002',true);
select (public.save_community_update(null,:'server_id',jsonb_build_object('title','A useful release','body','What it does for you','audience','members','discussionSpaceId',:'chat_id'),false,false)).id as update_id \gset
select pg_temp.assert_true((select status='draft' from public.community_updates where id=:'update_id'),'staff draft persists');
select pg_temp.assert_denied(format('select public.save_community_update(%L,%L,%L::jsonb,true,true)',:'update_id',:'server_id','{"title":"Publish without approval","audience":"members"}'),'manager');
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true((select count(*)=0 from public.community_updates where id=:'update_id'),'member cannot see unpublished draft');
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_denied(format('select public.save_community_update(%L,%L,%L::jsonb,true,false)',:'update_id',:'server_id','{"title":"No review","audience":"members"}'),'review');
select (public.save_community_update(:'update_id',:'server_id',jsonb_build_object('title','Reviewed release','body','Why it matters','audience','members','discussionSpaceId',:'chat_id'),true,true)).discussion_message_id as discussion_id \gset
select pg_temp.assert_true(:'discussion_id' is not null,'publish creates discussion');
select pg_temp.assert_true((public.save_community_update(:'update_id',:'server_id',jsonb_build_object('title','Reviewed release','body','Why it matters','audience','members','discussionSpaceId',:'chat_id'),true,true)).discussion_message_id=:'discussion_id','publish retry keeps one discussion');
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true((select count(*)=1 from public.community_updates where id=:'update_id'),'member can read published update');
insert into public.support_questions(server_id,space_id,author_id,title,body) values(:'server_id',:'chat_id','a2000000-0000-4000-8000-000000000003','Please improve onboarding','This would help new teams') returning id as question_id \gset
insert into public.question_follows(question_id,user_id) values(:'question_id','a2000000-0000-4000-8000-000000000003');
select pg_temp.assert_denied(format('select public.set_feedback_status(%L,%L,%L,null)',:'question_id','shipped','Spoofing the team'),'assigned team');
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000002',true);
select public.set_feedback_status(:'question_id','shipped','Thanks: the new flow is available',:'update_id');
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true((select feedback_status='shipped' and shipped_update_id=:'update_id' from public.support_questions where id=:'question_id'),'feedback links shipped update');
select pg_temp.assert_true((select count(*)=1 from public.notifications where question_id=:'question_id' and kind='feedback'),'follower receives one status notification');
rollback;
