-- Repositories, cosmetics, server themes and live-room state.

/* ---------------------------------------------------------- repositories */

-- The canvas records "repository as space or attachable object" as an open
-- decision, so this keeps both doors open exactly as the type does: a
-- repository is its own row, and repository_links attaches it to anything.
-- Nothing here forecloses making it a space later.
create table if not exists public.repositories (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  owner text not null,
  name text not null,
  description text not null default '',
  language text not null default '',
  language_color text not null default '#8b5cf6',
  default_branch text not null default 'main',
  topics text[] not null default '{}',
  readme_excerpt text not null default '',
  -- counts are a cache of the last sync; nothing computes them locally
  stars integer not null default 0,
  forks integer not null default 0,
  open_issues integer not null default 0,
  open_pull_requests integer not null default 0,
  linked_by uuid references public.profiles (id) on delete set null,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (server_id, owner, name)
);

create table if not exists public.repository_links (
  repository_id uuid not null references public.repositories (id) on delete cascade,
  target_type text not null,
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (repository_id, target_type, target_id),
  constraint repo_link_target_known check (
    target_type in ('server', 'space', 'profile', 'project', 'event')
  )
);

alter table public.repositories enable row level security;
alter table public.repository_links enable row level security;

drop policy if exists repos_read on public.repositories;
create policy repos_read on public.repositories
  for select using (is_server_member(server_id));

drop policy if exists repos_write on public.repositories;
create policy repos_write on public.repositories
  for all using (has_server_permission(server_id, 'repo.link'))
  with check (has_server_permission(server_id, 'repo.link'));

drop policy if exists repo_links_read on public.repository_links;
create policy repo_links_read on public.repository_links
  for select using (
    exists (select 1 from public.repositories r
            where r.id = repository_links.repository_id and is_server_member(r.server_id))
  );

drop policy if exists repo_links_write on public.repository_links;
create policy repo_links_write on public.repository_links
  for all using (
    exists (select 1 from public.repositories r
            where r.id = repository_links.repository_id
              and has_server_permission(r.server_id, 'repo.link'))
  );

do $$
begin
  begin
    alter table public.spaces
      add constraint spaces_repository_fk
      foreign key (repository_id) references public.repositories (id) on delete set null;
  exception when duplicate_object then null;
  end;
end;
$$;

/* ------------------------------------------------------------- cosmetics */

-- Cosmetics are global to a member and mix freely across servers, so ownership
-- hangs off the profile rather than off a membership.
create table if not exists public.cosmetics (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  name text not null,
  -- null for items Saibi issues itself
  server_id uuid references public.servers (id) on delete cascade,
  source_kind text not null default 'purchase',
  source_detail text not null default '',
  price integer not null default 0,
  -- constrained tokens, never free CSS: template, up to two palette colours,
  -- and an accent from a whitelist. The renderer reads nothing else.
  template text not null,
  color_primary text not null,
  color_secondary text,
  accent text not null default 'none',
  glyph text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint cosmetic_kind_known check (kind in ('frame', 'banner', 'emoji', 'sticker', 'badge')),
  constraint cosmetic_accent_known check (accent in ('star', 'spark', 'orbit', 'wave', 'none')),
  constraint cosmetic_source_known check (source_kind in ('purchase', 'achievement', 'event', 'role'))
);

create table if not exists public.member_cosmetics (
  user_id uuid not null references public.profiles (id) on delete cascade,
  cosmetic_id uuid not null references public.cosmetics (id) on delete cascade,
  acquired_at timestamptz not null default now(),
  primary key (user_id, cosmetic_id)
);

alter table public.profiles
  add column if not exists equipped_frame_id uuid references public.cosmetics (id) on delete set null,
  add column if not exists equipped_banner_id uuid references public.cosmetics (id) on delete set null,
  add column if not exists equipped_badge_ids uuid[] not null default '{}';

alter table public.cosmetics enable row level security;
alter table public.member_cosmetics enable row level security;

-- A cosmetic is worn anywhere, so anybody signed in may read the catalogue;
-- otherwise a frame earned in one server would fail to render in another.
drop policy if exists cosmetics_read on public.cosmetics;
create policy cosmetics_read on public.cosmetics
  for select to authenticated using (true);

