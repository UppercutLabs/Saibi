-- Chapters, events and projects: the IRL half of the canvas, which existed only
-- as fixtures. Members propose, the server team approves — so the proposal
-- status is a column with its own permission, not a client-side flag.

/* -------------------------------------------------------------- chapters */

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  name text not null,
  city text not null default '',
  country text not null default '',
  space_id uuid references public.spaces (id) on delete set null,
  founded_on date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.chapter_ambassadors (
  chapter_id uuid not null references public.chapters (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (chapter_id, user_id)
);

/* ---------------------------------------------------------------- events */

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  chapter_id uuid references public.chapters (id) on delete set null,
  title text not null,
  summary text not null default '',
  blueprint text not null default 'talk',
  host_id uuid references public.profiles (id) on delete set null,
  starts_at timestamptz not null,
  duration_minutes integer not null default 60,
  venue text not null default '',
  address text not null default '',
  capacity integer not null default 30,
  -- members propose; approving needs events.approve
  proposal_status text not null default 'awaiting-approval',
  proposed_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  recurrence_rule text,
  occurrences integer not null default 0,
  cover_from text not null default '#3a1620',
  cover_to text not null default '#12070c',
  linked_repository_id uuid,
  linked_project_id uuid,
  created_at timestamptz not null default now(),
  constraint events_status_known check (
    proposal_status in ('draft', 'awaiting-approval', 'approved', 'declined')
  ),
  constraint events_blueprint_known check (
    blueprint in ('run-club', 'build-night', 'breakfast', 'coworking', 'talk')
  )
);

create index if not exists events_server_starts_idx on public.events (server_id, starts_at);

-- Capacity is real: past it, an RSVP lands on the waitlist instead.
create table if not exists public.event_attendees (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  state text not null default 'going',
  created_at timestamptz not null default now(),
  primary key (event_id, user_id),
  constraint rsvp_state_known check (state in ('going', 'waitlisted', 'not-going'))
);

/* -------------------------------------------------------------- projects */

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete set null,
  name text not null,
  summary text not null default '',
  status text not null default 'proposed',
  milestones jsonb not null default '[]'::jsonb,
  open_roles text[] not null default '{}',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint projects_status_known check (status in ('proposed', 'active', 'shipped'))
);

create table if not exists public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'contributor',
  primary key (project_id, user_id),
  constraint project_role_known check (role in ('lead', 'contributor'))
);

/* ------------------------------------------------------------------- rls */

alter table public.chapters enable row level security;
alter table public.chapter_ambassadors enable row level security;
alter table public.events enable row level security;
alter table public.event_attendees enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;

drop policy if exists chapters_read on public.chapters;
create policy chapters_read on public.chapters
  for select using (is_server_member(server_id));

drop policy if exists chapters_write on public.chapters;
create policy chapters_write on public.chapters
  for all using (has_server_permission(server_id, 'events.approve'))
  with check (has_server_permission(server_id, 'events.approve'));

drop policy if exists chapter_amb_read on public.chapter_ambassadors;
create policy chapter_amb_read on public.chapter_ambassadors
  for select using (
    exists (select 1 from public.chapters c
            where c.id = chapter_ambassadors.chapter_id and is_server_member(c.server_id))
  );

drop policy if exists chapter_amb_write on public.chapter_ambassadors;
create policy chapter_amb_write on public.chapter_ambassadors
  for all using (
    exists (select 1 from public.chapters c
            where c.id = chapter_ambassadors.chapter_id
              and has_server_permission(c.server_id, 'events.manageHosts'))
  );

drop policy if exists events_read on public.events;
create policy events_read on public.events
  for select using (is_server_member(server_id));

-- Proposing and approving are different permissions, so they are different
-- policies: anyone with events.propose may create a row, but only somebody with
-- events.approve may change its status.
drop policy if exists events_insert on public.events;
create policy events_insert on public.events
  for insert with check (
    has_server_permission(server_id, 'events.propose') and proposed_by = auth.uid()
  );

drop policy if exists events_update on public.events;
create policy events_update on public.events
  for update using (
    has_server_permission(server_id, 'events.approve')
    or (proposed_by = auth.uid() and proposal_status in ('draft', 'awaiting-approval'))
  );

