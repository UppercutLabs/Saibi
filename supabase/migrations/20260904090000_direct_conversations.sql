-- Private conversations.
--
-- Until now every message in Saibi belonged to a space, which meant a member
-- had no way to talk to another member privately. A conversation is the first
-- object in the product that is deliberately *not* a space: it has its own
-- membership, its own read state, and no server, no roles and no moderation
-- attached to it. Nothing outside its members can read it, including a server
-- owner, which is the whole point of the object existing.
--
-- Messages stay in one table. A message now belongs to exactly one home — a
-- space or a conversation — so realtime, editing, reactions and attachments
-- keep working unchanged rather than growing a parallel implementation.

/* ------------------------------------------------------------ conversations */

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  -- 'direct' is exactly two people and is deduplicated on open; 'group' is a
  -- named conversation with any number of members.
  kind text not null default 'direct',
  title text,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- denormalised so the conversation list can sort without touching messages
  last_message_at timestamptz not null default now(),
  constraint conversation_kind_known check (kind in ('direct', 'group'))
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  -- read state lives on the membership rather than in its own table: a
  -- conversation has no equivalent of a space someone can see but not be in.
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists conversation_members_user_idx
  on public.conversation_members (user_id);

create index if not exists conversations_recent_idx
  on public.conversations (last_message_at desc);

-- Membership has to be checked from inside the policies on the very table that
-- stores it, so this is a definer function for the same reason is_server_member
-- is: a plain subquery would recurse through RLS.
create or replace function public.is_conversation_member(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = p_conversation and cm.user_id = auth.uid()
  );
$$;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;

drop policy if exists conversations_read on public.conversations;
create policy conversations_read on public.conversations
  for select using (is_conversation_member(id));

-- Renaming a group is the only edit a conversation supports.
drop policy if exists conversations_update on public.conversations;
create policy conversations_update on public.conversations
  for update using (is_conversation_member(id))
  with check (is_conversation_member(id));

drop policy if exists conversation_members_read on public.conversation_members;
create policy conversation_members_read on public.conversation_members
  for select using (is_conversation_member(conversation_id));

-- Your own read receipt, nobody else's.
drop policy if exists conversation_members_update on public.conversation_members;
create policy conversation_members_update on public.conversation_members
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Leaving is a delete of your own row. There is no kick: a conversation has no
-- moderator.
drop policy if exists conversation_members_delete on public.conversation_members;
create policy conversation_members_delete on public.conversation_members
  for delete using (user_id = auth.uid());

-- Adding somebody to a group you are already in.
drop policy if exists conversation_members_insert on public.conversation_members;
create policy conversation_members_insert on public.conversation_members
  for insert with check (
    is_conversation_member(conversation_id)
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.kind = 'group'
    )
    -- and only somebody you share a server with
    and exists (
      select 1
      from public.memberships mine
      join public.memberships theirs on mine.server_id = theirs.server_id
      where mine.user_id = auth.uid() and theirs.user_id = conversation_members.user_id
    )
  );

/* ---------------------------------------------------------------- messages */

alter table public.messages
  add column if not exists conversation_id uuid references public.conversations (id) on delete cascade;

alter table public.messages alter column space_id drop not null;

do $$
begin
  begin
    alter table public.messages
      add constraint message_has_one_home
      check ((space_id is null) <> (conversation_id is null));
  exception when duplicate_object then null;
  end;
end;
$$;

create index if not exists messages_conversation_idx
  on public.messages (conversation_id, sent_at);

