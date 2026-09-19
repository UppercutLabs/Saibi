-- Stable newest-first history; both the page and unread summary use caller RLS.
create index if not exists messages_space_cursor_idx on public.messages(space_id, sent_at desc, id desc) where space_id is not null;
create index if not exists messages_conversation_cursor_idx on public.messages(conversation_id, sent_at desc, id desc) where conversation_id is not null;
create or replace function public.message_history(p_space uuid default null, p_conversation uuid default null,
  p_before_at timestamptz default null, p_before_id uuid default null, p_limit integer default 50)
returns setof public.messages language plpgsql stable security invoker set search_path=public as $$
begin
  if auth.uid() is null or (p_space is null) = (p_conversation is null) then raise exception 'Choose one accessible message destination'; end if;
  if (p_before_at is null) <> (p_before_id is null) then raise exception 'Incomplete message cursor'; end if;
  return query select m.* from public.messages m
    where ((p_space is not null and m.space_id=p_space) or (p_conversation is not null and m.conversation_id=p_conversation))
      and (p_before_at is null or (m.sent_at,m.id)<(p_before_at,p_before_id))
    order by m.sent_at desc,m.id desc limit least(greatest(coalesce(p_limit,50),1),100)+1;
end $$;
revoke all on function public.message_history(uuid,uuid,timestamptz,uuid,integer) from public,anon;
grant execute on function public.message_history(uuid,uuid,timestamptz,uuid,integer) to authenticated;

create or replace function public.space_unread_summary()
returns table(space_id uuid, unread_count bigint, mention_count bigint)
language sql stable security invoker set search_path=public as $$
  select s.id,count(m.id),count(m.id) filter (where exists (
    select 1 from regexp_matches(m.body,'@([[:alnum:]_-]+)','g') token
    where lower(token[1])=lower(p.handle)))
  from public.spaces s
  join public.memberships own on own.server_id=s.server_id and own.user_id=(select auth.uid())
  join public.profiles p on p.id=own.user_id
  left join public.space_reads r on r.space_id=s.id and r.user_id=own.user_id
  left join public.messages m on m.space_id=s.id and m.author_id is distinct from own.user_id
    and m.sent_at>greatest(coalesce(r.last_read_at,own.joined_at),own.joined_at)
  group by s.id;
$$;
revoke all on function public.space_unread_summary() from public,anon;
grant execute on function public.space_unread_summary() to authenticated;

create or replace function public.conversation_unread_summary()
returns table(conversation_id uuid,unread_count bigint)
language sql stable security invoker set search_path=public as $$
  select cm.conversation_id,count(m.id) from public.conversation_members cm
  left join public.messages m on m.conversation_id=cm.conversation_id and m.author_id is distinct from cm.user_id
    and m.sent_at>greatest(cm.last_read_at,cm.joined_at)
  where cm.user_id=(select auth.uid()) group by cm.conversation_id;
$$;
revoke all on function public.conversation_unread_summary() from public,anon;
grant execute on function public.conversation_unread_summary() to authenticated;

-- Receipts cannot change membership identity or move backwards across devices.
revoke update on public.conversation_members from authenticated,anon;
grant update(last_read_at) on public.conversation_members to authenticated;
create or replace function public.guard_read_receipt() returns trigger language plpgsql set search_path=public as $$
begin
  new.last_read_at=least(new.last_read_at,clock_timestamp());
  if tg_op='UPDATE' then new.last_read_at=greatest(old.last_read_at,new.last_read_at); end if;
  return new;
end $$;
revoke all on function public.guard_read_receipt() from public,anon,authenticated;
create trigger monotonic_space_read before insert or update on public.space_reads for each row execute function public.guard_read_receipt();
create trigger monotonic_conversation_read before update on public.conversation_members for each row execute function public.guard_read_receipt();

-- Revoked members cannot receive the row that revoked them through ordinary
-- table RLS. A private, content-free revision remains readable after revocation.
create table public.user_sync_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  revision bigint not null default 1
);
alter table public.user_sync_state enable row level security;
revoke all on public.user_sync_state from public,anon,authenticated;
grant select on public.user_sync_state to authenticated;
create policy own_sync_state on public.user_sync_state for select to authenticated using(user_id=(select auth.uid()));
insert into public.user_sync_state(user_id) select id from public.profiles;
create or replace function public.invalidate_community_clients() returns trigger
language plpgsql security definer set search_path=public as $$
declare v_server uuid; v_row jsonb; v_old jsonb;
begin
  if tg_op<>'DELETE' then v_row=to_jsonb(new); end if;
  if tg_op<>'INSERT' then v_old=to_jsonb(old); end if;
  v_server=coalesce((v_row->>'server_id')::uuid,(v_old->>'server_id')::uuid);
  if tg_table_name='servers' then v_server=coalesce((v_row->>'id')::uuid,(v_old->>'id')::uuid); end if;
  insert into public.user_sync_state(user_id)
    select distinct affected.id from (
      select m.user_id id from public.memberships m where m.server_id=v_server
      union select (v_row->>'user_id')::uuid
      union select (v_old->>'user_id')::uuid
    ) affected join public.profiles p on p.id=affected.id
    on conflict(user_id) do update set revision=user_sync_state.revision+1;
  return coalesce(new,old);
end $$;
revoke all on function public.invalidate_community_clients() from public,anon,authenticated;
do $$ declare t text; begin
  foreach t in array array['servers','spaces','server_categories','roles','member_roles','memberships'] loop
    execute format('create trigger invalidate_clients after insert or update or delete on public.%I for each row execute function public.invalidate_community_clients()',t);
  end loop;
  foreach t in array array['messages','message_reactions','message_reps','roles','member_roles','space_reads','user_sync_state','events','event_attendees','community_updates','support_questions','support_answers','knowledge_articles','repositories'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;
