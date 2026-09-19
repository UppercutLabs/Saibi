-- Retrieval must be safe for the reply's audience, not merely the caller.
create function public.can_share_space_context(p_source uuid,p_target uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.spaces source join public.spaces target on target.server_id=source.server_id
    where source.id=p_source and target.id=p_target
      and public.has_space_permission(source.id,'space.view') and public.has_space_permission(target.id,'space.view')
      and (source.id=target.id or (
        (source.audience='community' or source.audience=target.audience)
        and not exists(select 1 from jsonb_array_elements(source.permission_overrides) o where o->>'permission'='space.view')
      )));
$$;
create function public.agent_article_allowed(p_article uuid,p_target uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.knowledge_articles a join public.spaces s on s.server_id=a.server_id
    where a.id=p_article and s.id=p_target and public.has_space_permission(s.id,'space.view')
      and public.can_access_audience(a.server_id,a.audience)
      and (a.audience='community' or a.audience=s.audience)
      and (a.space_id is null or public.can_share_space_context(a.space_id,s.id)));
$$;
create function public.agent_destination_corpus(p_space uuid,p_limit integer default 40)
returns table(id uuid,title text,summary text,body text) language sql stable security invoker set search_path='' as $$
  select a.id,a.title,coalesce(a.summary,''),a.body from public.knowledge_articles a
  where public.agent_article_allowed(a.id,p_space) and public.has_server_permission(a.server_id,'agent.ask')
  order by a.created_at desc limit least(greatest(coalesce(p_limit,40),1),60);
$$;
create function public.agent_destination_context(p_space uuid)
returns table(name text,description text,spaces jsonb,member_count integer,article_count integer)
language sql stable security invoker set search_path='' as $$
  select s.name,s.description,
    coalesce((select jsonb_agg(jsonb_build_object('name',sp.name,'type',sp.type,'topic',sp.topic) order by sp.position)
      from public.spaces sp where sp.server_id=s.id and not coalesce(sp.archived,false) and public.can_share_space_context(sp.id,p_space)),'[]'),
    (select count(*)::integer from public.memberships m where m.server_id=s.id),
    (select count(*)::integer from public.knowledge_articles a where a.server_id=s.id and public.agent_article_allowed(a.id,p_space))
  from public.servers s join public.spaces target on target.server_id=s.id
  where target.id=p_space and public.has_space_permission(target.id,'space.view') and public.has_server_permission(s.id,'agent.ask');
$$;
revoke all on function public.can_share_space_context(uuid,uuid),public.agent_article_allowed(uuid,uuid),public.agent_destination_corpus(uuid,integer),public.agent_destination_context(uuid) from public,anon;
grant execute on function public.can_share_space_context(uuid,uuid),public.agent_article_allowed(uuid,uuid),public.agent_destination_corpus(uuid,integer),public.agent_destination_context(uuid) to authenticated,service_role;
-- A source edited while a run is in flight invalidates that run's publication.
alter table public.knowledge_articles add column updated_at timestamptz not null default now();
create function public.touch_knowledge_article() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=clock_timestamp(); return new; end $$;
revoke all on function public.touch_knowledge_article() from public,anon,authenticated;
create trigger touch_knowledge before update on public.knowledge_articles for each row execute function public.touch_knowledge_article();

create function public.guard_code_review_insert() returns trigger language plpgsql security invoker set search_path='' as $$
declare snippet jsonb; first_line integer; total_lines integer;
begin
  if new.resolved_at is not null or new.resolved_by is not null then raise exception 'New discussions start unresolved'; end if;
  select m.code into snippet from public.messages m where m.id=new.message_id;
  if snippet is null or jsonb_typeof(snippet->'code')<>'string' then raise exception 'Snippet unavailable'; end if;
  first_line=coalesce((snippet->>'startLine')::integer,1);
  total_lines=cardinality(string_to_array(snippet->>'code',E'\n'));
  if new.line_start<first_line or new.line_end>=first_line+total_lines then raise exception 'Choose lines inside this snippet'; end if;
  new.created_at=now(); return new;
end $$;
revoke all on function public.guard_code_review_insert() from public,anon,authenticated;
create trigger code_review_insert before insert on public.message_code_comments for each row execute function public.guard_code_review_insert();

create or replace function public.post_agent_output(p_run uuid, p_body text, p_confidence text, p_articles uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs%rowtype; target_space uuid; result jsonb; previous_subject text;
begin
  select * into r from public.agent_runs where id=p_run for update;
  if not found then raise exception 'Agent run unavailable'; end if;
  if length(btrim(p_body)) not between 1 and 32000 then raise exception 'Invalid reply'; end if;
  previous_subject := current_setting('request.jwt.claim.sub',true);
  perform set_config('request.jwt.claim.sub',r.user_id::text,true);
  target_space := r.space_id;
  if r.kind='answer-question' then
    select space_id into target_space from public.support_questions where id=r.question_id and server_id=r.server_id;
  end if;
  if target_space is null or not public.has_space_permission(target_space,'space.view')
    or not public.has_server_permission(r.server_id,'agent.ask')
    or not exists(select 1 from public.server_agents where server_id=r.server_id and enabled) then
    raise exception 'Access changed before the reply was ready' using errcode='42501';
  end if;
  if exists(select 1 from unnest(coalesce(p_articles,'{}'::uuid[])) article_id
    where not public.agent_article_allowed(article_id,target_space)
      or exists(select 1 from public.knowledge_articles a where a.id=article_id and a.updated_at>r.created_at)) then
    raise exception 'Source access or content changed. Ask Sib again.' using errcode='42501';
  end if;
  if r.output is not null then
    perform set_config('request.jwt.claim.sub',coalesce(previous_subject,''),true);
    return r.output;
  end if;
  if r.kind='answer-message' then
    with posted as (
      insert into public.messages(space_id,author_id,body,is_agent,agent_confidence,source_article_ids)
      values(target_space,null,p_body,true,p_confidence,coalesce(p_articles,'{}')) returning *
    ) select to_jsonb(posted) into result from posted;
  elsif r.kind='answer-question' then
    with posted as (
      insert into public.support_answers(question_id,author_id,body,is_agent,agent_kind,agent_confidence,source_article_ids)
      values(r.question_id,null,p_body,true,'support',p_confidence,coalesce(p_articles,'{}')) returning *
    ) select to_jsonb(posted) into result from posted;
  else raise exception 'This run does not publish replies'; end if;
  update public.agent_runs set output=result where id=r.id;
  perform set_config('request.jwt.claim.sub',coalesce(previous_subject,''),true);
  return result;
end;
$$;
