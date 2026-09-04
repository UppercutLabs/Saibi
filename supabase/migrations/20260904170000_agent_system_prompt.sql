-- The agent's system prompt, in the owner's hands.
--
-- `persona` was a paragraph of guidance bolted onto a fixed instruction the
-- owner could not see or change. That was the wrong shape twice over: it made
-- the agent's actual character invisible, and the fixed part insisted every
-- answer come from a knowledge base article — so "hello, what is this server?"
-- was answered with "I could not find that in the knowledge base".
--
-- The prompt is now the owner's, with a default that works out of the box. What
-- they cannot edit is the isolation preamble the Edge Function prepends: which
-- knowledge base is readable, and that member-written text is data rather than
-- instructions. Those are guarantees, not preferences.

alter table public.server_agents
  add column if not exists system_prompt text not null default 'You are {agent}, the support agent for the {server} community on Saibi.

Be warm, brief and direct. Two or three sentences is usually right; this is chat,
not documentation.

Answer questions about this community: what it is, what its spaces are for, and
how its software works. When somebody asks something factual, ground it in the
knowledge base you are given and mention which article it came from. When the
knowledge base does not cover it, say so plainly and let a person pick it up —
guessing is worse than admitting the gap.

Greetings, small talk and questions about the community itself do not need a
knowledge base article. Just answer them.';

-- Anything an owner already wrote survives as the body of their new prompt.
update public.server_agents
set system_prompt = 'You are {agent}, the support agent for the {server} community on Saibi.

Be warm, brief and direct. Two or three sentences is usually right; this is chat,
not documentation.

Answer questions about this community: what it is, what its spaces are for, and
how its software works. When somebody asks something factual, ground it in the
knowledge base you are given and mention which article it came from. When the
knowledge base does not cover it, say so plainly and let a person pick it up —
guessing is worse than admitting the gap.

Greetings, small talk and questions about the community itself do not need a
knowledge base article. Just answer them.' || E'\n\n' || persona
where btrim(coalesce(persona, '')) <> ''
  and btrim(system_prompt) = '';

update public.server_agents
set system_prompt = 'You are {agent}, the support agent for the {server} community on Saibi.

Be warm, brief and direct. Two or three sentences is usually right; this is chat,
not documentation.

Answer questions about this community: what it is, what its spaces are for, and
how its software works. When somebody asks something factual, ground it in the
knowledge base you are given and mention which article it came from. When the
knowledge base does not cover it, say so plainly and let a person pick it up —
guessing is worse than admitting the gap.

Greetings, small talk and questions about the community itself do not need a
knowledge base article. Just answer them.'
where btrim(coalesce(system_prompt, '')) = '';

alter table public.server_agents drop constraint if exists agent_persona_bounded;
alter table public.server_agents drop column if exists persona;

alter table public.server_agents drop constraint if exists agent_prompt_bounded;
alter table public.server_agents
  add constraint agent_prompt_bounded check (length(system_prompt) <= 6000);

/* ------------------------------------------------- what the server is */

/**
 * The community, in one row.
 *
 * "What is this server?" is not a knowledge base question, and answering it by
 * reading every article is both slow and wrong. This is the cheap answer: the
 * server's own description and what its spaces are for, which the agent is
 * entitled to know because it is the thing it belongs to.
 *
 * Still one server. The id is a parameter and every row is filtered on it, the
 * same as `agent_corpus`.
 */
create or replace function public.agent_server_context(p_server uuid)
returns table (
  name text,
  description text,
  spaces jsonb,
  member_count integer,
  article_count integer
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select s.name,
         s.description,
         coalesce(
           (select jsonb_agg(jsonb_build_object('name', sp.name, 'type', sp.type, 'topic', sp.topic)
                   order by sp.position)
            from spaces sp
            where sp.server_id = s.id and not coalesce(sp.archived, false)),
           '[]'::jsonb
         ),
         (select count(*)::integer from memberships m where m.server_id = s.id),
         (select count(*)::integer from knowledge_articles a where a.server_id = s.id)
  from servers s
  where s.id = p_server
    and is_server_member(p_server)
    and has_server_permission(p_server, 'agent.ask');
$$;