drop policy if exists cosmetics_write on public.cosmetics;
create policy cosmetics_write on public.cosmetics
  for all using (
    server_id is not null and has_server_permission(server_id, 'manage.cosmetics')
  )
  with check (
    server_id is not null and has_server_permission(server_id, 'manage.cosmetics')
  );

drop policy if exists member_cosmetics_read on public.member_cosmetics;
create policy member_cosmetics_read on public.member_cosmetics
  for select to authenticated using (true);

drop policy if exists member_cosmetics_write on public.member_cosmetics;
create policy member_cosmetics_write on public.member_cosmetics
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

/* ---------------------------------------------------------------- themes */

create table if not exists public.themes (
  id text primary key,
  name text not null,
  author text not null default 'Saibi',
  server_id uuid references public.servers (id) on delete cascade,
  appearance text not null default 'dark',
  -- one flat object of colour tokens; the client rejects any key it does not
  -- know, so a theme can never reach a selector, a size or a URL
  tokens jsonb not null,
  preview text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint theme_appearance_known check (appearance in ('dark', 'light'))
);

alter table public.themes enable row level security;

drop policy if exists themes_read on public.themes;
create policy themes_read on public.themes
  for select to authenticated using (true);

drop policy if exists themes_write on public.themes;
create policy themes_write on public.themes
  for all using (server_id is not null and has_server_permission(server_id, 'manage.theme'))
  with check (server_id is not null and has_server_permission(server_id, 'manage.theme'));

/* ------------------------------------------------------------ live rooms */

-- Room state only. No media passes through here: opening, closing and who is
-- present are community decisions, and the canvas wants rooms that can be shut
-- so they stay purposeful. Actual audio and video need a media service.
create table if not exists public.live_rooms (
  space_id uuid primary key references public.spaces (id) on delete cascade,
  server_id uuid not null references public.servers (id) on delete cascade,
  state text not null default 'closed',
  medium text not null default 'audio',
  topic text,
  capacity integer not null default 12,
  opened_by uuid references public.profiles (id) on delete set null,
  opened_at timestamptz,
  constraint room_state_known check (state in ('open', 'closed')),
  constraint room_medium_known check (medium in ('audio', 'video'))
);

create table if not exists public.live_participants (
  space_id uuid not null references public.live_rooms (space_id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  muted boolean not null default false,
  video_on boolean not null default false,
  screen_sharing boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

alter table public.live_rooms enable row level security;
alter table public.live_participants enable row level security;

drop policy if exists rooms_read on public.live_rooms;
create policy rooms_read on public.live_rooms
  for select using (is_server_member(server_id));

drop policy if exists rooms_write on public.live_rooms;
create policy rooms_write on public.live_rooms
  for all using (has_server_permission(server_id, 'live.openRoom'))
  with check (has_server_permission(server_id, 'live.openRoom'));

drop policy if exists participants_read on public.live_participants;
create policy participants_read on public.live_participants
  for select using (
    exists (select 1 from public.live_rooms r
            where r.space_id = live_participants.space_id and is_server_member(r.server_id))
  );

-- You control your own presence in a room; a moderator can remove anyone.
drop policy if exists participants_write on public.live_participants;
create policy participants_write on public.live_participants
  for all using (
    user_id = auth.uid()
    or exists (select 1 from public.live_rooms r
               where r.space_id = live_participants.space_id
                 and has_server_permission(r.server_id, 'live.moderate'))
  )
  with check (
    user_id = auth.uid()
    or exists (select 1 from public.live_rooms r
               where r.space_id = live_participants.space_id
                 and has_server_permission(r.server_id, 'live.moderate'))
  );

-- A room row appears with its space, so an audio or video space is never
-- missing the state the interface reads.
create or replace function public.seed_live_room()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.type in ('audio', 'video') then
    insert into live_rooms (space_id, server_id, medium, state)
    values (new.id, new.server_id, new.type, 'closed')
    on conflict (space_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_space_created_room on public.spaces;
create trigger on_space_created_room
  after insert on public.spaces
  for each row execute function public.seed_live_room();

insert into public.live_rooms (space_id, server_id, medium, state)
select id, server_id, type, 'closed' from public.spaces where type in ('audio', 'video')
on conflict (space_id) do nothing;

do $$
begin
  begin
    alter publication supabase_realtime add table public.live_participants;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.live_rooms;
  exception when duplicate_object then null;
  end;
end;
$$;
