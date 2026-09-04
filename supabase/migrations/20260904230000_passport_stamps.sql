-- Pass[port]: attendance you can prove and carry.
--
-- An RSVP says you meant to come. A stamp says you were there — awarded at the
-- door by whoever ran the event, not by the person collecting it. The two are
-- deliberately separate columns on the same row: `state` is the intention,
-- `attended_at` is the fact.
--
-- Stamps are global the way identity is. A stamp earned in one server is worn
-- on a profile read in another, so the design and the award are both readable
-- to any signed-in member; only the awarding is locked down.

/* ------------------------------------------------------------- attendance */

alter table public.event_attendees
  add column if not exists attended_at timestamptz,
  add column if not exists checked_in_by uuid references public.profiles (id) on delete set null;

/* ----------------------------------------------------------- stamp design */

-- One stamp per event, created with the event so members can see what they are
-- about to earn. The host may redesign it right up to the door.
create table if not exists public.stamps (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  event_id uuid unique references public.events (id) on delete cascade,
  name text not null,
  place text not null default '',
  /* an optional short monogram inked under the mark */
  glyph text not null default '',
  shape text not null default 'round',
  mark text not null default 'seal',
  ink text not null default '#ef143e',
  ink_soft text not null default '#7a0a20',
  issued_on date not null default current_date,
  created_at timestamptz not null default now(),
  constraint stamps_shape_known check (shape in ('round', 'oval', 'shield', 'hex', 'diamond')),
  constraint stamps_mark_known check (
    mark in ('run-club', 'build-night', 'breakfast', 'coworking', 'talk', 'seal')
  )
);

create index if not exists stamps_server_idx on public.stamps (server_id);

/* ------------------------------------------------------ collected stamps */

