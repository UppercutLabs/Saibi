alter table public.events add column series_id uuid,add column occurrence_index integer not null default 0,
  add column timezone text not null default 'UTC',add column join_url text,
  add column recap text not null default '' check(length(recap)<=20000),
  add column recap_published_at timestamptz;
create unique index event_series_occurrence on public.events(series_id,occurrence_index) where series_id is not null;
create index events_reminder_window on public.events(starts_at) where proposal_status='approved';
create or replace function public.save_gathering(p_id uuid,p_server uuid,p_document jsonb)
returns public.events language plpgsql security definer set search_path=public as $$
declare old_event public.events; first_event public.events; created_event public.events; sp public.spaces; actor uuid=auth.uid();
  audience_value text; approved boolean; status_value text; repeats integer; rule text; zone text; start_at timestamptz; series uuid; i integer;
begin
  if actor is null or not public.is_server_member(p_server) then raise exception 'Sign in to this server'; end if;
  approved=public.has_server_permission(p_server,'events.approve');
  if p_id is not null then
    select * into old_event from public.events where id=p_id and server_id=p_server for update;
    if old_event.id is null or not public.can_access_audience(p_server,old_event.audience)
      or (old_event.space_id is not null and not public.has_space_permission(old_event.space_id,'space.view')) then raise exception 'Gathering unavailable'; end if;
    if not approved and (old_event.proposed_by is distinct from actor or old_event.proposal_status not in('draft','awaiting-approval')) then raise exception 'A moderator must edit an approved gathering'; end if;
  elsif not public.has_server_permission(p_server,'events.propose') then raise exception 'You cannot propose a gathering'; end if;
  audience_value=coalesce(old_event.audience,p_document->>'audience','community');
  if not public.can_access_audience(p_server,audience_value) then raise exception 'Audience unavailable'; end if;
  select * into sp from public.spaces where id=coalesce(old_event.space_id,nullif(p_document->>'spaceId','')::uuid)
    and server_id=p_server and audience=audience_value and type in('event','chapter') and public.has_space_permission(id,'space.view');
  if sp.id is null then raise exception 'Choose a Gatherings space for this audience'; end if;
  if nullif(p_document->>'chapterId','') is not null and not exists(select 1 from public.chapters c where c.id=(p_document->>'chapterId')::uuid and c.server_id=p_server and c.audience=audience_value and public.has_space_permission(c.space_id,'space.view')) then raise exception 'Chapter unavailable'; end if;
  zone=coalesce(p_document->>'timezone','UTC');
  if not exists(select 1 from pg_timezone_names where name=zone) then raise exception 'Choose a valid time zone'; end if;
  start_at=(p_document->>'startsAt')::timestamptz;
  if start_at is null or length(trim(coalesce(p_document->>'title',''))) not between 1 and 100 then raise exception 'A title and start time are required'; end if;
  if coalesce((p_document->>'capacity')::integer,0) not between 1 and 100000 or coalesce((p_document->>'durationMinutes')::integer,0) not between 1 and 10080 then raise exception 'Invalid capacity or duration'; end if;
  if nullif(p_document->>'joinUrl','') is not null and p_document->>'joinUrl' !~ '^https://[^[:space:]]+$' then raise exception 'Use an HTTPS meeting link'; end if;
  rule=coalesce(p_document->>'repeat','once');
  repeats=case when p_id is not null or rule='once' then 1 else coalesce((p_document->>'repeatCount')::integer,4) end;
  if rule not in('once','weekly','monthly') or repeats not between 1 and 12 then raise exception 'Schedule between one and twelve occurrences'; end if;
  status_value=case when approved then 'approved' else 'awaiting-approval' end;
  if p_id is not null then
    if exists(select 1 from public.event_attendees where event_id=p_id and attended_at is not null) and start_at<>old_event.starts_at then raise exception 'An attended gathering keeps its original date'; end if;
    update public.events set title=trim(p_document->>'title'),summary=coalesce(p_document->>'summary',''),blueprint=p_document->>'blueprint',starts_at=start_at,
      duration_minutes=(p_document->>'durationMinutes')::integer,venue=coalesce(p_document->>'venue',''),address=coalesce(p_document->>'address',''),capacity=(p_document->>'capacity')::integer,
      timezone=zone,join_url=nullif(p_document->>'joinUrl',''),chapter_id=nullif(p_document->>'chapterId','')::uuid
      where id=p_id returning * into first_event;
    return first_event;
  end if;
  series=case when repeats>1 then gen_random_uuid() end;
  for i in 0..repeats-1 loop
    insert into public.events(server_id,space_id,audience,chapter_id,title,summary,blueprint,host_id,proposed_by,starts_at,duration_minutes,venue,address,capacity,proposal_status,approved_by,
      recurrence_rule,series_id,occurrence_index,timezone,join_url)
    values(p_server,sp.id,audience_value,nullif(p_document->>'chapterId','')::uuid,trim(p_document->>'title'),coalesce(p_document->>'summary',''),p_document->>'blueprint',actor,actor,
      ((start_at at time zone zone)+case when rule='weekly' then i*interval '7 days' when rule='monthly' then i*interval '1 month' else interval '0' end) at time zone zone,
      (p_document->>'durationMinutes')::integer,coalesce(p_document->>'venue',''),coalesce(p_document->>'address',''),(p_document->>'capacity')::integer,status_value,case when approved then actor end,
      case when rule<>'once' then rule end,series,i,zone,nullif(p_document->>'joinUrl','')) returning * into created_event;
    if i=0 then first_event=created_event; end if;
  end loop;
  return first_event;
