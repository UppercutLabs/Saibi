alter table public.community_updates add column space_id uuid references public.spaces(id) on delete cascade,
  add column discussion_space_id uuid references public.spaces(id) on delete set null,
  add column discussion_message_id uuid references public.messages(id) on delete set null,
  add column reviewed_at timestamptz,add column reviewed_by uuid references public.profiles(id) on delete set null;
update public.community_updates u set space_id=(select s.id from public.spaces s where s.server_id=u.server_id and s.type='updates' and s.audience=case when u.audience='team' then 'team' else 'community' end order by s.position limit 1);
revoke insert,update,delete on public.community_updates from authenticated;
drop policy community_updates_read on public.community_updates;
create policy community_updates_read on public.community_updates for select to authenticated using(
  public.is_server_member(server_id) and (status='published' or public.is_team_member(server_id))
  and (space_id is null or public.has_space_permission(space_id,'space.view'))
);
-- Existing restrictive audience policy continues to protect team publications.
create or replace function public.save_community_update(p_id uuid,p_server uuid,p_document jsonb,p_publish boolean default false,p_reviewed boolean default false)
returns public.community_updates language plpgsql security definer set search_path=public as $$
declare existing public.community_updates; saved public.community_updates; target public.spaces; discussion public.spaces; ev public.events;
  audience_value text; target_audience text; changes jsonb; item jsonb; discussion_id uuid;
begin
  if auth.uid() is null or not public.is_team_member(p_server) then raise exception 'Only the assigned team can prepare updates'; end if;
  if p_publish and (not p_reviewed or not public.has_server_permission(p_server,'manage.server')) then raise exception 'A server manager must review the update before publishing'; end if;
  if p_id is not null then
    select * into existing from public.community_updates where id=p_id and server_id=p_server for update;
    if existing.id is null or (existing.author_id is distinct from auth.uid() and not public.has_server_permission(p_server,'manage.server')) then raise exception 'Update unavailable'; end if;
    if existing.space_id is not null and not public.has_space_permission(existing.space_id,'space.view') then raise exception 'Update unavailable'; end if;
    if existing.status='published' and not p_publish then raise exception 'Review edits to a published update before saving'; end if;
  end if;
  audience_value=coalesce(p_document->>'audience','members');
  if audience_value not in('everyone','members','team') then raise exception 'Unknown audience'; end if;
  target_audience=case when audience_value='team' then 'team' else 'community' end;
  select * into target from public.spaces s where s.server_id=p_server and s.type='updates' and s.audience=target_audience
    and public.has_space_permission(s.id,'space.view')
    and (nullif(p_document->>'spaceId','') is null or s.id=(p_document->>'spaceId')::uuid) order by s.position limit 1;
  if target.id is null then raise exception 'Create an Updates space for this audience first'; end if;
  if nullif(p_document->>'eventId','') is not null then
    select * into ev from public.events where id=(p_document->>'eventId')::uuid and server_id=p_server and audience=target_audience and proposal_status='approved'
      and (space_id is null or public.has_space_permission(space_id,'space.view'));
    if ev.id is null then raise exception 'Choose an approved gathering for the same audience'; end if;
    -- A broad update must not expose the name or attendance of a private group.
    if ev.space_id is not null and ev.space_id<>target.id and exists(select 1 from public.spaces s where s.id=ev.space_id and s.permission_overrides<>'[]'::jsonb) then raise exception 'Share private gatherings inside their own space'; end if;
  end if;
  if nullif(p_document->>'discussionSpaceId','') is not null then
    select * into discussion from public.spaces s where s.id=(p_document->>'discussionSpaceId')::uuid and s.server_id=p_server and s.audience=target_audience and s.type='chat'
      and public.has_space_permission(s.id,'message.send');
    if discussion.id is null then raise exception 'Choose a chat space you can post to in the same audience'; end if;
  end if;
  changes=coalesce(p_document->'githubChanges','[]'::jsonb);
  if jsonb_typeof(changes)<>'array' or jsonb_array_length(changes)>12 then raise exception 'Choose up to 12 GitHub changes'; end if;
  for item in select value from jsonb_array_elements(changes) loop
    if coalesce(item->>'url','') !~ '^https://github[.]com/[^/]+/[^/]+/(commit|pull|releases)/'
      or length(coalesce(item->>'title','')) not between 1 and 240
      or coalesce(item->>'kind','') not in('release','pull request','commit') then raise exception 'Invalid GitHub change'; end if;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('url',value->>'url','title',value->>'title','kind',value->>'kind','private',coalesce((value->>'private')::boolean,false))),'[]'::jsonb) into changes from jsonb_array_elements(changes);
  if nullif(p_document->>'githubUrl','') is not null and p_document->>'githubUrl' !~ '^https://github[.]com/[^/]+/[^/]+(/|$)' then raise exception 'Use a github.com URL'; end if;
  if existing.id is null then
    insert into public.community_updates(server_id,author_id,title,body,status,audience,space_id,github_url,github_changes,event_id,discussion_space_id,published_at,reviewed_at,reviewed_by)
    values(p_server,auth.uid(),trim(p_document->>'title'),coalesce(p_document->>'body',''),case when p_publish then 'published' else 'draft' end,audience_value,target.id,nullif(p_document->>'githubUrl',''),changes,ev.id,discussion.id,case when p_publish then now() end,case when p_publish then now() end,case when p_publish then auth.uid() end) returning * into saved;
  else
    update public.community_updates set title=trim(p_document->>'title'),body=coalesce(p_document->>'body',''),status=case when p_publish then 'published' else 'draft' end,audience=audience_value,space_id=target.id,
      github_url=nullif(p_document->>'githubUrl',''),github_changes=changes,event_id=ev.id,discussion_space_id=discussion.id,
      published_at=case when p_publish then coalesce(existing.published_at,now()) end,reviewed_at=case when p_publish then now() end,reviewed_by=case when p_publish then auth.uid() end,updated_at=now()
      where id=existing.id returning * into saved;
  end if;
  if saved.discussion_message_id is not null and (existing.audience<>saved.audience or existing.discussion_space_id is distinct from saved.discussion_space_id) then
    raise exception 'Keep the original discussion audience; create a separate update to share elsewhere';
  end if;
  if p_publish and discussion.id is not null and saved.discussion_message_id is null then
    insert into public.messages(space_id,author_id,body) values(discussion.id,auth.uid(),saved.title||E'\n\n'||saved.body) returning id into discussion_id;
    update public.community_updates set discussion_message_id=discussion_id where id=saved.id returning * into saved;
  end if;
  return saved;
