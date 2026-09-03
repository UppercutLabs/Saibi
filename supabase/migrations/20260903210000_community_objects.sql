-- Everything the shell needed but had no table for: invites and joining,
-- reactions, read state, moderation, and the columns spaces and servers were
-- carrying only in fixtures.

/* ---------------------------------------------------------------- columns */

alter table public.spaces
  add column if not exists archived boolean not null default false,
  add column if not exists repository_id uuid,
  add column if not exists chapter_id uuid;

alter table public.servers
  add column if not exists primary_action_label text not null default 'Say hello',
  add column if not exists primary_action_kind text not null default 'space',
  add column if not exists primary_action_target uuid,
  add column if not exists primary_action_icon text not null default 'sparkle';

alter table public.memberships
  add column if not exists nickname text,
  -- moderate.members is a timeout, not a removal: the row stays, muted.
  add column if not exists timeout_until timestamptz;

alter table public.reputation_ledger
  add column if not exists detail text;

/* ---------------------------------------------------------------- invites */

-- Without this a server has exactly one member for ever, which is what made
-- every social surface in the product unobservable.
create table if not exists public.invites (
  code text primary key,
  server_id uuid not null references public.servers (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  -- null means unlimited
  max_uses integer,
  uses integer not null default 0,
  revoked boolean not null default false
);

create index if not exists invites_server_idx on public.invites (server_id);

alter table public.invites enable row level security;

drop policy if exists invites_read on public.invites;
create policy invites_read on public.invites
  for select using (is_server_member(server_id));

drop policy if exists invites_write on public.invites;
create policy invites_write on public.invites
  for all using (has_server_permission(server_id, 'manage.invites'))
  with check (has_server_permission(server_id, 'manage.invites'));

-- Redeeming an invite has to read a row the caller cannot see yet and write a
-- membership for a server they are not in, so it runs as a definer function
-- rather than through the table policies.
create or replace function public.redeem_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_invite invites%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  select * into v_invite from invites where code = p_code;
  if v_invite is null then
    raise exception 'That invite code does not exist';
  end if;
  if v_invite.revoked then
    raise exception 'That invite has been revoked';
  end if;
  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    raise exception 'That invite has expired';
  end if;
  if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then
    raise exception 'That invite has been used up';
  end if;
  if exists (
    select 1 from server_bans b
    where b.server_id = v_invite.server_id and b.user_id = auth.uid()
  ) then
    raise exception 'You cannot rejoin this server';
  end if;

  -- Already a member: succeed quietly rather than burning a use.
  if exists (
    select 1 from memberships m
    where m.server_id = v_invite.server_id and m.user_id = auth.uid()
  ) then
    return v_invite.server_id;
  end if;

  -- The membership trigger grants the server's default role.
  insert into memberships (server_id, user_id) values (v_invite.server_id, auth.uid());
  update invites set uses = uses + 1 where code = p_code;

  return v_invite.server_id;
end;
$$;

/* ------------------------------------------------------------ server bans */

create table if not exists public.server_bans (
  server_id uuid not null references public.servers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  banned_by uuid references public.profiles (id) on delete set null,
  reason text,
  created_at timestamptz not null default now(),
  primary key (server_id, user_id)
);

alter table public.server_bans enable row level security;

drop policy if exists bans_read on public.server_bans;
create policy bans_read on public.server_bans
  for select using (has_server_permission(server_id, 'moderate.ban'));

drop policy if exists bans_write on public.server_bans;
create policy bans_write on public.server_bans
  for all using (has_server_permission(server_id, 'moderate.ban'))
  with check (has_server_permission(server_id, 'moderate.ban'));

/* ---------------------------------------------------------- memberships */

-- Members could join but never leave, and moderators could never remove anyone.
drop policy if exists memberships_delete on public.memberships;
create policy memberships_delete on public.memberships
  for delete using (
    -- leave, yourself
    user_id = auth.uid()
    -- or be removed by somebody who outranks you
    or (
      has_server_permission(server_id, 'moderate.kick')
      and highest_role_rank(server_id, user_id) > highest_role_rank(server_id, auth.uid())
      and not exists (
        select 1 from servers s where s.id = memberships.server_id and s.owner_id = memberships.user_id
      )
    )
  );

drop policy if exists memberships_update on public.memberships;
create policy memberships_update on public.memberships
  for update using (
    -- your own nickname
    user_id = auth.uid()
    or has_server_permission(server_id, 'moderate.nicknames')
    or has_server_permission(server_id, 'moderate.members')
    or has_server_permission(server_id, 'reputation.award')
  );

/* ----------------------------------------------------- message reactions */

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null,
  server_id uuid not null references public.servers (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create index if not exists message_reactions_message_idx
  on public.message_reactions (message_id);

alter table public.message_reactions enable row level security;

drop policy if exists reactions_read on public.message_reactions;
create policy reactions_read on public.message_reactions
  for select using (is_server_member(server_id));

drop policy if exists reactions_insert on public.message_reactions;
create policy reactions_insert on public.message_reactions
  for insert with check (
    user_id = auth.uid() and has_server_permission(server_id, 'message.react')
  );

drop policy if exists reactions_delete on public.message_reactions;
create policy reactions_delete on public.message_reactions
  for delete using (user_id = auth.uid());

/* ------------------------------------------------------------ pinning */

alter table public.messages
  add column if not exists pinned boolean not null default false;

-- Deleting a message was author-only, so no moderator could act on anything.
drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages
  for delete using (
    author_id = auth.uid()
    or exists (
      select 1 from public.spaces sp
      where sp.id = messages.space_id
        and has_server_permission(sp.server_id, 'moderate.messages')
    )
  );

drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages
  for update using (
    author_id = auth.uid()
    or exists (
      select 1 from public.spaces sp
      where sp.id = messages.space_id
        and (
          has_server_permission(sp.server_id, 'moderate.messages')
          or has_server_permission(sp.server_id, 'message.pin')
        )
    )
  );

/* --------------------------------------------------------- read state */

-- The canvas asks for "normal unread indicators". They were hardcoded to false.
create table if not exists public.space_reads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  space_id uuid not null references public.spaces (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (user_id, space_id)
);

alter table public.space_reads enable row level security;

drop policy if exists space_reads_own on public.space_reads;
create policy space_reads_own on public.space_reads
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

/* ------------------------------------------------------- server creation */

-- Creating a server touches five tables. Doing it from the client would leave a
-- half-built server behind on any failure, and the RLS policies on spaces and
-- categories require an owner row that does not exist yet at that point.
create or replace function public.create_server(
  p_name text,
  p_tag text,
  p_description text default ''
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_server uuid;
  v_category uuid;
  v_space uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if length(btrim(p_name)) = 0 then
    raise exception 'A server needs a name';
  end if;

  insert into servers (name, tag, description, owner_id)
  values (btrim(p_name), upper(left(btrim(coalesce(nullif(p_tag, ''), p_name)), 2)), coalesce(p_description, ''), auth.uid())
  returning id into v_server;

  insert into server_categories (server_id, name, position)
  values (v_server, 'General', 0)
  returning id into v_category;

  insert into spaces (server_id, category_id, type, name, topic, position)
  values (v_server, v_category, 'chat', 'general', 'Start here.', 0)
  returning id into v_space;

  update servers set primary_action_target = v_space where id = v_server;

  -- The membership trigger grants the default role the server trigger created.
  insert into memberships (server_id, user_id) values (v_server, auth.uid());

  return v_server;
end;
$$;

/* -------------------------------------------------------------- realtime */

do $$
begin
  begin
    alter publication supabase_realtime add table public.message_reactions;
  exception when duplicate_object then null;
  end;
end;
$$;