create table if not exists public.passport_stamps (
  stamp_id uuid not null references public.stamps (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  awarded_at timestamptz not null default now(),
  awarded_by uuid references public.profiles (id) on delete set null,
  primary key (stamp_id, user_id)
);

create index if not exists passport_stamps_user_idx on public.passport_stamps (user_id);

-- The showcase is the member's own edit of their passport: which stamps the
-- mini profile shows, in the order they chose. Five is the display, so five is
-- the constraint.
alter table public.profiles
  add column if not exists showcase_stamp_ids uuid[] not null default '{}';

alter table public.profiles drop constraint if exists profiles_showcase_max_five;
alter table public.profiles
  add constraint profiles_showcase_max_five
  check (coalesce(array_length(showcase_stamp_ids, 1), 0) <= 5);

/* -------------------------------------------------- a stamp per new event */

create or replace function public.stamp_for_event()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into stamps (server_id, event_id, name, place, shape, mark, ink, ink_soft, issued_on)
  values (
    new.server_id,
    new.id,
    new.title,
    new.venue,
    -- the blueprint picks the silhouette so a run club and a talk are not the
    -- same object with a different word on it
    case new.blueprint
      when 'run-club' then 'oval'
      when 'build-night' then 'hex'
      when 'breakfast' then 'round'
      when 'coworking' then 'diamond'
      else 'shield'
    end,
    new.blueprint,
    new.cover_to,
    new.cover_from,
    (new.starts_at at time zone 'utc')::date
  )
  on conflict (event_id) do nothing;
  return new;
end;
$$;

drop trigger if exists events_get_a_stamp on public.events;
create trigger events_get_a_stamp
  after insert on public.events
  for each row execute function public.stamp_for_event();

-- Events that existed before stamps did still deserve theirs.
insert into public.stamps (server_id, event_id, name, place, shape, mark, ink, ink_soft, issued_on)
select
  e.server_id,
  e.id,
  e.title,
  e.venue,
  case e.blueprint
    when 'run-club' then 'oval'
    when 'build-night' then 'hex'
    when 'breakfast' then 'round'
    when 'coworking' then 'diamond'
    else 'shield'
  end,
  e.blueprint,
  e.cover_to,
  e.cover_from,
  (e.starts_at at time zone 'utc')::date
from public.events e
on conflict (event_id) do nothing;

/* ------------------------------------------------------------- the door */

-- Registering somebody who turned up is one act, not three: it marks the RSVP
-- attended, moves a waitlisted arrival into the room, and awards the stamp.
-- Doing it in the client would leave a member stamped but not marked, or the
-- reverse, every time a request failed halfway.
--
-- Capacity is not re-checked here. Capacity governs who may RSVP in advance;
-- the door governs who actually walked in, and the door is the truth.
create or replace function public.check_in_attendee(
  p_event uuid,
  p_user uuid,
  p_attended boolean
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_event events%rowtype;
  v_stamp uuid;
begin
  select * into v_event from events where id = p_event;
  if v_event is null then
    raise exception 'No such event';
  end if;

  if not (
    v_event.host_id = auth.uid()
    or v_event.proposed_by = auth.uid()
    or has_server_permission(v_event.server_id, 'events.checkIn')
    or has_server_permission(v_event.server_id, 'events.approve')
  ) then
    raise exception 'Only the host or somebody with the events permission can run the door';
  end if;

  if not exists (
    select 1 from memberships m where m.server_id = v_event.server_id and m.user_id = p_user
  ) then
    raise exception 'That person is not a member of this server';
  end if;

  select id into v_stamp from stamps where event_id = p_event;
  if v_stamp is null then
    insert into stamps (server_id, event_id, name, place, mark, ink, ink_soft, issued_on)
    values (
      v_event.server_id, p_event, v_event.title, v_event.venue, v_event.blueprint,
      v_event.cover_to, v_event.cover_from, (v_event.starts_at at time zone 'utc')::date
    )
    returning id into v_stamp;
  end if;

  if p_attended then
    insert into event_attendees (event_id, user_id, state, attended_at, checked_in_by)
    values (p_event, p_user, 'going', now(), auth.uid())
    on conflict (event_id, user_id) do update
      set state = 'going', attended_at = now(), checked_in_by = auth.uid();

    insert into passport_stamps (stamp_id, user_id, event_id, awarded_by)
    values (v_stamp, p_user, p_event, auth.uid())
    on conflict (stamp_id, user_id) do nothing;
  else
    update event_attendees
      set attended_at = null, checked_in_by = null
      where event_id = p_event and user_id = p_user;

    delete from passport_stamps where stamp_id = v_stamp and user_id = p_user;
  end if;

  return v_stamp;
end;
$$;

/* ------------------------------------------------------------------- rls */

alter table public.stamps enable row level security;
alter table public.passport_stamps enable row level security;

-- A stamp is worn on a global profile, so the design has to be legible to
-- somebody who is not in the server that issued it — the same rule cosmetics
-- already follow.
drop policy if exists stamps_read on public.stamps;
create policy stamps_read on public.stamps
  for select to authenticated using (true);

drop policy if exists stamps_write on public.stamps;
create policy stamps_write on public.stamps
  for all using (
    has_server_permission(server_id, 'events.approve')
    or exists (
      select 1 from public.events e
      where e.id = stamps.event_id and (e.host_id = auth.uid() or e.proposed_by = auth.uid())
    )
  )
  with check (
    has_server_permission(server_id, 'events.approve')
    or exists (
      select 1 from public.events e
      where e.id = stamps.event_id and (e.host_id = auth.uid() or e.proposed_by = auth.uid())
    )
  );

drop policy if exists passport_read on public.passport_stamps;
create policy passport_read on public.passport_stamps
  for select to authenticated using (true);

-- There is deliberately no insert, update or delete policy: a stamp is only
-- ever awarded through check_in_attendee, which is what makes it worth having.

/* ------------------------------------------------- the door as permission */

-- Running the door is its own job. A volunteer with a clipboard should be able
-- to do it without also being able to approve events, so it is a permission of
-- its own — handed to whoever already approves events, to start with.
update public.roles
  set permissions = array_append(permissions, 'events.checkIn')
  where 'events.approve' = any (permissions)
    and not ('events.checkIn' = any (permissions));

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
             'moderate.nicknames','moderate.kick','moderate.ban','space.view','message.send',
             'message.attach','message.embed','message.react','message.pin',
             'message.mentionEveryone','knowledge.promote','knowledge.edit',
             'solution.markAny','events.propose','events.approve','events.manageHosts',
             'events.checkIn','live.connect','live.speak','live.video','live.openRoom',
             'live.moderate','repo.link','repo.comment','agent.ask','reputation.award'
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