end $$;
revoke all on function public.save_gathering(uuid,uuid,jsonb) from public,anon;
grant execute on function public.save_gathering(uuid,uuid,jsonb) to authenticated;

-- Recaps have their event's audience. Their authors cannot forge attendance.
create or replace function public.publish_event_recap(p_event uuid,p_body text)
returns void language plpgsql security definer set search_path=public as $$
declare e public.events;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into e from public.events where id=p_event for update;
  if e.id is null or not public.is_server_member(e.server_id) or not public.can_access_audience(e.server_id,e.audience)
    or (e.space_id is not null and not public.has_space_permission(e.space_id,'space.view')) then raise exception 'Gathering unavailable'; end if;
  if e.host_id is distinct from auth.uid() and e.proposed_by is distinct from auth.uid() and not public.has_server_permission(e.server_id,'events.approve') then raise exception 'Only a host or moderator can publish a recap'; end if;
  if e.proposal_status<>'approved' or e.starts_at>now() or length(trim(coalesce(p_body,''))) not between 1 and 20000 then raise exception 'Add a recap after the gathering starts'; end if;
  update public.events set recap=trim(p_body),recap_published_at=now() where id=p_event;
end $$;
revoke all on function public.publish_event_recap(uuid,text) from public,anon;
grant execute on function public.publish_event_recap(uuid,text) to authenticated;
revoke update on public.events from authenticated;
grant update(proposal_status,approved_by) on public.events to authenticated;

create or replace function public.enqueue_event_reminders() returns integer language plpgsql security definer set search_path=public as $$
declare written integer;
begin
  insert into public.notifications(user_id,server_id,space_id,kind,source_id,event_id,title)
  select a.user_id,e.server_id,e.space_id,'event',e.id,e.id,'Coming up: '||e.title
  from public.events e join public.event_attendees a on a.event_id=e.id and a.state='going'
  join public.memberships m on m.user_id=a.user_id and m.server_id=e.server_id
  where e.proposal_status='approved' and e.starts_at>now() and e.starts_at<=now()+interval '24 hours'
    and not exists(select 1 from public.notification_preferences p where p.user_id=a.user_id and p.server_id=e.server_id and p.mode='muted')
    and not exists(select 1 from public.notifications n where n.user_id=a.user_id and n.kind='event' and n.source_id=e.id)
  order by e.starts_at limit 1000 on conflict do nothing;
  get diagnostics written=row_count;return written;
end $$;
revoke all on function public.enqueue_event_reminders() from public,anon,authenticated;
grant execute on function public.enqueue_event_reminders() to service_role;
-- Supabase supports pg_cron; the local policy-test cluster intentionally doesn't.
do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('saibi-event-reminders','*/5 * * * *','select public.enqueue_event_reminders();');
  end if;
end $$;
