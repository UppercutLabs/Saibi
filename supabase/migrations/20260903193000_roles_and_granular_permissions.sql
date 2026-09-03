-- Roles.
--
-- Until now a server had an owner and nothing else: `resolvePermissions` gave the
-- owner everything and every other member nothing, because there was no roles
-- table to read. This adds one, plus the join table that grants a role to a
-- member, plus the hierarchy rules that stop a role manager from promoting
-- themselves past the person who gave them the job.

/* ------------------------------------------------------------------ tables */

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  name text not null,
  -- null renders the default username treatment
  color text,
  -- second stop; only the styles that declare it in ROLE_STYLES use this
  color_secondary text,
  style text not null default 'flat',
  -- lower rank sorts higher. rank 0 is the top role.
  rank integer not null default 100,
  permissions text[] not null default '{}',
  reputation_threshold integer,
  earned_by text,
  hoisted boolean not null default false,
  -- the role every member holds on joining. exactly one per server.
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  constraint roles_style_known check (
    style in ('flat', 'gradient', 'iridescent', 'chrome', 'foil', 'prism', 'holographic')
  ),
  constraint roles_name_not_blank check (length(btrim(name)) > 0)
);

create index if not exists roles_server_rank_idx on public.roles (server_id, rank);
create unique index if not exists roles_one_default_per_server
  on public.roles (server_id) where is_default;

create table if not exists public.member_roles (
  role_id uuid not null references public.roles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  server_id uuid not null references public.servers (id) on delete cascade,
  granted_at timestamptz not null default now(),
  primary key (role_id, user_id)
);

create index if not exists member_roles_server_user_idx
  on public.member_roles (server_id, user_id);

/* --------------------------------------------------------------- resolution */

-- The set of permissions the given user holds in the given server. Mirrors
-- src/state/permissions.ts: the owner holds everything; otherwise it is the
-- union of every role held, where "held" means granted explicitly OR unlocked
-- by reaching the role's reputation threshold.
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
             'manage.terminology','moderate.messages','moderate.members',
             'moderate.nicknames','moderate.kick','moderate.ban','message.send',
             'message.attach','message.embed','message.react','message.pin',
             'message.mentionEveryone','knowledge.promote','knowledge.edit',
             'solution.markAny','events.propose','events.approve','events.manageHosts',
             'live.connect','live.speak','live.video','live.openRoom','live.moderate',
             'repo.link','repo.comment','reputation.award'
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