-- Every message policy is rewritten to name both homes. A message in a
-- conversation is readable only by its members, and there is no moderation
-- branch for it: nobody outside the conversation may edit or delete anything
-- inside it.
drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages
  for select using (
    (
      space_id is not null
      and exists (
        select 1 from public.spaces sp
        where sp.id = messages.space_id and is_server_member(sp.server_id)
      )
    )
    or (conversation_id is not null and is_conversation_member(conversation_id))
  );

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert with check (
    author_id = auth.uid()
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

drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages
  for update using (
    author_id = auth.uid()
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
    author_id = auth.uid()
    or (
      space_id is not null
      and exists (
        select 1 from public.spaces sp
        where sp.id = messages.space_id
          and has_server_permission(sp.server_id, 'moderate.messages')
      )
    )
  );

-- Sorting the conversation list by its newest message should not mean reading
-- every message, so the timestamp is carried on the conversation.
create or replace function public.touch_conversation()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.conversation_id is not null then
    update conversations
      set last_message_at = new.sent_at
      where id = new.conversation_id and last_message_at < new.sent_at;
  end if;
  return new;
end;
$$;

drop trigger if exists on_conversation_message on public.messages;
create trigger on_conversation_message
  after insert on public.messages
  for each row execute function public.touch_conversation();

/* --------------------------------------------------------------- reactions */

-- A reaction in a conversation has no server, so the column that used to be
-- mandatory becomes the marker for which kind of message was reacted to.
alter table public.message_reactions alter column server_id drop not null;

drop policy if exists reactions_read on public.message_reactions;
create policy reactions_read on public.message_reactions
  for select using (
    (server_id is not null and is_server_member(server_id))
    or exists (
      select 1 from public.messages m
      where m.id = message_reactions.message_id
        and m.conversation_id is not null
        and is_conversation_member(m.conversation_id)
    )
  );

-- message.react is a server permission and has no meaning in a private
-- conversation, so membership is the whole check there.
drop policy if exists reactions_insert on public.message_reactions;
create policy reactions_insert on public.message_reactions
  for insert with check (
    user_id = auth.uid()
    and (
      (server_id is not null and has_server_permission(server_id, 'message.react'))
      or (
        server_id is null
        and exists (
          select 1 from public.messages m
          where m.id = message_reactions.message_id
            and m.conversation_id is not null
            and is_conversation_member(m.conversation_id)
        )
      )
    )
  );

/* ---------------------------------------------------------------- profiles */

-- Reading a profile used to require sharing a server. Somebody you are in a
-- conversation with who then leaves that server would otherwise turn into
-- "Unknown member" inside a thread you can still read, which is worse than
-- showing their name.
drop policy if exists profiles_read_members on public.profiles;
create policy profiles_read_members on public.profiles for select using (
  id = auth.uid()
  or exists (
    select 1
    from public.memberships mine
    join public.memberships theirs on mine.server_id = theirs.server_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  )
  or exists (
    select 1
    from public.conversation_members mine
    join public.conversation_members theirs
      on mine.conversation_id = theirs.conversation_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  )
);

/* -------------------------------------------------------------- opening one */

-- Opening a direct conversation reads rows the caller cannot see yet and writes
-- a membership for a conversation they are not in, so it runs as a definer
-- function. It is idempotent: asking twice returns the same conversation rather
-- than leaving two half-used threads behind.
create or replace function public.open_direct_conversation(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_other = auth.uid() then
    raise exception 'You cannot open a conversation with yourself';
  end if;
  if not exists (select 1 from profiles p where p.id = p_other) then
    raise exception 'That member does not exist';
  end if;
  -- A Saibi account is not a public inbox: you can only open a conversation
  -- with somebody you already share a server with.
  if not exists (
    select 1
    from memberships mine
    join memberships theirs on mine.server_id = theirs.server_id
    where mine.user_id = auth.uid() and theirs.user_id = p_other
  ) then
    raise exception 'You can only message members of a server you are both in';
  end if;

  select c.id into v_id
  from conversations c
  where c.kind = 'direct'
    and exists (
      select 1 from conversation_members a
      where a.conversation_id = c.id and a.user_id = auth.uid()
    )
    and exists (
      select 1 from conversation_members b
      where b.conversation_id = c.id and b.user_id = p_other
    )
    and (select count(*) from conversation_members m where m.conversation_id = c.id) = 2
  limit 1;

  if v_id is not null then
    return v_id;
  end if;

  insert into conversations (kind, created_by) values ('direct', auth.uid())
  returning id into v_id;
  insert into conversation_members (conversation_id, user_id)
  values (v_id, auth.uid()), (v_id, p_other);

  return v_id;
end;
$$;

-- A group is never deduplicated: two groups with the same people are two
-- different conversations, the same way two spaces can share a member list.
create or replace function public.create_group_conversation(p_title text, p_members uuid[])
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_id uuid;
  v_member uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if coalesce(array_length(p_members, 1), 0) = 0 then
    raise exception 'A group needs at least one other member';
  end if;

  foreach v_member in array p_members loop
    if v_member <> auth.uid() and not exists (
      select 1
      from memberships mine
      join memberships theirs on mine.server_id = theirs.server_id
      where mine.user_id = auth.uid() and theirs.user_id = v_member
    ) then
      raise exception 'You can only add members of a server you are both in';
    end if;
  end loop;

  insert into conversations (kind, title, created_by)
  values ('group', nullif(btrim(coalesce(p_title, '')), ''), auth.uid())
  returning id into v_id;

  insert into conversation_members (conversation_id, user_id)
  select v_id, unnest(array_append(p_members, auth.uid()))
  on conflict do nothing;

  return v_id;
end;
$$;

do $$
begin
  begin
    alter publication supabase_realtime add table public.conversations;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.conversation_members;
  exception when duplicate_object then null;
  end;
end;
$$;
