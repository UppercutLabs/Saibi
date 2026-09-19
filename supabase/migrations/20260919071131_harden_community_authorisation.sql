-- Checked operations are the only writers of membership and verified standing.
revoke insert, update on public.memberships from anon, authenticated;
grant update (nickname) on public.memberships to authenticated;
drop policy if exists memberships_self on public.memberships;
drop policy if exists memberships_update on public.memberships;
create policy memberships_update on public.memberships for update to authenticated
using (user_id = (select auth.uid()) or public.has_server_permission(server_id, 'moderate.nicknames'))
with check (user_id = (select auth.uid()) or public.has_server_permission(server_id, 'moderate.nicknames'));
create index if not exists memberships_user_server_idx on public.memberships(user_id, server_id);

create or replace function public.timeout_member(p_server uuid, p_member uuid, p_until timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_server_permission(p_server, 'moderate.members')
    or p_member = auth.uid()
    or exists (select 1 from public.servers where id = p_server and owner_id = p_member)
    or public.highest_role_rank(p_server, p_member) <= public.highest_role_rank(p_server, auth.uid()) then
    raise exception 'You cannot change this member’s timeout' using errcode = '42501';
  end if;
  if p_until is not null and (p_until <= now() or p_until > now() + interval '28 days') then
    raise exception 'Choose a timeout within the next 28 days' using errcode = '22023';
  end if;
  update public.memberships set timeout_until = p_until where server_id = p_server and user_id = p_member;
  if not found then raise exception 'Member not found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.redeem_invite(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_invite public.invites%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in to join' using errcode = '42501'; end if;
  select * into v_invite from public.invites where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'That invite does not exist'; end if;
  if v_invite.revoked then raise exception 'That invite has been revoked'; end if;
  if v_invite.expires_at is not null and v_invite.expires_at <= now() then raise exception 'That invite has expired'; end if;
  if exists (select 1 from public.server_bans where server_id = v_invite.server_id and user_id = auth.uid()) then
    raise exception 'You cannot rejoin this server' using errcode = '42501';
  end if;
  if exists (select 1 from public.memberships where server_id = v_invite.server_id and user_id = auth.uid()) then
    return v_invite.server_id;
  end if;
  if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then raise exception 'That invite has been used up'; end if;
  insert into public.memberships(server_id, user_id) values(v_invite.server_id, auth.uid()) on conflict do nothing;
  if found then update public.invites set uses = uses + 1 where code = v_invite.code; end if;
  return v_invite.server_id;
end;
$$;

-- Only a valid invite exposes this deliberately limited pre-join preview.
create or replace function public.preview_invite(p_code text)
returns table(name text, description text, icon_url text, member_count bigint)
language sql stable security definer set search_path = '' as $$
  select s.name, s.description, s.icon_url,
    (select count(*) from public.memberships m where m.server_id = s.id)
  from public.invites i join public.servers s on s.id = i.server_id
  where i.code = upper(btrim(p_code)) and not i.revoked
    and (i.expires_at is null or i.expires_at > now())
    and (i.max_uses is null or i.uses < i.max_uses);
$$;

-- Narrow pinning so a pin permission never confers arbitrary message editing.
revoke update on public.messages from anon, authenticated;
grant update(body, edited_at) on public.messages to authenticated;
drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages for update to authenticated
using (author_id = (select auth.uid()) or (space_id is not null and exists (
  select 1 from public.spaces s where s.id = messages.space_id
    and public.has_space_permission(s.id, 'space.view')
    and public.has_server_permission(s.server_id, 'moderate.messages')
)))
with check (author_id = (select auth.uid()) or (space_id is not null and exists (
  select 1 from public.spaces s where s.id = messages.space_id
    and public.has_space_permission(s.id, 'space.view')
    and public.has_server_permission(s.server_id, 'moderate.messages')
)));
create or replace function public.pin_message(p_message uuid, p_pinned boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_message public.messages%rowtype; v_server uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_message from public.messages where id = p_message;
  select server_id into v_server from public.spaces where id = v_message.space_id;
  if v_server is null or not public.has_space_permission(v_message.space_id, 'space.view')
    or not (public.has_server_permission(v_server, 'message.pin') or public.has_server_permission(v_server, 'moderate.messages')) then
    raise exception 'You cannot pin this message' using errcode = '42501';
  end if;
  update public.messages set pinned = coalesce(p_pinned, false) where id = p_message;
end;
$$;

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated with check (
  author_id = (select auth.uid()) and not is_agent and not pinned
  and ((space_id is not null and public.has_space_permission(space_id, 'space.view')
    and public.has_space_permission(space_id, 'message.send'))
    or (conversation_id is not null and public.is_conversation_member(conversation_id)))
);
drop policy if exists answers_insert on public.support_answers;
create policy answers_insert on public.support_answers for insert to authenticated with check (
  author_id = (select auth.uid()) and not is_agent and not marked_as_solution and awarded_reputation = 0
  and exists(select 1 from public.support_questions q where q.id = support_answers.question_id
    and public.has_space_permission(q.space_id, 'space.view') and public.has_space_permission(q.space_id, 'message.send'))
);
revoke update on public.support_answers, public.support_questions from anon, authenticated;
grant update(body, code) on public.support_answers to authenticated;
grant update(title, body, code, tags) on public.support_questions to authenticated;

create or replace function public.accept_solutions(p_question uuid, p_awards jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q public.support_questions%rowtype; a public.support_answers%rowtype;
  award jsonb; amount integer; total integer := 0; answer_ids uuid[] := '{}';
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into q from public.support_questions where id = p_question for update;
  if not found or not public.has_space_permission(q.space_id, 'space.view') then
    raise exception 'Question unavailable' using errcode = '42501';
  end if;
  if q.author_id is distinct from auth.uid() and not public.has_server_permission(q.server_id, 'solution.markAny') then
    raise exception 'Only the asker or a moderator can mark a solution' using errcode = '42501';
  end if;
  if q.status = 'solved' or exists(select 1 from public.support_answers where question_id = q.id and marked_as_solution) then
    raise exception 'This question already has an accepted solution' using errcode = '22023';
  end if;
  if jsonb_typeof(p_awards) is distinct from 'array' or jsonb_array_length(p_awards) not between 1 and 50 then
    raise exception 'Choose between one and fifty answers' using errcode = '22023';
  end if;
  -- Validate the entire split before changing any standing. The question lock
  -- makes two concurrent acceptance requests a single winning transition.
  for award in select * from jsonb_array_elements(p_awards) loop
    select * into a from public.support_answers where id = (award->>'answer_id')::uuid and question_id = q.id;
    if not found or a.is_agent or a.author_id is null or a.id = any(answer_ids) then
      raise exception 'Choose distinct member answers from this question' using errcode = '22023';
    end if;
    amount := (award->>'amount')::integer;
    if amount is null or amount < 0 or amount > 1000 then raise exception 'Invalid reputation amount' using errcode = '22023'; end if;
    total := total + amount;
    answer_ids := array_append(answer_ids, a.id);
  end loop;
  if total > least(greatest(q.reputation_pool, 0), 1000) then raise exception 'The split exceeds the available pool' using errcode = '22023'; end if;
  for award in select * from jsonb_array_elements(p_awards) loop
    select * into a from public.support_answers where id = (award->>'answer_id')::uuid;
    amount := (award->>'amount')::integer;
    update public.support_answers set marked_as_solution = true, awarded_reputation = amount where id = a.id;
    if amount > 0 then
      update public.memberships set reputation = reputation + amount where server_id = q.server_id and user_id = a.author_id;
      if not found then raise exception 'The answer’s author is no longer a member'; end if;
      insert into public.reputation_ledger(server_id,user_id,delta,reason,detail)
      values(q.server_id,a.author_id,amount,case when a.corrects_answer_id is not null then 'agent-corrected'
        when jsonb_array_length(p_awards) > 1 then 'solution-split' else 'solution-accepted' end, 'On "' || q.title || '"');
    end if;
  end loop;
  update public.support_questions set status = 'solved' where id = q.id;
end;
$$;

create or replace function public.agent_space_context(p_space uuid, p_limit integer default 20)
returns table(id uuid, author_name text, is_agent boolean, body text, sent_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, coalesce(p.display_name,'Sib'), m.is_agent, m.body, m.sent_at
  from public.messages m join public.spaces s on s.id = m.space_id
  left join public.profiles p on p.id = m.author_id
  where m.space_id = p_space and auth.uid() is not null
    and public.has_space_permission(s.id, 'space.view')
    and public.has_server_permission(s.server_id, 'agent.ask')
  order by m.sent_at desc, m.id desc limit least(greatest(coalesce(p_limit,20),1),100);
$$;

create or replace function public.agent_server_context(p_server uuid)
returns table(name text, description text, spaces jsonb, member_count integer, article_count integer)
language sql stable security invoker set search_path = '' as $$
  select s.name, s.description,
    coalesce((select jsonb_agg(jsonb_build_object('name',sp.name,'type',sp.type,'topic',sp.topic) order by sp.position)
      from public.spaces sp where sp.server_id=s.id and not coalesce(sp.archived,false)
        and public.has_space_permission(sp.id,'space.view')), '[]'::jsonb),
    (select count(*)::integer from public.memberships m where m.server_id=s.id),
    (select count(*)::integer from public.knowledge_articles a where a.server_id=s.id)
  from public.servers s where s.id=p_server and auth.uid() is not null
    and public.is_server_member(p_server) and public.has_server_permission(p_server,'agent.ask');
$$;

-- General client attendance writes bypassed both capacity and host check-in.
revoke insert, update, delete on public.event_attendees from anon, authenticated;
drop policy if exists attendees_write on public.event_attendees;
create or replace function public.set_rsvp(p_event uuid, p_state text)
returns text language plpgsql security definer set search_path = '' as $$
declare e public.events%rowtype; v_count integer; v_state text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if p_state is null or p_state not in ('going','not-going','waitlisted') then raise exception 'Invalid RSVP'; end if;
  select * into e from public.events where id=p_event for update;
  if not found or not public.is_server_member(e.server_id) then raise exception 'Event unavailable' using errcode='42501'; end if;
  if e.proposal_status <> 'approved' then raise exception 'This gathering has not been approved'; end if;
  if p_state='not-going' then
    delete from public.event_attendees where event_id=e.id and user_id=auth.uid();
    return 'not-going';
  end if;
  select count(*) into v_count from public.event_attendees where event_id=e.id and state='going' and user_id<>auth.uid();
  v_state := case when v_count >= e.capacity then 'waitlisted' else 'going' end;
  insert into public.event_attendees(event_id,user_id,state) values(e.id,auth.uid(),v_state)
  on conflict(event_id,user_id) do update set state=excluded.state;
  return v_state;
end;
$$;

-- A client may propose an event, but cannot claim somebody else approved it.
create or replace function public.guard_event_approval()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('anon','authenticated') then return new; end if;
  if tg_op='UPDATE' and (new.id,new.server_id,new.proposed_by,new.created_at) is distinct from (old.id,old.server_id,old.proposed_by,old.created_at) then
    raise exception 'Event identity cannot change' using errcode='42501';
  end if;
  if new.proposal_status in ('approved','declined') and not public.has_server_permission(new.server_id,'events.approve') then
    raise exception 'Event approval needs a moderator' using errcode='42501';
  end if;
  new.approved_by := case when new.proposal_status in ('approved','declined') then auth.uid() else null end;
  if new.capacity < 1 or new.capacity > 100000 or new.duration_minutes not between 1 and 10080 then raise exception 'Invalid gathering capacity or duration'; end if;
  return new;
end;
$$;
create trigger guard_event_approval before insert or update on public.events for each row execute function public.guard_event_approval();

create or replace function public.check_in_attendee(
  p_event uuid,
  p_user uuid,
  p_attended boolean
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_event events%rowtype;
  v_stamp uuid;
begin
  if auth.uid() is null or p_attended is null then raise exception 'Sign in first' using errcode='42501'; end if;
  select * into v_event from events where id = p_event for update;
  if v_event is null then
    raise exception 'No such event';
  end if;

  if not coalesce((
    v_event.host_id = auth.uid()
    or v_event.proposed_by = auth.uid()
    or has_server_permission(v_event.server_id, 'events.checkIn')
    or has_server_permission(v_event.server_id, 'events.approve')
  ),false) or not is_server_member(v_event.server_id) then
    raise exception 'Only the host or somebody with the events permission can run the door';
  end if;

  if not exists (
    select 1 from memberships m where m.server_id = v_event.server_id and m.user_id = p_user
  ) then
    raise exception 'That person is not a member of this server';
  end if;

  if v_event.proposal_status <> 'approved' then raise exception 'This gathering is not approved'; end if;

  select id into v_stamp from stamps where event_id = p_event;
  if v_stamp is null then
    insert into stamps (server_id, event_id, name, place, mark, ink, ink_soft, issued_on)
    values (
      v_event.server_id, p_event, v_event.title, v_event.venue, v_event.blueprint,
      v_event.cover_to, v_event.cover_from, (v_event.starts_at at time zone 'utc')::date
    )
    returning id into v_stamp;
  end if;

  if p_attended then
    insert into event_attendees (event_id, user_id, state, attended_at, checked_in_by)
    values (p_event, p_user, 'going', now(), auth.uid())
    on conflict (event_id, user_id) do update
      set state = 'going', attended_at = now(), checked_in_by = auth.uid();

    insert into passport_stamps (stamp_id, user_id, event_id, awarded_by)
    values (v_stamp, p_user, p_event, auth.uid())
    on conflict (stamp_id, user_id) do nothing;
  else
    update event_attendees
      set attended_at = null, checked_in_by = null
      where event_id = p_event and user_id = p_user;

    delete from passport_stamps where stamp_id = v_stamp and user_id = p_user;
  end if;

  return v_stamp;
end;
$$;

CREATE OR REPLACE FUNCTION public.claim_agent_run(p_server uuid, p_kind text, p_question uuid DEFAULT NULL::uuid, p_space uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_agent server_agents%rowtype;
  v_used integer;
  v_run uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not is_server_member(p_server) then
    raise exception 'You are not a member of that server';
  end if;
  if not has_server_permission(p_server, 'agent.ask') then
    raise exception 'Asking the agent needs the Ask the agent permission';
  end if;

  select * into v_agent from server_agents where server_id = p_server for update;
  if v_agent is null or not v_agent.enabled then
    raise exception 'This server has not turned its agent on';
  end if;

  if p_question is not null and not exists (
    select 1 from support_questions q where q.id = p_question and q.server_id = p_server and has_space_permission(q.space_id,'space.view')
  ) then
    raise exception 'That question does not belong to this server';
  end if;

  -- The same rule for a space: naming server A and passing server B's space
  -- would put the answer in the wrong community.
  if p_space is not null and not exists (
    select 1 from spaces sp where sp.id = p_space and sp.server_id = p_server and has_space_permission(sp.id,'space.view')
  ) then
    raise exception 'That space does not belong to this server';
  end if;

  if (p_kind='answer-message' and p_space is null) or (p_kind='answer-question' and p_question is null) then raise exception 'A destination is required'; end if;

  select count(*) into v_used
  from agent_runs
  where server_id = p_server and created_at > now() - interval '1 hour';

  if v_used >= v_agent.hourly_limit then
    raise exception 'This server''s agent has reached its hourly limit of % runs', v_agent.hourly_limit;
  end if;

  insert into agent_runs (server_id, user_id, kind, question_id, space_id)
  values (p_server, auth.uid(), p_kind, p_question, p_space)
  returning id into v_run;

  return v_run;
end;
$function$;

-- Internal helpers must not be standalone client write endpoints.
revoke all on function public.ensure_default_role(uuid) from public, anon, authenticated;
revoke all on function public.claim_launch_waitlist_attempt(text) from public, anon, authenticated;

-- Default PUBLIC execution otherwise makes a definer an anonymous endpoint.
do $$ declare f record; begin
  for f in select p.oid::regprocedure signature, p.prorettype = 'trigger'::regtype is_trigger
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
  loop
    execute format('revoke execute on function %s from public, anon',f.signature);
    if f.is_trigger then execute format('revoke execute on function %s from authenticated',f.signature); end if;
  end loop;
end $$;
grant execute on function public.preview_invite(text) to anon, authenticated;
grant execute on function public.timeout_member(uuid,uuid,timestamptz), public.pin_message(uuid,boolean) to authenticated;

-- Completion and agent identity may only be asserted by the authenticated backend.
CREATE OR REPLACE FUNCTION public.finish_agent_run(p_run uuid, p_model text, p_article_ids uuid[], p_confidence text, p_answered boolean, p_prompt_tokens integer DEFAULT 0, p_response_tokens integer DEFAULT 0, p_error text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update agent_runs
  set model = coalesce(p_model, ''),
      article_ids = coalesce(p_article_ids, '{}'),
      confidence = p_confidence,
      answered = coalesce(p_answered, false),
      prompt_tokens = greatest(coalesce(p_prompt_tokens, 0), 0),
      response_tokens = greatest(coalesce(p_response_tokens, 0), 0),
      error = p_error,
      finished_at = now()
  where id = p_run;
end;
$function$;

CREATE OR REPLACE FUNCTION public.record_agent_router(p_run uuid, p_model text, p_decision jsonb DEFAULT NULL::jsonb, p_prompt_tokens integer DEFAULT 0, p_response_tokens integer DEFAULT 0, p_duration_ms integer DEFAULT 0, p_error text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_decision is not null and jsonb_typeof(p_decision) <> 'object' then
    raise exception 'Router decision must be a JSON object' using errcode = '22023';
  end if;

  update public.agent_runs
  set router_model = left(coalesce(p_model, ''), 100),
      router_decision = p_decision,
      router_prompt_tokens = greatest(coalesce(p_prompt_tokens, 0), 0),
      router_response_tokens = greatest(coalesce(p_response_tokens, 0), 0),
      router_duration_ms = greatest(coalesce(p_duration_ms, 0), 0),
      router_error = case when p_error is null then null else left(p_error, 500) end
  where id = p_run;

  if not found then
    raise exception 'Agent run not found or it belongs to another member' using errcode = '42501';
  end if;
end;
$function$;

alter table public.agent_runs add column output jsonb;
create function public.post_agent_output(p_run uuid, p_body text, p_confidence text, p_articles uuid[])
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
revoke all on function public.post_agent_output(uuid,text,text,uuid[]),
  public.finish_agent_run(uuid,text,uuid[],text,boolean,integer,integer,text),
  public.record_agent_router(uuid,text,jsonb,integer,integer,integer,text)
from public, anon, authenticated;
grant execute on function public.post_agent_output(uuid,text,text,uuid[]),
  public.finish_agent_run(uuid,text,uuid[],text,boolean,integer,integer,text),
  public.record_agent_router(uuid,text,jsonb,integer,integer,integer,text)
to service_role;
