begin;
create function pg_temp.assert_true(value boolean,label text) returns void language plpgsql as $$ begin if value is distinct from true then raise exception 'FAILED: %',label; end if; end $$;
create function pg_temp.assert_denied(statement text,expected text) returns void language plpgsql as $$ begin begin execute statement; exception when others then if sqlerrm not ilike '%'||expected||'%' then raise exception 'Unexpected error: %',sqlerrm; end if; return; end; raise exception 'FAILED: unexpectedly allowed'; end $$;
insert into auth.users(id,email) values('a8000000-0000-4000-8000-000000000001','sib-owner@test.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','a8000000-0000-4000-8000-000000000001',true);
select public.create_server('Sib boundaries','SIB','Destination privacy') as server_id \gset
reset role;
insert into public.spaces(server_id,name,type,audience) values(:'server_id','Member chat','chat','community') returning id as public_space \gset
insert into public.spaces(server_id,name,type,audience) values(:'server_id','Secret team','knowledge','team') returning id as team_space \gset
insert into public.spaces(server_id,name,type,audience,permission_overrides) values(:'server_id','Private beta','knowledge','community','[{"targetType":"everyone","targetId":"everyone","permission":"space.view","effect":"deny"}]') returning id as beta_space \gset
insert into public.knowledge_articles(server_id,space_id,audience,title,body) values(:'server_id',:'public_space','community','Public guide','Public answer') returning id as public_article \gset
insert into public.knowledge_articles(server_id,space_id,audience,title,body) values(:'server_id',:'team_space','team','Internal roadmap','Secret answer') returning id as team_article \gset
insert into public.knowledge_articles(server_id,space_id,audience,title,body) values(:'server_id',:'beta_space','community','Private beta guide','Private beta answer') returning id as beta_article \gset
insert into public.server_agents(server_id,enabled) values(:'server_id',true) on conflict(server_id) do update set enabled=true;
set local role authenticated;
select pg_temp.assert_true((select count(*)=1 from public.agent_destination_corpus(:'public_space',40)),'even owner retrieval cannot leak Team or beta docs into a Community reply');
select pg_temp.assert_true((select spaces::text not like '%Secret team%' and spaces::text not like '%Private beta%' from public.agent_destination_context(:'public_space')),'public context excludes private names');
select pg_temp.assert_true(public.agent_article_allowed(:'team_article',:'team_space'),'Team answer can cite its own private document');
select pg_temp.assert_true(public.agent_article_allowed(:'public_article',:'team_space'),'Team answer can cite public document');
select pg_temp.assert_true(not public.agent_article_allowed(:'beta_article',:'team_space'),'Team reply cannot widen beta document audience');
select public.claim_agent_run(:'server_id','answer-message',null,:'public_space') as run_id \gset
set local role service_role;
select pg_temp.assert_denied(format('select public.post_agent_output(%L,%L,%L,ARRAY[%L]::uuid[])',:'run_id','Would leak private content','high',:'team_article'),'Source access');
select public.post_agent_output(:'run_id','Approved public answer','high',array[:'public_article']::uuid[]) as output \gset
select pg_temp.assert_true(public.post_agent_output(:'run_id','Retried answer','high',array[:'public_article']::uuid[])::text=:'output','agent output is idempotent');
set local role authenticated;
select public.claim_agent_run(:'server_id','answer-message',null,:'public_space') as second_run \gset
update public.knowledge_articles set body='Changed since retrieval' where id=:'public_article';
set local role service_role;
select pg_temp.assert_denied(format('select public.post_agent_output(%L,%L,%L,ARRAY[%L]::uuid[])',:'second_run','Stale answer','high',:'public_article'),'Source access or content changed');
set local role authenticated;
insert into public.messages(space_id,author_id,body,code) values(:'public_space',auth.uid(),'Review this','{"language":"ts","code":"const a = 1;\nconst b = 2;","startLine":10}') returning id as message_id \gset
insert into public.message_code_comments(message_id,author_id,line_start,line_end,body) values(:'message_id',auth.uid(),10,11,'A valid range');
select pg_temp.assert_denied(format('insert into public.message_code_comments(message_id,author_id,line_start,line_end,body) values(%L,auth.uid(),10,12,%L)',:'message_id','Invalid range'),'inside this snippet');
select pg_temp.assert_denied(format('insert into public.message_code_comments(message_id,author_id,line_start,line_end,body,resolved_at,resolved_by) values(%L,auth.uid(),10,11,%L,now(),auth.uid())',:'message_id','Forged resolution'),'start unresolved');
rollback;
