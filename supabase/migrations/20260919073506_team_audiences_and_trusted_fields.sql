-- Team access is an explicit role grant; earned standing never implies staff.
alter table public.roles add column is_staff boolean not null default false;
alter table public.roles add constraint roles_staff_explicit check (not is_staff or (not is_default and reputation_threshold is null));
alter table public.spaces add column audience text not null default 'community' check(audience in ('community','team'));
create function public.is_team_member(p_server uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and public.is_server_member(p_server) and (
    exists(select 1 from public.servers where id=p_server and owner_id=auth.uid()) or
    exists(select 1 from public.member_roles mr join public.roles r on r.id=mr.role_id
      where mr.server_id=p_server and r.server_id=p_server and mr.user_id=auth.uid() and r.is_staff)
  );
$$;
create function public.can_access_audience(p_server uuid,p_audience text) returns boolean
language sql stable security definer set search_path='' as $$
  select public.is_server_member(p_server) and (p_audience='community' or (p_audience='team' and public.is_team_member(p_server)));
$$;
-- Used by the SQL and browser permission models to separate recognition from control.
create function public.is_staff_permission(p_permission text) returns boolean
language sql immutable set search_path='' as $$
  select p_permission like 'manage.%' or p_permission like 'moderate.%'
    or p_permission in ('solution.markAny','events.approve','events.manageHosts','events.checkIn','live.moderate','repo.link','knowledge.promote','knowledge.edit','reputation.award','message.mentionEveryone');
$$;
CREATE OR REPLACE FUNCTION public.has_space_permission(p_space uuid, p_perm text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_space spaces%rowtype;
  v_granted boolean;
  v_override jsonb;
  v_role_ids uuid[];
begin
  if auth.uid() is null then
    return false;
  end if;

  select * into v_space from spaces where id = p_space;
  if v_space is null then
    return false;
  end if;

  -- The owner cannot be locked out of their own server, by an override or
  -- otherwise. Same rule as the client resolver.
  if exists (
    select 1 from servers s where s.id = v_space.server_id and s.owner_id = auth.uid()
  ) then
    return true;
  end if;

  if not is_server_member(v_space.server_id) then
    return false;
  end if;

  if not public.can_access_audience(v_space.server_id,v_space.audience) then return false; end if;

  v_granted := has_server_permission(v_space.server_id, p_perm);

  -- Roles held: granted outright, plus any whose reputation threshold is met.
  select coalesce(array_agg(r.id), '{}'::uuid[]) into v_role_ids
  from roles r
  where r.server_id = v_space.server_id
    and (
      exists (
        select 1 from member_roles mr
        where mr.role_id = r.id and mr.user_id = auth.uid()
      )
      or (
        r.reputation_threshold is not null
        and exists (
          select 1 from memberships m
          where m.server_id = v_space.server_id
            and m.user_id = auth.uid()
            and m.reputation >= r.reputation_threshold
        )
      )
    );

  for v_override in
    select o
    from jsonb_array_elements(coalesce(v_space.permission_overrides, '[]'::jsonb)) o
    where o->>'permission' = p_perm
    order by
      -- @everyone first, then weakest role to strongest.
      case when o->>'roleId' is null then 0 else 1 end,
      coalesce((select r.rank from roles r where r.id::text = o->>'roleId'), 2147483647) desc
  loop
    if v_override->>'roleId' is null
       or (v_override->>'roleId')::uuid = any(v_role_ids) then
      v_granted := (v_override->>'effect') = 'allow';
    end if;
  end loop;

  if public.is_staff_permission(p_perm) and not public.has_server_permission(v_space.server_id,p_perm) then return false; end if;
  return v_granted;
end;
$function$;
CREATE OR REPLACE FUNCTION public.server_permissions(p_server uuid, p_user uuid)
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
        select permission
        from memberships m
        join roles r on r.server_id = m.server_id
        cross join lateral unnest(r.permissions) permission
        where m.user_id = p_user
          and m.server_id = p_server
          and r.reputation_threshold is not null
          and m.reputation >= r.reputation_threshold
          and not public.is_staff_permission(permission)
      ) unioned
    ), '{}'::text[])
  end;
$function$;

alter table public.knowledge_articles add column audience text not null default 'community' check(audience in ('community','team')),
  add column space_id uuid references public.spaces(id) on delete cascade;
alter table public.events add column audience text not null default 'community' check(audience in ('community','team')),
  add column space_id uuid references public.spaces(id) on delete set null;
