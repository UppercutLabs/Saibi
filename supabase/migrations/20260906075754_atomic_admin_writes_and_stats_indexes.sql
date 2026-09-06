-- Index the time-window and queue queries used by the Saibi control center.
create index if not exists messages_sent_at_idx on public.messages (sent_at desc);
create index if not exists profiles_created_at_idx on public.profiles (created_at desc);
create index if not exists servers_created_at_idx on public.servers (created_at desc);
create index if not exists events_status_starts_idx on public.events (proposal_status, starts_at);
create index if not exists event_attendees_waitlisted_idx on public.event_attendees (event_id) where state = 'waitlisted';
create index if not exists live_rooms_open_idx on public.live_rooms (space_id) where state = 'open';
create index if not exists agent_runs_errors_recent_idx on public.agent_runs (created_at desc) where error is not null;

-- Reputation and its audit ledger are one fact and must commit together.
create or replace function public.award_reputation(
  p_server uuid,
  p_member uuid,
  p_amount integer,
  p_detail text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before integer;
  v_after integer;
begin
  if (select auth.uid()) is null
    or not public.has_server_permission(p_server, 'reputation.award') then
    raise exception 'Missing permission to award reputation' using errcode = '42501';
  end if;
  if p_amount = 0 or abs(p_amount) > 1000 then
    raise exception 'Reputation award must be between -1000 and 1000 and cannot be zero' using errcode = '22023';
  end if;

  select reputation into v_before
  from public.memberships
  where server_id = p_server and user_id = p_member
  for update;
  if v_before is null then raise exception 'Member not found' using errcode = 'P0002'; end if;

  v_after := greatest(v_before + p_amount, 0);
  update public.memberships set reputation = v_after
  where server_id = p_server and user_id = p_member;

  insert into public.reputation_ledger (server_id, user_id, delta, reason, detail)
  values (p_server, p_member, v_after - v_before, 'manual-award', left(coalesce(p_detail, ''), 240));
  return v_after;
end;
$$;

-- A ban and the removal of the active membership are one moderation action.
create or replace function public.ban_member(
  p_server uuid,
  p_member uuid,
  p_reason text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_removed integer;
begin
  insert into public.server_bans (server_id, user_id, banned_by, reason)
  values (p_server, p_member, (select auth.uid()), nullif(left(coalesce(p_reason, ''), 500), ''))
  on conflict (server_id, user_id) do update
    set banned_by = excluded.banned_by, reason = excluded.reason, created_at = now();

  delete from public.memberships where server_id = p_server and user_id = p_member;
  get diagnostics v_removed = row_count;
  if v_removed = 0 then
    raise exception 'The member could not be removed' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.create_project_with_lead(
  p_server uuid,
  p_space uuid,
  p_name text,
  p_summary text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project uuid;
begin
  insert into public.projects (server_id, space_id, name, summary)
  values (p_server, p_space, left(trim(p_name), 100), left(coalesce(p_summary, ''), 1000))
  returning id into v_project;
  insert into public.project_members (project_id, user_id, role)
  values (v_project, (select auth.uid()), 'lead');
  return v_project;
end;
$$;

create or replace function public.reorder_roles(p_roles uuid[], p_ranks integer[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if coalesce(array_length(p_roles, 1), 0) <> coalesce(array_length(p_ranks, 1), 0) then
    raise exception 'Role and rank arrays must have the same length' using errcode = '22023';
  end if;
  update public.roles r
  set rank = ordered.rank
  from unnest(p_roles, p_ranks) as ordered(id, rank)
  where r.id = ordered.id;
end;
$$;

revoke all on function public.award_reputation(uuid, uuid, integer, text) from public, anon;
revoke all on function public.ban_member(uuid, uuid, text) from public, anon;
revoke all on function public.create_project_with_lead(uuid, uuid, text, text) from public, anon;
revoke all on function public.reorder_roles(uuid[], integer[]) from public, anon;
grant execute on function public.award_reputation(uuid, uuid, integer, text) to authenticated;
grant execute on function public.ban_member(uuid, uuid, text) to authenticated;
grant execute on function public.create_project_with_lead(uuid, uuid, text, text) to authenticated;
grant execute on function public.reorder_roles(uuid[], integer[]) to authenticated;
