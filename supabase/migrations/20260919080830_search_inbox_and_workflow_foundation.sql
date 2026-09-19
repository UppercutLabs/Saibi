-- Search full persisted history as the caller. Never use a privileged search index.
create index if not exists messages_search_idx on public.messages using gin(to_tsvector('simple',coalesce(body,'')||' '||coalesce(code->>'code','')));
create or replace function public.search_community(p_server uuid,p_query text,p_kind text default null)
returns table(id uuid,kind text,title text,subtitle text,space_id uuid)
language plpgsql stable security invoker set search_path=public as $$
declare needle text; terms tsquery;
begin
  if auth.uid() is null or not public.is_server_member(p_server) then raise exception 'Server unavailable'; end if;
  if length(trim(p_query))<2 or length(p_query)>200 then return; end if;
  needle='%'||replace(replace(replace(trim(p_query),'\','\\'),'%','\%'),'_','\_')||'%';
  terms=websearch_to_tsquery('simple',p_query);
  return query select r.id,r.kind,r.title,r.subtitle,r.space_id from (
    select s.id,'space'::text kind,s.name title,coalesce(s.topic,'') subtitle,s.id space_id,0 priority,s.created_at at
      from public.spaces s where s.server_id=p_server and not s.archived and s.name ilike needle
    union all
    select m.id,'message',coalesce(m.code->>'filename',left(m.body,90)),left(m.body,160),m.space_id,1,m.sent_at
      from public.messages m join public.spaces s on s.id=m.space_id
      where s.server_id=p_server and to_tsvector('simple',coalesce(m.body,'')||' '||coalesce(m.code->>'code','')) @@ terms
    union all
    select q.id,'question',q.title,left(q.body,160),q.space_id,2,q.created_at
      from public.support_questions q where q.server_id=p_server and (q.title ilike needle or q.body ilike needle)
    union all
    select a.id,'article',a.title,left(a.summary,160),coalesce(
      (select s.id from public.spaces s where s.server_id=a.server_id and s.type='knowledge' and s.audience=a.audience order by (s.id=a.space_id) desc nulls last,s.position limit 1),a.space_id),3,a.created_at
      from public.knowledge_articles a where a.server_id=p_server and (a.title ilike needle or a.body ilike needle)
    union all
    select e.id,'event',e.title,e.venue,coalesce(e.space_id,
      (select s.id from public.spaces s where s.server_id=e.server_id and s.type='event' and s.audience=e.audience order by s.position limit 1)),4,e.starts_at
      from public.events e where e.server_id=p_server and (e.title ilike needle or e.summary ilike needle)
    union all
    select r.id,'repository',r.owner||'/'||r.name,r.description,s.id,5,now()
      from public.repositories r join public.spaces s on s.repository_id=r.id where s.server_id=p_server and (r.name ilike needle or r.description ilike needle)
    union all
    select p.id,'member',p.display_name,'@'||p.handle,null::uuid,6,p.created_at
      from public.profiles p join public.memberships m on m.user_id=p.id where m.server_id=p_server and (p.display_name ilike needle or p.handle ilike needle)
  ) r where (p_kind is null or r.kind=p_kind) and (r.kind='member' or r.space_id is not null)
  order by r.priority,r.at desc,r.id limit 60;
end $$;
revoke all on function public.search_community(uuid,text,text) from public,anon;
grant execute on function public.search_community(uuid,text,text) to authenticated;

-- Parent references cannot be used to attach a reply/reaction to a different room.
create or replace function public.guard_message_parent() returns trigger language plpgsql security invoker set search_path=public as $$
begin
  if new.reply_to_id is not null and not exists(select 1 from public.messages m where m.id=new.reply_to_id and m.space_id is not distinct from new.space_id and m.conversation_id is not distinct from new.conversation_id) then raise exception 'Reply must belong to this conversation'; end if;
  return new;
end $$;
revoke all on function public.guard_message_parent() from public,anon,authenticated;
create trigger message_parent before insert on public.messages for each row execute function public.guard_message_parent();
revoke update on public.message_code_comments from authenticated,anon;
grant update(body,suggested_code) on public.message_code_comments to authenticated;
alter table public.message_code_comments add column resolved_at timestamptz, add column resolved_by uuid references public.profiles(id) on delete set null;
create or replace function public.resolve_code_comment(p_comment uuid,p_resolved boolean)
returns void language plpgsql security definer set search_path=public as $$
declare c public.message_code_comments; m public.messages;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into c from public.message_code_comments where id=p_comment for update;
  select * into m from public.messages where id=c.message_id;
  if c.id is null or not coalesce(case when m.space_id is not null then public.has_space_permission(m.space_id,'space.view') else public.is_conversation_member(m.conversation_id) end,false) then raise exception 'Discussion unavailable'; end if;
  if auth.uid() is distinct from c.author_id and auth.uid() is distinct from m.author_id and not coalesce(public.has_space_permission(m.space_id,'moderate.messages'),false) then raise exception 'Only the reviewer, author or moderator can resolve this discussion'; end if;
  update public.message_code_comments set resolved_at=case when p_resolved then now() end,resolved_by=case when p_resolved then auth.uid() end where id=p_comment;
end $$;
revoke all on function public.resolve_code_comment(uuid,boolean) from public,anon;
grant execute on function public.resolve_code_comment(uuid,boolean) to authenticated;

create table public.notification_preferences (
  user_id uuid not null references public.profiles(id) on delete cascade,
  server_id uuid not null references public.servers(id) on delete cascade,
  mode text not null default 'mentions' check(mode in('all','mentions','muted')),
  primary key(user_id,server_id)
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from public,anon,authenticated;
grant select,insert,update,delete on public.notification_preferences to authenticated;
create policy own_notification_preferences on public.notification_preferences to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and public.is_server_member(server_id));

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  server_id uuid references public.servers(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  kind text not null check(kind in('mention','reply','review','answer','event','feedback','update')),
  source_id uuid not null,
  message_id uuid references public.messages(id) on delete cascade,
  question_id uuid references public.support_questions(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(user_id,kind,source_id)
);
create index notifications_user_recent on public.notifications(user_id,created_at desc,id desc);
create index notifications_unread on public.notifications(user_id,server_id) where read_at is null;
alter table public.notifications enable row level security;
revoke all on public.notifications from public,anon,authenticated;
grant select,update(read_at) on public.notifications to authenticated;
create policy own_accessible_notifications on public.notifications for select to authenticated using(
  user_id=(select auth.uid())
  and (server_id is null or public.is_server_member(server_id))
  and (space_id is null or public.has_space_permission(space_id,'space.view'))
  and (conversation_id is null or public.is_conversation_member(conversation_id))
  and (event_id is null or exists(select 1 from public.events e where e.id=event_id))
);
create policy read_own_notification on public.notifications for update to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

-- Internal trigger writer. The recipient's source access is checked again by RLS
-- whenever the notification is read, including after private-role revocation.
create or replace function public.notify_message_activity() returns trigger language plpgsql security definer set search_path=public as $$
declare m public.messages; sid uuid; actor text; recipient uuid;
begin
  if tg_table_name='messages' then m=new; else select * into m from public.messages where id=new.message_id; end if;
  select server_id into sid from public.spaces where id=m.space_id;
  select display_name into actor from public.profiles where id=new.author_id;
  if tg_table_name='messages' then
    for recipient in
      select distinct p.id from public.profiles p where p.id is distinct from new.author_id
      and (exists(select 1 from public.memberships mm where mm.user_id=p.id and mm.server_id=sid)
        or exists(select 1 from public.conversation_members cm where cm.user_id=p.id and cm.conversation_id=m.conversation_id))
      and (exists(select 1 from regexp_matches(m.body,'@([[:alnum:]_-]+)','g') token where lower(token[1])=lower(p.handle))
        or exists(select 1 from public.messages original where original.id=m.reply_to_id and original.author_id=p.id))
    loop
      if not exists(select 1 from public.notification_preferences pref where pref.user_id=recipient and pref.server_id=sid and pref.mode='muted') then
        insert into public.notifications(user_id,server_id,space_id,conversation_id,kind,source_id,message_id,title)
        values(recipient,sid,m.space_id,m.conversation_id,case when exists(select 1 from public.messages original where original.id=m.reply_to_id and original.author_id=recipient) then 'reply' else 'mention' end,m.id,m.id,coalesce(actor,'Sib')||' brought you into a conversation') on conflict do nothing;
      end if;
    end loop;
  else
    for recipient in select m.author_id where m.author_id is not null and m.author_id is distinct from new.author_id
      union select c.author_id from public.message_code_comments c where c.message_id=m.id and c.author_id is distinct from new.author_id
    loop
      if not exists(select 1 from public.notification_preferences pref where pref.user_id=recipient and pref.server_id=sid and pref.mode='muted') then
        insert into public.notifications(user_id,server_id,space_id,conversation_id,kind,source_id,message_id,title)
        values(recipient,sid,m.space_id,m.conversation_id,'review',new.id,m.id,coalesce(actor,'A member')||' discussed your code') on conflict do nothing;
      end if;
    end loop;
  end if;
  return new;
end $$;
revoke all on function public.notify_message_activity() from public,anon,authenticated;
create trigger notify_message after insert on public.messages for each row execute function public.notify_message_activity();
create trigger notify_code_review after insert on public.message_code_comments for each row execute function public.notify_message_activity();
create or replace function public.notify_answer_activity() returns trigger language plpgsql security definer set search_path=public as $$
declare q public.support_questions;
begin
  select * into q from public.support_questions where id=new.question_id;
  if new.author_id is not null and q.author_id is distinct from new.author_id
    and not exists(select 1 from public.notification_preferences p where p.user_id=q.author_id and p.server_id=q.server_id and p.mode='muted') then
    insert into public.notifications(user_id,server_id,space_id,kind,source_id,question_id,title)
    values(q.author_id,q.server_id,q.space_id,'answer',new.id,q.id,'Someone answered your question') on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.notify_answer_activity() from public,anon,authenticated;
create trigger notify_answer after insert on public.support_answers for each row execute function public.notify_answer_activity();
alter publication supabase_realtime add table public.notifications;