drop policy if exists events_delete on public.events;
create policy events_delete on public.events
  for delete using (
    has_server_permission(server_id, 'events.approve') or proposed_by = auth.uid()
  );

drop policy if exists attendees_read on public.event_attendees;
create policy attendees_read on public.event_attendees
  for select using (
    exists (select 1 from public.events e
            where e.id = event_attendees.event_id and is_server_member(e.server_id))
  );

drop policy if exists attendees_write on public.event_attendees;
create policy attendees_write on public.event_attendees
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects
  for select using (is_server_member(server_id));

drop policy if exists projects_write on public.projects;
create policy projects_write on public.projects
  for all using (has_server_permission(server_id, 'manage.spaces'))
  with check (has_server_permission(server_id, 'manage.spaces'));

drop policy if exists project_members_read on public.project_members;
create policy project_members_read on public.project_members
  for select using (
    exists (select 1 from public.projects p
            where p.id = project_members.project_id and is_server_member(p.server_id))
  );

-- Joining a project is self-service; adding somebody else is not.
drop policy if exists project_members_write on public.project_members;
create policy project_members_write on public.project_members
  for all using (
    user_id = auth.uid()
    or exists (select 1 from public.projects p
               where p.id = project_members.project_id
                 and has_server_permission(p.server_id, 'manage.spaces'))
  )
  with check (
    user_id = auth.uid()
    or exists (select 1 from public.projects p
               where p.id = project_members.project_id
                 and has_server_permission(p.server_id, 'manage.spaces'))
  );

/* -------------------------------------------------------------- rsvp rpc */

-- Capacity has to be checked and the row written in one place, or two people
-- racing for the last seat both get it.
create or replace function public.set_rsvp(p_event uuid, p_state text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_event events%rowtype;
  v_going integer;
  v_final text;
begin
  select * into v_event from events where id = p_event;
  if v_event is null then
    raise exception 'No such event';
  end if;
  if not is_server_member(v_event.server_id) then
    raise exception 'Not a member of this server';
  end if;

  if p_state = 'not-going' then
    delete from event_attendees where event_id = p_event and user_id = auth.uid();
    return 'not-going';
  end if;

  select count(*) into v_going
  from event_attendees
  where event_id = p_event and state = 'going' and user_id <> auth.uid();

  v_final := case when v_going >= v_event.capacity then 'waitlisted' else 'going' end;

  insert into event_attendees (event_id, user_id, state)
  values (p_event, auth.uid(), v_final)
  on conflict (event_id, user_id) do update set state = excluded.state;

  return v_final;
end;
$$;

-- When somebody with capacity leaves, the longest-waiting person moves up.
--
-- The promotion below is itself an update on this table, so without the depth
-- guard the trigger re-enters itself once per person promoted. It only ever has
-- to run at the top level: by the time the outer call returns, the waitlist has
-- already been drained as far as capacity allows.
create or replace function public.promote_from_waitlist()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_event uuid := coalesce(old.event_id, new.event_id);
  v_capacity integer;
  v_going integer;
  v_next uuid;
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;

  select capacity into v_capacity from events where id = v_event;
  select count(*) into v_going from event_attendees
    where event_id = v_event and state = 'going';

  while v_going < v_capacity loop
    select user_id into v_next from event_attendees
      where event_id = v_event and state = 'waitlisted'
      order by created_at limit 1;
    exit when v_next is null;
    update event_attendees set state = 'going'
      where event_id = v_event and user_id = v_next;
    v_going := v_going + 1;
  end loop;

  return null;
end;
$$;

drop trigger if exists waitlist_promotes on public.event_attendees;
create trigger waitlist_promotes
  after delete or update on public.event_attendees
  for each row execute function public.promote_from_waitlist();

/* -------------------------------------------------------- space back-refs */

do $$
begin
  begin
    alter table public.spaces
      add constraint spaces_chapter_fk
      foreign key (chapter_id) references public.chapters (id) on delete set null;
  exception when duplicate_object then null;
  end;
end;
$$;
