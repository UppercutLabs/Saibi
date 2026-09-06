alter table public.spaces drop constraint if exists spaces_type_check;
alter table public.spaces add constraint spaces_type_check check (
  type in ('chat', 'forum', 'knowledge', 'repository', 'project', 'event', 'chapter', 'audio', 'video', 'admin', 'home', 'updates')
);

create table if not exists public.community_updates (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  title text not null,
  body text not null default '',
  status text not null default 'draft',
  audience text not null default 'everyone',
  github_url text,
  event_id uuid references public.events (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint community_updates_status_check check (status in ('draft', 'published', 'archived')),
  constraint community_updates_audience_check check (audience in ('everyone', 'members', 'team')),
  constraint community_updates_title_bounded check (length(title) between 1 and 140),
  constraint community_updates_body_bounded check (length(body) <= 20000)
);

create index if not exists community_updates_server_published_idx
  on public.community_updates (server_id, published_at desc)
  where status = 'published';

alter table public.community_updates enable row level security;
revoke all on table public.community_updates from anon, authenticated;
grant select, insert, update, delete on table public.community_updates to authenticated;

create policy community_updates_read on public.community_updates for select to authenticated using (
  public.is_server_member(server_id)
  and (
    (status = 'published' and audience in ('everyone', 'members'))
    or public.has_server_permission(server_id, 'manage.server')
  )
);
create policy community_updates_insert on public.community_updates for insert to authenticated with check (
  author_id = (select auth.uid()) and public.has_server_permission(server_id, 'manage.server')
);
create policy community_updates_update on public.community_updates for update to authenticated
  using (public.has_server_permission(server_id, 'manage.server'))
  with check (public.has_server_permission(server_id, 'manage.server'));
create policy community_updates_delete on public.community_updates for delete to authenticated
  using (public.has_server_permission(server_id, 'manage.server'));

-- Give every existing community the front door the product promises.
insert into public.server_categories (id, server_id, name, position)
select gen_random_uuid(), s.id, 'Community', -1
from public.servers s
where not exists (
  select 1 from public.server_categories c where c.server_id = s.id and c.name = 'Community'
);

insert into public.spaces (server_id, category_id, type, name, topic, position)
select s.id, c.id, 'home', 'home', 'What is happening, what changed, and where to take part.', -2
from public.servers s
join lateral (
  select id from public.server_categories where server_id = s.id and name = 'Community' order by position limit 1
) c on true
where not exists (select 1 from public.spaces sp where sp.server_id = s.id and sp.type = 'home');

insert into public.spaces (server_id, category_id, type, name, topic, position)
select s.id, c.id, 'updates', 'updates', 'Founder notes, releases and the story behind what is changing.', -1
from public.servers s
join lateral (
  select id from public.server_categories where server_id = s.id and name = 'Community' order by position limit 1
) c on true
where not exists (select 1 from public.spaces sp where sp.server_id = s.id and sp.type = 'updates');

update public.servers s
set primary_action_label = 'See what is happening',
    primary_action_kind = 'space',
    primary_action_target = (
      select id from public.spaces where server_id = s.id and type = 'home' order by position limit 1
    ),
    primary_action_icon = 'sparkle';

create or replace function public.create_server(
  p_name text,
  p_tag text,
  p_description text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_server uuid;
  v_community_category uuid;
  v_conversation_category uuid;
  v_home uuid;
begin
  if (select auth.uid()) is null then raise exception 'Not signed in'; end if;
  if length(btrim(p_name)) = 0 then raise exception 'A community needs a name'; end if;

  insert into public.servers (name, tag, description, owner_id)
  values (btrim(p_name), upper(left(btrim(coalesce(nullif(p_tag, ''), p_name)), 2)), coalesce(p_description, ''), (select auth.uid()))
  returning id into v_server;

  insert into public.server_categories (server_id, name, position)
  values (v_server, 'Community', 0) returning id into v_community_category;
  insert into public.server_categories (server_id, name, position)
  values (v_server, 'Conversations', 1) returning id into v_conversation_category;

  insert into public.spaces (server_id, category_id, type, name, topic, position)
  values (v_server, v_community_category, 'home', 'home', 'What is happening, what changed, and where to take part.', 0)
  returning id into v_home;
  insert into public.spaces (server_id, category_id, type, name, topic, position) values
    (v_server, v_community_category, 'updates', 'updates', 'Founder notes, releases and the story behind what is changing.', 1),
    (v_server, v_conversation_category, 'chat', 'general', 'Start here.', 2);

  update public.servers set primary_action_target = v_home, primary_action_label = 'See what is happening'
  where id = v_server;
  insert into public.memberships (server_id, user_id) values (v_server, (select auth.uid()));
  return v_server;
end;
$$;