alter table public.chapters add column audience text not null default 'community' check(audience in ('community','team'));
alter table public.repositories add column audience text not null default 'community' check(audience in ('community','team'));
create policy spaces_audience on public.spaces as restrictive for all to authenticated
using(public.can_access_audience(server_id,audience)) with check(public.can_access_audience(server_id,audience));
create policy knowledge_audience on public.knowledge_articles as restrictive for all to authenticated
using(public.can_access_audience(server_id,audience) and (space_id is null or public.has_space_permission(space_id,'space.view')))
with check(public.can_access_audience(server_id,audience) and (space_id is null or exists(select 1 from public.spaces where id=space_id and server_id=knowledge_articles.server_id and audience=knowledge_articles.audience and public.has_space_permission(id,'space.view'))));
create policy events_audience on public.events as restrictive for all to authenticated
using(public.can_access_audience(server_id,audience) and (space_id is null or public.has_space_permission(space_id,'space.view')))
with check(public.can_access_audience(server_id,audience) and (space_id is null or exists(select 1 from public.spaces where id=space_id and server_id=events.server_id and audience=events.audience and public.has_space_permission(id,'space.view'))));
create policy chapters_audience on public.chapters as restrictive for all to authenticated
using(public.can_access_audience(server_id,audience)) with check(public.can_access_audience(server_id,audience));
create function public.can_read_repository(p_repository uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.repositories r where r.id=p_repository
    and public.can_access_audience(r.server_id,r.audience)
    and (exists(select 1 from public.spaces s where s.repository_id=r.id and public.has_space_permission(s.id,'space.view'))
      or (public.is_team_member(r.server_id) and public.has_server_permission(r.server_id,'repo.link'))));
$$;
create policy repositories_audience on public.repositories as restrictive for select to authenticated using(public.can_read_repository(id));
create policy repositories_write_audience on public.repositories as restrictive for all to authenticated
using(public.can_access_audience(server_id,audience)) with check(public.can_access_audience(server_id,audience));
create policy projects_audience on public.projects as restrictive for all to authenticated
using(public.has_space_permission(space_id,'space.view')) with check(public.has_space_permission(space_id,'space.view'));
create policy rooms_audience on public.live_rooms as restrictive for all to authenticated
using(public.has_space_permission(space_id,'space.view')) with check(public.has_space_permission(space_id,'space.view'));
create policy participants_audience on public.live_participants as restrictive for all to authenticated
using(public.has_space_permission(space_id,'space.view')) with check(public.has_space_permission(space_id,'space.view'));
create policy attendees_audience on public.event_attendees as restrictive for select to authenticated
using(exists(select 1 from public.events e where e.id=event_id));
create policy stamps_audience on public.stamps as restrictive for all to authenticated
using(server_id is null or (public.is_server_member(server_id) and (event_id is null or exists(select 1 from public.events where id=stamps.event_id))))
with check(server_id is not null and public.is_server_member(server_id) and (event_id is null or exists(select 1 from public.events where id=stamps.event_id)));
create policy passport_audience on public.passport_stamps as restrictive for select to authenticated
using(exists(select 1 from public.stamps where id=stamp_id));
create policy runs_audience on public.agent_runs as restrictive for select to authenticated
using(public.is_server_member(server_id) and (space_id is null or public.has_space_permission(space_id,'space.view'))
 and (question_id is null or exists(select 1 from public.support_questions q where q.id=question_id))
 and (user_id=auth.uid() or public.has_server_permission(server_id,'manage.agent')));
-- Definer retrieval must use article RLS too, including Team and originating space.
CREATE OR REPLACE FUNCTION public.agent_corpus(p_server uuid, p_limit integer DEFAULT 40)
 RETURNS TABLE(id uuid, title text, summary text, body text)
 LANGUAGE sql
 STABLE SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
  select a.id, a.title, coalesce(a.summary, ''), a.body
  from knowledge_articles a
  where a.server_id = p_server
    and is_server_member(p_server)
    and has_server_permission(p_server, 'agent.ask')
  order by a.created_at desc
  limit greatest(coalesce(p_limit, 40), 1);
$function$;

-- Invite controls cannot rewrite the server identity or usage accounting.
revoke update on public.invites from anon,authenticated;
grant update(expires_at,max_uses,revoked) on public.invites to authenticated;
drop policy invites_read on public.invites;
create policy invites_read on public.invites for select to authenticated using(public.has_server_permission(server_id,'manage.invites'));
drop policy invites_write on public.invites;
create policy invites_insert on public.invites for insert to authenticated with check(
 public.has_server_permission(server_id,'manage.invites') and created_by=auth.uid() and uses=0 and not revoked
 and code ~ '^[A-Z2-9]{8}$' and (max_uses is null or max_uses>0));