create or replace function public.has_server_permission(p_server uuid, p_perm text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select p_perm = any(public.server_permissions(p_server, auth.uid()));
$$;

-- The rank of the highest role the user holds. The owner sits above every role,
-- which is why they get -1 rather than 0.
create or replace function public.highest_role_rank(p_server uuid, p_user uuid)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $$
  select case
    when exists (select 1 from servers s where s.id = p_server and s.owner_id = p_user) then -1
    else coalesce((
      select min(r.rank)
      from member_roles mr
      join roles r on r.id = mr.role_id
      where mr.user_id = p_user and mr.server_id = p_server
    ), 2147483647)
  end;
$$;

-- Whether the caller may create, edit or delete a role at the given rank
-- carrying the given permissions.
--
-- Owners may do anything. Anybody else needs manage.roles, must stay strictly
-- below their own highest role in the hierarchy, and may not grant a permission
-- they do not themselves hold — so manage.roles cannot be used to climb.
create or replace function public.can_manage_role(
  p_server uuid,
  p_rank integer,
  p_permissions text[]
)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    exists (select 1 from servers s where s.id = p_server and s.owner_id = auth.uid())
    or (
      public.has_server_permission(p_server, 'manage.roles')
      and p_rank > public.highest_role_rank(p_server, auth.uid())
      and coalesce(p_permissions, '{}'::text[])
          <@ public.server_permissions(p_server, auth.uid())
    );
$$;

/* ---------------------------------------------------------- default role */

-- Every server needs one role that new members receive, or a fresh server is
-- owner-only and nobody else can even post.
create or replace function public.ensure_default_role(p_server uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_role uuid;
begin
  select id into v_role from roles where server_id = p_server and is_default;
  if v_role is null then
    insert into roles (server_id, name, color, style, rank, permissions, hoisted, is_default, earned_by)
    values (
      p_server,
      'Member',
      null,
      'flat',
      1000,
      array[
        'message.send','message.attach','message.embed','message.react',
        'events.propose','live.connect','live.speak','live.video','repo.comment'
      ],
      false,
      true,
      'Everyone who joins the server.'
    )
    returning id into v_role;
  end if;
  return v_role;
end;
$$;

create or replace function public.grant_default_role()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_role uuid;
begin
  v_role := public.ensure_default_role(new.server_id);
  insert into member_roles (role_id, user_id, server_id)
  values (v_role, new.user_id, new.server_id)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_membership_created on public.memberships;
create trigger on_membership_created
  after insert on public.memberships
  for each row execute function public.grant_default_role();

-- A server created from the app gets its default role immediately, so the
-- roles panel is never empty.
create or replace function public.seed_server_roles()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform public.ensure_default_role(new.id);
  return new;
end;
$$;

drop trigger if exists on_server_created on public.servers;
create trigger on_server_created
  after insert on public.servers
  for each row execute function public.seed_server_roles();

/* --------------------------------------------------------------------- rls */

alter table public.roles enable row level security;
alter table public.member_roles enable row level security;

drop policy if exists roles_read on public.roles;
create policy roles_read on public.roles
  for select using (is_server_member(server_id));

drop policy if exists roles_insert on public.roles;
create policy roles_insert on public.roles
  for insert with check (can_manage_role(server_id, rank, permissions));

drop policy if exists roles_update on public.roles;
create policy roles_update on public.roles
  for update
  using (can_manage_role(server_id, rank, permissions))
  with check (can_manage_role(server_id, rank, permissions));

-- The default role is the floor of the permission model; deleting it would
-- silently mute every member, so it is not deletable at all.
drop policy if exists roles_delete on public.roles;
create policy roles_delete on public.roles
  for delete using (not is_default and can_manage_role(server_id, rank, permissions));

drop policy if exists member_roles_read on public.member_roles;
create policy member_roles_read on public.member_roles
  for select using (is_server_member(server_id));

drop policy if exists member_roles_insert on public.member_roles;
create policy member_roles_insert on public.member_roles
  for insert with check (
    exists (
      select 1 from public.roles r
      where r.id = member_roles.role_id
        and r.server_id = member_roles.server_id
        and can_manage_role(r.server_id, r.rank, r.permissions)
    )
  );

drop policy if exists member_roles_delete on public.member_roles;
create policy member_roles_delete on public.member_roles
  for delete using (
    exists (
      select 1 from public.roles r
      where r.id = member_roles.role_id
        and not r.is_default
        and can_manage_role(r.server_id, r.rank, r.permissions)
    )
  );

/* --------------------------------------------------------------- backfill */

-- Existing servers predate the triggers above.
do $$
declare
  v_server record;
  v_role uuid;
begin
  for v_server in select id from public.servers loop
    v_role := public.ensure_default_role(v_server.id);
    insert into member_roles (role_id, user_id, server_id)
    select v_role, m.user_id, m.server_id
    from public.memberships m
    where m.server_id = v_server.id
    on conflict do nothing;
  end loop;
end;
$$;

-- A worked example of the premium styling on the Saibi server, so the first
-- thing an owner sees in the editor is not an empty list.
insert into public.roles (server_id, name, color, color_secondary, style, rank, permissions, hoisted, earned_by)
select
  '94e1254e-82fc-468f-a89e-ecb9cd127dc9',
  'Founder',
  '#ef143e',
  '#ffb457',
  'foil',
  0,
  array[
    'manage.server','manage.branding','manage.spaces','manage.categories','manage.roles',
    'manage.theme','manage.invites','manage.cosmetics','manage.terminology',
    'moderate.messages','moderate.members','moderate.nicknames','moderate.kick','moderate.ban',
    'message.send','message.attach','message.embed','message.react','message.pin',
    'message.mentionEveryone','knowledge.promote','knowledge.edit','solution.markAny',
    'events.propose','events.approve','events.manageHosts','live.connect','live.speak',
    'live.video','live.openRoom','live.moderate','repo.link','repo.comment','reputation.award'
  ],
  true,
  'Started the server.'
where exists (select 1 from public.servers where id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9')
  and not exists (
    select 1 from public.roles
    where server_id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9' and name = 'Founder'
  );

insert into public.member_roles (role_id, user_id, server_id)
select r.id, s.owner_id, s.id
from public.servers s
join public.roles r on r.server_id = s.id and r.name = 'Founder'
where s.id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9'
on conflict do nothing;