end $$;
revoke all on function public.save_community_update(uuid,uuid,jsonb,boolean,boolean) from public,anon;
grant execute on function public.save_community_update(uuid,uuid,jsonb,boolean,boolean) to authenticated;

create policy notification_update_source on public.notifications as restrictive for select to authenticated
  using(kind<>'update' or exists(select 1 from public.community_updates u where u.id=source_id and u.status='published'));
create or replace function public.notify_published_update() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status='published' and (tg_op='INSERT' or old.status<>'published') then
    insert into public.notifications(user_id,server_id,space_id,kind,source_id,title)
    select m.user_id,new.server_id,new.space_id,'update',new.id,'New update: '||new.title
    from public.memberships m join public.notification_preferences p on p.user_id=m.user_id and p.server_id=m.server_id and p.mode='all'
    where m.server_id=new.server_id and m.user_id is distinct from new.author_id on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.notify_published_update() from public,anon,authenticated;
create trigger notify_update after insert or update on public.community_updates for each row execute function public.notify_published_update();

-- Follow-through applies to product feedback as well as technical questions.
alter table public.support_questions add column feedback_status text check(feedback_status in('received','planned','in-progress','shipped','not-planned')),
  add column team_response text not null default '' check(length(team_response)<=5000),
  add column shipped_update_id uuid references public.community_updates(id) on delete set null;
create table public.question_follows(
  question_id uuid not null references public.support_questions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),primary key(question_id,user_id)
);
alter table public.question_follows enable row level security;
revoke all on public.question_follows from public,anon,authenticated;
grant select,insert,delete on public.question_follows to authenticated;
create policy own_question_follows on public.question_follows to authenticated
  using(user_id=(select auth.uid()) and exists(select 1 from public.support_questions q where q.id=question_id))
  with check(user_id=(select auth.uid()) and exists(select 1 from public.support_questions q where q.id=question_id));
create or replace function public.set_feedback_status(p_question uuid,p_status text,p_response text,p_update uuid default null)
returns void language plpgsql security definer set search_path=public as $$
declare q public.support_questions; audience_value text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into q from public.support_questions where id=p_question for update;
  if q.id is null or not public.is_team_member(q.server_id) or not public.has_space_permission(q.space_id,'space.view') then raise exception 'Only the assigned team can update feedback'; end if;
  if p_status not in('received','planned','in-progress','shipped','not-planned') or length(trim(coalesce(p_response,''))) not between 1 and 5000 then raise exception 'Choose a status and explain what happens next'; end if;
  select audience into audience_value from public.spaces where id=q.space_id;
  if p_update is not null and not exists(select 1 from public.community_updates u where u.id=p_update and u.server_id=q.server_id and u.status='published' and (audience_value='team' or u.audience in('everyone','members'))) then raise exception 'Choose a published update for this audience'; end if;
  if q.feedback_status is not distinct from p_status and q.team_response is not distinct from trim(p_response) and q.shipped_update_id is not distinct from p_update then return; end if;
  update public.support_questions set feedback_status=p_status,team_response=trim(p_response),shipped_update_id=p_update where id=q.id;
  insert into public.notifications(user_id,server_id,space_id,kind,source_id,question_id,title)
    select recipient,q.server_id,q.space_id,'feedback',gen_random_uuid(),q.id,'The team updated your feedback: '||replace(p_status,'-',' ')
    from (select q.author_id recipient union select user_id from public.question_follows where question_id=q.id) people
    where recipient is distinct from auth.uid() and not exists(select 1 from public.notification_preferences p where p.user_id=recipient and p.server_id=q.server_id and p.mode='muted');
end $$;
revoke all on function public.set_feedback_status(uuid,text,text,uuid) from public,anon;
grant execute on function public.set_feedback_status(uuid,text,text,uuid) to authenticated;

-- Fix legacy promoted articles whose source was private before audiences existed.
update public.knowledge_articles a set space_id=q.space_id,audience=s.audience
from public.support_questions q join public.spaces s on s.id=q.space_id
where a.source_question_id=q.id and a.space_id is null;
-- Deleting an event container must not broaden access to private event history.
alter table public.events drop constraint events_space_id_fkey;
alter table public.events add constraint events_space_id_fkey foreign key(space_id) references public.spaces(id) on delete cascade;
