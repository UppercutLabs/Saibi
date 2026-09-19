-- Collections keep references, not snapshots of private material. Every read
-- and export resolves its source through that member's current RLS permissions.
create function public.collection_source(p_kind text,p_id uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null then return null; end if;
 case p_kind
 when 'message' then select jsonb_build_object('title',coalesce(m.code->>'filename',left(m.body,100),'Message'),'body',m.body,'code',m.code,'serverId',s.server_id,'spaceId',m.space_id,'conversationId',m.conversation_id) into result from public.messages m left join public.spaces s on s.id=m.space_id where m.id=p_id;
 when 'question' then select jsonb_build_object('title',q.title,'body',q.body,'code',q.code,'serverId',q.server_id,'spaceId',q.space_id) into result from public.support_questions q where q.id=p_id;
 when 'article' then select jsonb_build_object('title',a.title,'body',a.body,'serverId',a.server_id,'spaceId',coalesce(a.space_id,(select id from public.spaces where server_id=a.server_id and type='knowledge' and audience=a.audience order by position limit 1))) into result from public.knowledge_articles a where a.id=p_id;
 when 'update' then select jsonb_build_object('title',u.title,'body',u.body,'serverId',u.server_id,'spaceId',u.space_id) into result from public.community_updates u where u.id=p_id;
 else return null; end case;
 return result;
end $$;
revoke all on function public.collection_source(text,uuid) from public,anon;
grant execute on function public.collection_source(text,uuid) to authenticated;
create table public.saved_items(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id) on delete cascade,
 source_kind text not null check(source_kind in('message','question','article','update')),source_id uuid not null,
 collection text not null default 'Saved' check(length(trim(collection)) between 1 and 60),
 note text not null default '' check(length(note)<=5000),created_at timestamptz not null default now(),unique(user_id,source_kind,source_id)
);
alter table public.saved_items enable row level security;
revoke all on public.saved_items from public,anon,authenticated;
grant select,insert,delete,update(collection,note) on public.saved_items to authenticated;
create policy saved_read on public.saved_items for select to authenticated using(user_id=auth.uid() and public.collection_source(source_kind,source_id) is not null);
create policy saved_insert on public.saved_items for insert to authenticated with check(user_id=auth.uid() and public.collection_source(source_kind,source_id) is not null);
create policy saved_edit on public.saved_items for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy saved_delete on public.saved_items for delete to authenticated using(user_id=auth.uid());
create function public.limit_saved_items() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.profiles where id=new.user_id for update;
 if (select count(*) from public.saved_items where user_id=new.user_id)>=500 then raise exception 'Your collection is full (500 saved items). Remove an item before saving another.'; end if;
 return new;
end $$;
revoke all on function public.limit_saved_items() from public,anon,authenticated;
create trigger saved_item_limit before insert on public.saved_items for each row execute function public.limit_saved_items();
create function public.personal_collection(p_collection text default null) returns table(id uuid,source_kind text,source_id uuid,collection text,note text,created_at timestamptz,source jsonb)
language sql stable security invoker set search_path='' as $$
 select i.id,i.source_kind,i.source_id,i.collection,i.note,i.created_at,public.collection_source(i.source_kind,i.source_id) from public.saved_items i
 where i.user_id=auth.uid() and (p_collection is null or i.collection=p_collection) order by i.created_at desc limit 500;
$$;
revoke all on function public.personal_collection(text) from public,anon;
grant execute on function public.personal_collection(text) to authenticated;
create table public.digest_preferences(user_id uuid primary key references public.profiles(id) on delete cascade,server_ids uuid[] not null default '{}',topics text not null default '' check(length(topics)<=200),enabled boolean not null default true);
alter table public.digest_preferences enable row level security;
revoke all on public.digest_preferences from public,anon,authenticated;
grant select,insert,update,delete on public.digest_preferences to authenticated;
create policy own_digest on public.digest_preferences to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create function public.personal_digest() returns table(id uuid,kind text,title text,at timestamptz,server_id uuid,space_id uuid)
language sql stable security invoker set search_path='' as $$
 with prefs as(select coalesce((select server_ids from public.digest_preferences where user_id=auth.uid()),'{}'::uuid[]) servers,coalesce((select topics from public.digest_preferences where user_id=auth.uid()),'') topics)
 select u.id,'update',u.title,u.published_at as at,u.server_id,u.space_id from public.community_updates u cross join prefs p
 where u.status='published' and u.published_at>now()-interval '7 days' and (cardinality(p.servers)=0 or u.server_id=any(p.servers))
 and (trim(p.topics)='' or to_tsvector('english',u.title||' '||u.body)@@websearch_to_tsquery('english',left(p.topics,200)))
 union all
 select e.id,'event',e.title,e.starts_at,e.server_id,e.space_id from public.events e cross join prefs p
 where e.proposal_status='approved' and e.starts_at between now() and now()+interval '7 days' and (cardinality(p.servers)=0 or e.server_id=any(p.servers))
 order by at desc limit 100;
$$;
revoke all on function public.personal_digest() from public,anon;
grant execute on function public.personal_digest() to authenticated;