create policy invites_update on public.invites for update to authenticated
using(public.has_server_permission(server_id,'manage.invites')) with check(public.has_server_permission(server_id,'manage.invites') and (max_uses is null or max_uses>0));
create policy invites_delete on public.invites for delete to authenticated using(public.has_server_permission(server_id,'manage.invites'));
-- A question starts open, in its actual server, with a bounded optional pool.
drop policy questions_insert on public.support_questions;
create policy questions_insert on public.support_questions for insert to authenticated with check(
 author_id=auth.uid() and status='open' and reputation_pool between 0 and 1000 and public.has_space_permission(space_id,'space.view')
 and public.has_space_permission(space_id,'message.send') and exists(select 1 from public.spaces where id=space_id and server_id=support_questions.server_id));
drop policy project_members_write on public.project_members;
create policy project_members_insert on public.project_members for insert to authenticated with check(exists(
 select 1 from public.projects p where p.id=project_id and public.has_space_permission(p.space_id,'space.view')
 and ((user_id=auth.uid() and role='contributor') or public.has_server_permission(p.server_id,'manage.spaces'))));
create policy project_members_delete on public.project_members for delete to authenticated using(exists(
 select 1 from public.projects p where p.id=project_id and public.has_space_permission(p.space_id,'space.view')
 and (user_id=auth.uid() or public.has_server_permission(p.server_id,'manage.spaces'))));
