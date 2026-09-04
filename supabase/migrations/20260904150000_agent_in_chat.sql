-- Tagging the agent, and letting it answer in a space.
--
-- Two things were missing. The agent had no handle, so there was no way to
-- address it; and a message had to have a member behind it, so there was
-- nowhere for its reply to go. A support answer could already be authored by
-- nobody — `support_answers.author_id` has been nullable since the support loop
-- landed — and this brings `messages` into line with it.

/* --------------------------------------------------------------- handle */

alter table public.server_agents
  add column if not exists handle text not null default 'agent';

-- The handle is what a member types after "@", so it is held to the same shape
-- as a profile handle: lowercase, no spaces, nothing that would break the
-- mention pattern the renderer uses.
alter table public.server_agents drop constraint if exists agent_handle_shape;
alter table public.server_agents
  add constraint agent_handle_shape check (handle ~ '^[a-z0-9_-]{2,32}$');

/* -------------------------------------------------------------- messages */

-- An agent message has no author. The check below is what keeps that from
-- becoming "any message may have no author": exactly one of the two is true.
alter table public.messages
  add column if not exists is_agent boolean not null default false,
  add column if not exists agent_confidence text,
  add column if not exists source_article_ids uuid[] not null default '{}';

alter table public.messages alter column author_id drop not null;

do $$
begin
  begin
    alter table public.messages
      add constraint message_author_or_agent
      check ((author_id is not null and not is_agent) or (author_id is null and is_agent));
  exception when duplicate_object then null;
  end;
end;
$$;

-- An agent speaks only in a space. A private conversation has no server, so it
-- has no agent, and there is no row shape here that would let one in.
do $$
begin
  begin
    alter table public.messages
      add constraint agent_messages_are_in_spaces
      check (not is_agent or space_id is not null);
  exception when duplicate_object then null;
  end;
end;
$$;

-- Insert now admits an authorless agent row, but only from somebody who could
-- have posted in that space themselves and holds agent.ask. The Edge Function
-- runs as the caller, so this is the policy it is actually checked against.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert with check (
    (
      (author_id = auth.uid() and not is_agent)
      or (
        author_id is null
        and is_agent
        and space_id is not null
        and exists (
          select 1 from public.spaces sp
          where sp.id = messages.space_id
            and has_server_permission(sp.server_id, 'agent.ask')
        )
      )
    )
    and (
      (
        space_id is not null
        and exists (
          select 1 from public.spaces sp
          where sp.id = messages.space_id and is_server_member(sp.server_id)
        )
      )
      or (conversation_id is not null and is_conversation_member(conversation_id))
    )
  );

-- Nobody owns an agent message, so editing it is not an author's right. Only
-- moderation reaches it, which is the same rule as for anybody else's message.
drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages
  for update using (
    (author_id is not null and author_id = auth.uid())
    or (
      space_id is not null
      and exists (
        select 1 from public.spaces sp
        where sp.id = messages.space_id
          and (
            has_server_permission(sp.server_id, 'moderate.messages')
            or has_server_permission(sp.server_id, 'message.pin')
          )
      )
    )
  );

drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages
  for delete using (
    (author_id is not null and author_id = auth.uid())
    or (
      space_id is not null
      and exists (
        select 1 from public.spaces sp
        where sp.id = messages.space_id
          and has_server_permission(sp.server_id, 'moderate.messages')
      )
    )
  );

/* ------------------------------------------------------------------ reps */

-- +rep on an agent message would move reputation to nobody. The join on
-- author_id already fails for a null, but saying so explicitly means the rule
-- survives somebody rewriting the policy later.
drop policy if exists message_reps_insert on public.message_reps;
create policy message_reps_insert on public.message_reps
  for insert with check (
    from_user_id = auth.uid()
    and is_server_member(server_id)
    and exists (
      select 1
      from public.messages m
      join public.spaces s on s.id = m.space_id
      where m.id = message_id
        and not m.is_agent
        and m.author_id is not null
        and m.author_id = to_user_id
        and s.server_id = message_reps.server_id
    )
  );

/* -------------------------------------------------- what the agent reads */

/**
 * The tail of one space's conversation, for a reply that has to make sense.
 *
 * Still inside the same server: this reads the space the agent was tagged in
 * and nothing else, and the caller must already be a member of it. It is a
 * definer function for the same reason `agent_corpus` is — the space id is a
 * parameter, and every row returned is filtered on it.
 */
create or replace function public.agent_space_context(p_space uuid, p_limit integer default 20)
returns table (
  id uuid,
  author_name text,
  is_agent boolean,
  body text,
  sent_at timestamptz
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select m.id,
         coalesce(p.display_name, 'the agent'),
         m.is_agent,
         m.body,
         m.sent_at
  from messages m
  left join profiles p on p.id = m.author_id
  join spaces sp on sp.id = m.space_id
  where m.space_id = p_space
    and is_server_member(sp.server_id)
    and has_server_permission(sp.server_id, 'agent.ask')
  order by m.sent_at desc
  limit greatest(coalesce(p_limit, 20), 1);
$$;

do $$
begin
  begin
    alter table public.agent_runs
      add column if not exists space_id uuid references public.spaces (id) on delete set null;
  exception when duplicate_object then null;
  end;
end;
$$;

-- The claim function gains a space, so a chat run is rate-limited and recorded
-- exactly as a forum one is.
create or replace function public.claim_agent_run(
  p_server uuid,
  p_kind text,
  p_question uuid default null,
  p_space uuid default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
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

  select * into v_agent from server_agents where server_id = p_server;
  if v_agent is null or not v_agent.enabled then
    raise exception 'This server has not turned its agent on';
  end if;

  if p_question is not null and not exists (
    select 1 from support_questions q where q.id = p_question and q.server_id = p_server
  ) then
    raise exception 'That question does not belong to this server';
  end if;

  -- The same rule for a space: naming server A and passing server B's space
  -- would put the answer in the wrong community.
  if p_space is not null and not exists (
    select 1 from spaces sp where sp.id = p_space and sp.server_id = p_server
  ) then
    raise exception 'That space does not belong to this server';
  end if;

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
$$;
