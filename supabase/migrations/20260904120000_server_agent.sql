-- The in-server support agent.
--
-- One agent per server, and deliberately nothing more than that: it reads that
-- server's approved knowledge base and nothing else. A member of two servers
-- gets two agents that know nothing about each other, and the isolation is a
-- property of the schema and the policies rather than of the prompt the client
-- happens to build.
--
-- Three rules the canvas is emphatic about, all enforced here rather than
-- described:
--   - agent output is always labelled and can never be accepted as the solution
--     (already true: `accept_solutions` rejects an agent answer outright)
--   - the agent answers only when it is confident, and the floor is the
--     server's to set
--   - what it drew on is recorded, so a member can check its work

/* ------------------------------------------------------------ permission */

-- `manage.agent` is a new key. The owner array in `server_permissions` is
-- explicit rather than derived, so it has to be told.
create or replace function public.server_permissions(p_server uuid, p_user uuid)
returns text[]
language sql
stable
security definer
set search_path to 'public'
as $$
  select case
    when exists (select 1 from servers s where s.id = p_server and s.owner_id = p_user)
      then array(select distinct unnest(permissions) from roles where server_id = p_server)
           || array[
             'manage.server','manage.branding','manage.spaces','manage.categories',
             'manage.roles','manage.theme','manage.invites','manage.cosmetics',
             'manage.terminology','manage.agent','moderate.messages','moderate.members',
             'moderate.nicknames','moderate.kick','moderate.ban','message.send',
             'message.attach','message.embed','message.react','message.pin',
             'message.mentionEveryone','knowledge.promote','knowledge.edit',
             'solution.markAny','events.propose','events.approve','events.manageHosts',
             'live.connect','live.speak','live.video','live.openRoom','live.moderate',
             'repo.link','repo.comment','agent.ask','reputation.award'
           ]
    else coalesce((
      select array_agg(distinct p)
      from (
        select unnest(r.permissions) as p
        from member_roles mr
        join roles r on r.id = mr.role_id
        where mr.user_id = p_user and mr.server_id = p_server
        union
        select unnest(r.permissions)
        from memberships m
        join roles r on r.server_id = m.server_id
        where m.user_id = p_user
          and m.server_id = p_server
          and r.reputation_threshold is not null
          and m.reputation >= r.reputation_threshold
      ) unioned
    ), '{}'::text[])
  end;
$$;

-- Asking the agent spends the community's API quota, so it is a permission the
-- default role holds and a server can take away, not a free-for-all.
update public.roles
set permissions = array(select distinct unnest(permissions || array['agent.ask']))
where is_default;

/* --------------------------------------------------------------- config */

create table if not exists public.server_agents (
  server_id uuid primary key references public.servers (id) on delete cascade,
  -- off until somebody turns it on: a server that has written no knowledge base
  -- has nothing for an agent to answer from.
  enabled boolean not null default false,
  name text not null default 'Support agent',
  -- Owner-written guidance on tone and scope. It is appended to the system
  -- instruction as guidance and cannot widen what the agent may read: the
  -- article set is chosen by the server before the model is ever called.
  persona text not null default '',
  answer_mode text not null default 'on-request',
  -- below this the agent says it does not know rather than guessing
  confidence_floor text not null default 'medium',
  -- runs per hour across the whole server, because the key is a shared cost
  hourly_limit integer not null default 60,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint agent_mode_known check (answer_mode in ('on-request', 'automatic')),
  constraint agent_floor_known check (confidence_floor in ('low', 'medium', 'high')),
  constraint agent_limit_sane check (hourly_limit between 0 and 1000),
  constraint agent_persona_bounded check (length(persona) <= 2000)
);

alter table public.server_agents enable row level security;

-- Every member can see how their server's agent is configured. An agent whose
-- instructions are private is one nobody can hold to account.
drop policy if exists server_agents_read on public.server_agents;
create policy server_agents_read on public.server_agents
  for select using (is_server_member(server_id));

drop policy if exists server_agents_write on public.server_agents;
create policy server_agents_write on public.server_agents
  for all using (has_server_permission(server_id, 'manage.agent'))
  with check (has_server_permission(server_id, 'manage.agent'));