revoke update on public.project_members from anon,authenticated;
-- Free catalogue acquisitions remain available; paid/earned ownership is server issued.
revoke insert,update,delete on public.member_cosmetics from anon,authenticated;
drop policy member_cosmetics_write on public.member_cosmetics;
create function public.acquire_free_cosmetic(p_cosmetic uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c public.cosmetics%rowtype;
begin
 if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
 select * into c from public.cosmetics where id=p_cosmetic;
 if not found or c.price<>0 or c.source_kind<>'purchase' then raise exception 'This item requires a purchase or an award' using errcode='42501'; end if;
 if c.server_id is not null and not public.is_server_member(c.server_id) then raise exception 'Join the issuing community first' using errcode='42501'; end if;
 insert into public.member_cosmetics(user_id,cosmetic_id) values(auth.uid(),p_cosmetic) on conflict do nothing;
end;
$$;
create function public.guard_profile_equipment() returns trigger language plpgsql set search_path='' as $$
declare selected uuid; expected_kind text;
begin
 if current_user not in ('anon','authenticated') then return new; end if;
 for selected,expected_kind in select new.equipped_frame_id,'frame' union all select new.equipped_banner_id,'banner'
   union all select unnest(new.equipped_badge_ids),'badge' loop
   if selected is not null and not exists(select 1 from public.member_cosmetics mc join public.cosmetics c on c.id=mc.cosmetic_id where mc.user_id=new.id and c.id=selected and c.kind=expected_kind) then
     raise exception 'You can only equip items you own' using errcode='42501';
   end if;
 end loop;
 if cardinality(new.equipped_badge_ids)>6 then raise exception 'Choose up to six badges'; end if;
 return new;
end;
$$;
create trigger guard_profile_equipment before insert or update of equipped_frame_id,equipped_banner_id,equipped_badge_ids on public.profiles for each row execute function public.guard_profile_equipment();
revoke all on function public.is_team_member(uuid),public.can_access_audience(uuid,text),public.is_staff_permission(text),public.can_read_repository(uuid),public.acquire_free_cosmetic(uuid),public.guard_profile_equipment() from public,anon;
revoke all on function public.guard_profile_equipment() from authenticated;
grant execute on function public.is_team_member(uuid),public.can_access_audience(uuid,text),public.is_staff_permission(text),public.can_read_repository(uuid),public.acquire_free_cosmetic(uuid) to authenticated;
create index knowledge_space_idx on public.knowledge_articles(space_id) where space_id is not null;
create index events_space_idx on public.events(space_id) where space_id is not null;

create or replace function public.set_rsvp(p_event uuid, p_state text)
returns text language plpgsql security definer set search_path = '' as $$
declare e public.events%rowtype; v_count integer; v_state text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if p_state is null or p_state not in ('going','not-going','waitlisted') then raise exception 'Invalid RSVP'; end if;
  select * into e from public.events where id=p_event for update;
  if not found or not public.is_server_member(e.server_id) then raise exception 'Event unavailable' using errcode='42501'; end if;
  if not public.can_access_audience(e.server_id,e.audience) or (e.space_id is not null and not public.has_space_permission(e.space_id,'space.view')) then raise exception 'Event unavailable' using errcode='42501'; end if;
  if e.proposal_status <> 'approved' then raise exception 'This gathering has not been approved'; end if;
  if p_state='not-going' then
    delete from public.event_attendees where event_id=e.id and user_id=auth.uid();
    return 'not-going';
  end if;
  select count(*) into v_count from public.event_attendees where event_id=e.id and state='going' and user_id<>auth.uid();
  v_state := case when v_count >= e.capacity then 'waitlisted' else 'going' end;
  insert into public.event_attendees(event_id,user_id,state) values(e.id,auth.uid(),v_state)
  on conflict(event_id,user_id) do update set state=excluded.state;
  return v_state;
end;
$$;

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
  if auth.uid() is null or p_attended is null then raise exception 'Sign in first' using errcode='42501'; end if;
  select * into v_event from events where id = p_event for update;
  if v_event is null then
    raise exception 'No such event';
  end if;

  if not coalesce((
    v_event.host_id = auth.uid()
    or v_event.proposed_by = auth.uid()
    or has_server_permission(v_event.server_id, 'events.checkIn')
    or has_server_permission(v_event.server_id, 'events.approve')
  ),false) or not is_server_member(v_event.server_id) then
    raise exception 'Only the host or somebody with the events permission can run the door';
  end if;

  if not exists (
    select 1 from memberships m where m.server_id = v_event.server_id and m.user_id = p_user
  ) then
    raise exception 'That person is not a member of this server';
  end if;

  if not public.can_access_audience(v_event.server_id,v_event.audience) or (v_event.space_id is not null and not public.has_space_permission(v_event.space_id,'space.view')) then raise exception 'Event unavailable' using errcode='42501'; end if;
  if v_event.audience='team' and not exists(select 1 from public.servers s where s.id=v_event.server_id and s.owner_id=p_user) and not exists(select 1 from public.member_roles mr join public.roles r on r.id=mr.role_id where mr.user_id=p_user and mr.server_id=v_event.server_id and r.is_staff) then raise exception 'This gathering is for the team'; end if;
  if v_event.proposal_status <> 'approved' then raise exception 'This gathering is not approved'; end if;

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

create function public.guard_staff_role() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user not in ('anon','authenticated') then return new; end if;
 if ((tg_op='INSERT' and new.is_staff) or (tg_op='UPDATE' and new.is_staff is distinct from old.is_staff))
  and not exists(select 1 from public.servers where id=new.server_id and owner_id=auth.uid()) then
  raise exception 'Only the server owner can grant Team access' using errcode='42501';
 end if;
 return new;
end;
$$;
create trigger guard_staff_role before insert or update of is_staff on public.roles for each row execute function public.guard_staff_role();
create function public.sync_space_audience() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.audience is distinct from old.audience then
   update public.knowledge_articles set audience=new.audience where space_id=new.id;
   update public.events set audience=new.audience where space_id=new.id;
 end if;
 return new;
end;
$$;
create trigger sync_space_audience after update of audience on public.spaces for each row execute function public.sync_space_audience();
-- Provision the same private starting place for existing and future servers.
create function public.ensure_team_workspace(p_server uuid) returns void language plpgsql security definer set search_path='' as $$
declare category uuid;
begin
 if exists(select 1 from public.spaces where server_id=p_server and audience='team' and type='home') then return; end if;
 insert into public.server_categories(server_id,name,position) values(p_server,'Team',-1) returning id into category;
 insert into public.spaces(server_id,category_id,type,name,topic,position,audience) values
 (p_server,category,'home','overview','Your team’s work and the community waiting to hear from you.',0,'team'),
 (p_server,category,'chat','team-chat','Conversations, code and decisions for your team.',1,'team'),
 (p_server,category,'knowledge','team-notes','Keep decisions and useful answers close to the work.',2,'team'),
 (p_server,category,'updates','releases','Prepare and review updates before sharing them with your community.',3,'team');
 insert into public.roles(server_id,name,rank,is_staff,permissions)
 values(p_server,'Team',10,true,array['space.view','message.send','message.attach','message.embed','message.react','message.pin','manage.spaces','repo.link','repo.comment','knowledge.promote','knowledge.edit','events.propose','agent.ask','live.connect','live.speak','live.video']);
end;
$$;
select public.ensure_team_workspace(id) from public.servers;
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
  perform public.ensure_team_workspace(v_server);
  return v_server;
end;
$$;

revoke all on function public.ensure_team_workspace(uuid),public.guard_staff_role(),public.sync_space_audience() from public,anon,authenticated;

create policy categories_audience on public.server_categories as restrictive for select to authenticated
using ((public.is_team_member(server_id) and public.has_server_permission(server_id,'manage.spaces'))
  or exists(select 1 from public.spaces s where s.category_id=server_categories.id and public.has_space_permission(s.id,'space.view')));
create function public.create_custom_space(p_server uuid,p_category uuid,p_name text,p_topic text,p_position integer,p_audience text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare space uuid;
begin
 if not public.can_access_audience(p_server,p_audience) then raise exception 'Audience unavailable' using errcode='42501'; end if;
 space := public.create_custom_space(p_server,p_category,p_name,p_topic,p_position);
 update public.spaces set audience=p_audience where id=space;
 return space;
end;
$$;
revoke all on function public.create_custom_space(uuid,uuid,text,text,integer,text) from public,anon;
grant execute on function public.create_custom_space(uuid,uuid,text,text,integer,text) to authenticated;

create policy community_updates_audience on public.community_updates as restrictive for all to authenticated
using(public.can_access_audience(server_id,case when audience='team' then 'team' else 'community' end))
with check(public.can_access_audience(server_id,case when audience='team' then 'team' else 'community' end));
create policy chapters_space_access on public.chapters as restrictive for all to authenticated
using(space_id is null or public.has_space_permission(space_id,'space.view'))
with check(space_id is null or public.has_space_permission(space_id,'space.view'));

-- Retire the earlier overload; calls with three arguments use the checked
-- four-argument function's default space, including its serialized rate limit.
drop function if exists public.claim_agent_run(uuid,text,uuid);
create or replace function public.promote_answer(p_answer uuid,p_title text,p_summary text,p_body text)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.support_answers%rowtype; q public.support_questions%rowtype; article uuid; audience text;
begin
 if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
 select * into a from public.support_answers where id=p_answer;
 if not found then raise exception 'Answer unavailable'; end if;
 select * into q from public.support_questions where id=a.question_id for update;
 if not found or not public.has_space_permission(q.space_id,'space.view') or not public.has_server_permission(q.server_id,'knowledge.promote') then raise exception 'Answer unavailable or you cannot keep it' using errcode='42501'; end if;
 if q.promoted_article_id is not null then return q.promoted_article_id; end if;
 if not a.marked_as_solution or a.is_agent then raise exception 'Keep an accepted member answer'; end if;
 if length(btrim(p_title)) not between 1 and 200 or length(p_body)>50000 then raise exception 'Invalid article'; end if;
 select s.audience into audience from public.spaces s where s.id=q.space_id;
 insert into public.knowledge_articles(server_id,space_id,audience,title,body,summary,format,promoted_from_answer_id,source_question_id,promoted_by)
 values(q.server_id,q.space_id,audience,p_title,p_body,p_summary,'markdown',a.id,q.id,auth.uid()) returning id into article;
 update public.support_questions set promoted_article_id=article where id=q.id;
 if a.author_id is not null then
  update public.memberships set reputation=reputation+40 where server_id=q.server_id and user_id=a.author_id;
  if found then insert into public.reputation_ledger(server_id,user_id,delta,reason,detail) values(q.server_id,a.author_id,40,'knowledge-promoted','Answer kept in the knowledge base'); end if;
 end if;
 return article;
end;
$$;
create policy knowledge_identity on public.knowledge_articles as restrictive for insert to authenticated
with check(promoted_by=auth.uid() and promoted_from_answer_id is null and source_question_id is null);
revoke update on public.knowledge_articles from anon,authenticated;
grant update(title,body,summary,tags,format) on public.knowledge_articles to authenticated;
CREATE OR REPLACE FUNCTION public.attach_repository_to_space(p_space uuid, p_repository uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_server uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select sp.server_id into v_server
  from public.spaces sp
  join public.repositories r on r.id = p_repository and r.server_id = sp.server_id
  where sp.id = p_space;

  if v_server is null or not public.has_space_permission(p_space,'space.view') or not public.can_read_repository(p_repository) or not public.has_server_permission(v_server, 'repo.link') then
    raise exception 'Repository and space must belong to a community where you can link repositories'
      using errcode = '42501';
  end if;

  update public.spaces set repository_id = p_repository where id = p_space;
end;
$function$;
