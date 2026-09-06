-- Sib is Saibi's fixed in-server agent.
-- Owners configure behaviour (prompt, mode, limits), never name or picture.

update public.server_agents
set
  name = 'Sib',
  handle = 'sib',
  avatar_url = null,
  updated_at = now()
where name is distinct from 'Sib'
   or handle is distinct from 'sib'
   or avatar_url is not null;

alter table public.server_agents
  alter column name set default 'Sib';

alter table public.server_agents
  alter column handle set default 'sib';;