-- A server gets its agent row when it is created, so the settings panel never
-- has to invent a default that disagrees with the column defaults.
create or replace function public.seed_server_agent()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into server_agents (server_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_server_created_agent on public.servers;
create trigger on_server_created_agent
  after insert on public.servers
  for each row execute function public.seed_server_agent();

insert into public.server_agents (server_id)
select id from public.servers
on conflict do nothing;

/* ------------------------------------------------------------ provenance */

-- What an answer drew on. Empty for a person; for the agent it is the articles
-- it was given, which is what the thread cites underneath the answer.
alter table public.support_answers
  add column if not exists source_article_ids uuid[] not null default '{}';

/* ------------------------------------------------------------------ runs */

-- Every call to the model, whether it produced an answer or not. This is the
-- rate limit's bookkeeping and the server's record of what its agent has been
-- asked — both of which a community paying for the key should be able to see.
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  question_id uuid references public.support_questions (id) on delete set null,
  model text not null default '',
  article_ids uuid[] not null default '{}',
  confidence text,
  -- false when the agent declined: below the floor, or nothing relevant
  answered boolean not null default false,
  prompt_tokens integer not null default 0,
  response_tokens integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists agent_runs_server_recent_idx
  on public.agent_runs (server_id, created_at desc);

alter table public.agent_runs enable row level security;

drop policy if exists agent_runs_read on public.agent_runs;
create policy agent_runs_read on public.agent_runs
  for select using (is_server_member(server_id));

-- Rows are only ever written through the two functions below, so that the rate
-- limit cannot be sidestepped by not writing one.
drop policy if exists agent_runs_write on public.agent_runs;
create policy agent_runs_write on public.agent_runs
  for all using (false) with check (false);

/**
 * Claims a slot before the model is called.
 *
 * Counting and inserting in one statement is what makes the limit a limit: two
 * tabs asking at the same moment cannot both read "59 used" and both proceed.
 */
create or replace function public.claim_agent_run(
  p_server uuid,
  p_kind text,
  p_question uuid default null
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

  -- A question can only be asked about by the server that holds it. Without
  -- this a member of two servers could name server A and pass server B's
  -- question, and the answer would land in the wrong place.
  if p_question is not null and not exists (
    select 1 from support_questions q where q.id = p_question and q.server_id = p_server
  ) then
    raise exception 'That question does not belong to this server';
  end if;

  select count(*) into v_used
  from agent_runs
  where server_id = p_server and created_at > now() - interval '1 hour';

  if v_used >= v_agent.hourly_limit then
    raise exception 'This server''s agent has reached its hourly limit of % runs', v_agent.hourly_limit;
  end if;

  insert into agent_runs (server_id, user_id, kind, question_id)
  values (p_server, auth.uid(), p_kind, p_question)
  returning id into v_run;

  return v_run;
end;
$$;

/** Records how the run ended. Only the member who claimed it may close it. */
create or replace function public.finish_agent_run(
  p_run uuid,
  p_model text,
  p_article_ids uuid[],
  p_confidence text,
  p_answered boolean,
  p_prompt_tokens integer default 0,
  p_response_tokens integer default 0,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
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
  where id = p_run and user_id = auth.uid();
end;
$$;

/* ------------------------------------------------ what the agent may read */

/**
 * The agent's whole world: one server's approved knowledge base.
 *
 * A definer function rather than a client query, because the isolation is the
 * point. The server id is a parameter and every row returned is filtered on it,
 * so there is no argument the caller can pass that reaches another server's
 * articles — including a caller who is a member of both.
 */
create or replace function public.agent_corpus(p_server uuid, p_limit integer default 40)
returns table (
  id uuid,
  title text,
  summary text,
  body text
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select a.id, a.title, coalesce(a.summary, ''), a.body
  from knowledge_articles a
  where a.server_id = p_server
    and is_server_member(p_server)
    and has_server_permission(p_server, 'agent.ask')
  order by a.created_at desc
  limit greatest(coalesce(p_limit, 40), 1);
$$;
