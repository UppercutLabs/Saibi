-- Saibi's platform-wide control center. The space is visible only to the owner
-- of the official Saibi server, and the aggregate cannot be called by any other
-- authenticated user even if they discover the function name.

alter table public.spaces drop constraint if exists spaces_type_check;
alter table public.spaces add constraint spaces_type_check check (
  type in ('chat', 'forum', 'knowledge', 'repository', 'project', 'event', 'chapter', 'audio', 'video', 'admin')
);

insert into public.server_categories (id, server_id, name, position)
select
  '1a2b3c4d-5e6f-4789-8abc-def012345678',
  '94e1254e-82fc-468f-a89e-ecb9cd127dc9',
  'Saibi team',
  99
where exists (
  select 1 from public.servers where id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9'
)
on conflict (id) do update set name = excluded.name;

insert into public.spaces (
  id, server_id, category_id, type, name, topic, position, permission_overrides
)
select
  '7a1b1c2d-3e4f-4a5b-8c6d-7e8f9012a345',
  '94e1254e-82fc-468f-a89e-ecb9cd127dc9',
  '1a2b3c4d-5e6f-4789-8abc-def012345678',
  'admin',
  'control-center',
  'A live view of growth, activity, community health, gatherings, support and Sib.',
  99,
  '[{"effect":"deny","roleId":null,"permission":"space.view"}]'::jsonb
where exists (
  select 1 from public.servers where id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9'
)
on conflict (id) do update set
  type = excluded.type,
  name = excluded.name,
  topic = excluded.topic,
  category_id = excluded.category_id,
  permission_overrides = excluded.permission_overrides;

create or replace function public.platform_admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if (select auth.uid()) is null or not exists (
    select 1
    from public.servers s
    where s.id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9'
      and s.owner_id = (select auth.uid())
  ) then
    raise exception 'Platform administration is restricted to the Saibi team'
      using errcode = '42501';
  end if;

  select jsonb_build_object(
    'generatedAt', now(),
    'totals', jsonb_build_object(
      'users', (select count(*) from public.profiles),
      'communities', (select count(*) from public.servers),
      'spaces', (select count(*) from public.spaces),
      'serverMessages', (select count(*) from public.messages where space_id is not null),
      'directMessages', (select count(*) from public.messages where conversation_id is not null),
      'events', (select count(*) from public.events),
      'rsvps', (select count(*) from public.event_attendees where state in ('going', 'waitlisted')),
      'questions', (select count(*) from public.support_questions),
      'knowledgeArticles', (select count(*) from public.knowledge_articles),
      'agentRuns', (select count(*) from public.agent_runs)
    ),
    'period', jsonb_build_object(
      'messages24h', (select count(*) from public.messages where sent_at >= now() - interval '24 hours'),
      'messages7d', (select count(*) from public.messages where sent_at >= now() - interval '7 days'),
      'activeMembers7d', (select count(distinct author_id) from public.messages where sent_at >= now() - interval '7 days' and author_id is not null),
      'newUsers7d', (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
      'newCommunities30d', (select count(*) from public.servers where created_at >= now() - interval '30 days'),
      'eventsNext30d', (select count(*) from public.events where proposal_status = 'approved' and starts_at between now() and now() + interval '30 days')
    ),
    'attention', jsonb_build_object(
      'pendingEvents', (select count(*) from public.events where proposal_status = 'awaiting-approval'),
      'waitlistedMembers', (select count(*) from public.event_attendees where state = 'waitlisted'),
      'unansweredQuestions', (
        select count(*) from public.support_questions q
        where not exists (select 1 from public.support_answers a where a.question_id = q.id)
      ),
      'agentErrors24h', (select count(*) from public.agent_runs where created_at >= now() - interval '24 hours' and error is not null),
      'openRooms', (select count(*) from public.live_rooms where state = 'open')
    ),
    'adoption', jsonb_build_object(
      'communitiesWith2PlusMembers', (
        select count(*) from (
          select server_id from public.memberships group by server_id having count(*) >= 2
        ) activated
      ),
      'communitiesWithMessages30d', (
        select count(distinct sp.server_id)
        from public.messages m
        join public.spaces sp on sp.id = m.space_id
        where m.sent_at >= now() - interval '30 days'
      ),
      'communitiesWithUpcomingEvent', (
        select count(distinct server_id) from public.events
        where proposal_status = 'approved' and starts_at >= now()
      )
    ),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day::date,
        'messages', (select count(*) from public.messages m where m.sent_at >= d.day and m.sent_at < d.day + interval '1 day'),
        'users', (select count(*) from public.profiles p where p.created_at >= d.day and p.created_at < d.day + interval '1 day'),
        'communities', (select count(*) from public.servers s where s.created_at >= d.day and s.created_at < d.day + interval '1 day')
      ) order by d.day), '[]'::jsonb)
      from generate_series(current_date - 13, current_date, interval '1 day') d(day)
    ),
    'topCommunities', (
      select coalesce(jsonb_agg(to_jsonb(ranked) order by ranked.messages desc, ranked.members desc), '[]'::jsonb)
      from (
        select
          s.id,
          s.name,
          (select count(*) from public.memberships mm where mm.server_id = s.id)::integer as members,
          (select count(*) from public.spaces ss where ss.server_id = s.id)::integer as spaces,
          (select count(*) from public.messages msg join public.spaces ms on ms.id = msg.space_id where ms.server_id = s.id)::integer as messages,
          (select count(*) from public.events ev where ev.server_id = s.id)::integer as events
        from public.servers s
        order by messages desc, members desc
        limit 12
      ) ranked
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.platform_admin_overview() from public;
revoke all on function public.platform_admin_overview() from anon;
grant execute on function public.platform_admin_overview() to authenticated;
