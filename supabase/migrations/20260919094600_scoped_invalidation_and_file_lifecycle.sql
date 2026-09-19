-- Cosmetic/profile/reputation updates don't revoke the whole server's cache.
create or replace function public.invalidate_community_clients() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_server uuid; v_row jsonb; v_old jsonb; personal boolean=false;
begin
 if tg_op<>'DELETE' then v_row=to_jsonb(new); end if;
 if tg_op<>'INSERT' then v_old=to_jsonb(old); end if;
 if tg_table_name='server_categories' then return coalesce(new,old); end if;
 if tg_op='UPDATE' then
   if tg_table_name='servers' and v_row->'owner_id' is not distinct from v_old->'owner_id' then return new; end if;
   if tg_table_name='spaces' and (v_row->'audience',v_row->'permission_overrides',v_row->'archived') is not distinct from (v_old->'audience',v_old->'permission_overrides',v_old->'archived') then return new; end if;
   if tg_table_name='memberships' and (v_row->'timeout_until',v_row->'reputation') is not distinct from (v_old->'timeout_until',v_old->'reputation') then return new; end if;
   if tg_table_name='roles' and (v_row->'permissions',v_row->'is_staff',v_row->'reputation_threshold',v_row->'rank',v_row->'is_default') is not distinct from (v_old->'permissions',v_old->'is_staff',v_old->'reputation_threshold',v_old->'rank',v_old->'is_default') then return new; end if;
 end if;
 v_server=coalesce((v_row->>'server_id')::uuid,(v_old->>'server_id')::uuid);
 if tg_table_name='servers' then v_server=coalesce((v_row->>'id')::uuid,(v_old->>'id')::uuid); end if;
 personal=tg_table_name in('member_roles','memberships');
 insert into public.user_sync_state(user_id)
 select distinct affected.id from (
   select m.user_id id from public.memberships m where m.server_id=v_server and not personal
   union select (v_row->>'user_id')::uuid
   union select (v_old->>'user_id')::uuid
 ) affected join public.profiles p on p.id=affected.id
 on conflict(user_id) do update set revision=user_sync_state.revision+1;
 return coalesce(new,old);
end $$;

create index messages_pinned_cursor_idx on public.messages(space_id,sent_at desc,id desc) where pinned;
create index message_attachments_space_idx on public.message_attachments(space_id) where space_id is not null;
create index message_attachments_conversation_idx on public.message_attachments(conversation_id) where conversation_id is not null;

-- File management can reveal an uploader's own filenames after leaving a
-- server, without reopening reads of private file content.
create function public.my_message_attachments() returns table(id uuid,filename text,byte_size bigint,object_path text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select a.id,a.filename,a.byte_size,a.object_path,a.created_at from public.message_attachments a where a.uploaded_by=auth.uid() order by a.created_at desc limit 100;
$$;
create function public.may_delete_attachment(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.message_attachments where object_path=p_path and uploaded_by=auth.uid());
$$;
drop policy private_attachment_delete on storage.objects;
create policy private_attachment_delete on storage.objects for delete to authenticated using(
 bucket_id='message-attachments' and public.may_delete_attachment(name));
-- Storage must be deleted through its API before releasing the reservation.
-- Removing an uploaded file deliberately leaves a readable "file unavailable"
-- reference in the message; it does not rewrite somebody else's conversation.
revoke all on function public.my_message_attachments(),public.may_delete_attachment(text) from public,anon;
grant execute on function public.my_message_attachments(),public.may_delete_attachment(text) to authenticated;

-- Maintenance only lists candidates; it never deletes storage metadata directly.
create function public.attachment_cleanup_candidates() returns table(object_path text)
language sql stable security definer set search_path='' as $$
 select o.name from storage.objects o left join public.message_attachments a on a.object_path=o.name
 where o.bucket_id='message-attachments' and o.created_at<now()-interval '24 hours'
 and (a.id is null or (a.message_id is null and a.created_at<now()-interval '24 hours'))
 order by o.created_at limit 500;
$$;
create function public.release_missing_attachment_reservations() returns integer
language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
 delete from public.message_attachments a where a.created_at<now()-interval '24 hours'
 and not exists(select 1 from storage.objects o where o.bucket_id='message-attachments' and o.name=a.object_path);
 get diagnostics removed=row_count;
 return removed;
end $$;
revoke all on function public.attachment_cleanup_candidates(),public.release_missing_attachment_reservations() from public,anon,authenticated;
grant execute on function public.attachment_cleanup_candidates(),public.release_missing_attachment_reservations() to service_role;

create function public.inbox_attention() returns table(server_id uuid,space_id uuid,audience text,unread_count bigint)
language sql stable security invoker set search_path='' as $$
 select n.server_id,n.space_id,coalesce(s.audience,e.audience,u.audience,'community'),count(*)
 from public.notifications n left join public.spaces s on s.id=n.space_id
 left join public.events e on e.id=n.event_id
 left join public.community_updates u on n.kind='update' and u.id=n.source_id
 where n.read_at is null and not exists(select 1 from public.notification_preferences p where p.user_id=auth.uid() and p.server_id=n.server_id and p.mode='muted')
 group by n.server_id,n.space_id,coalesce(s.audience,e.audience,u.audience,'community');
$$;
revoke all on function public.inbox_attention() from public,anon;
grant execute on function public.inbox_attention() to authenticated;

create function public.mark_server_history_read(p_server uuid) returns timestamptz
language plpgsql security invoker set search_path='' as $$
declare cutoff timestamptz=clock_timestamp();
begin
 if auth.uid() is null or not public.is_server_member(p_server) then raise exception 'Server unavailable'; end if;
 insert into public.space_reads(user_id,space_id,last_read_at)
 select auth.uid(),s.id,cutoff from public.spaces s where s.server_id=p_server and not s.archived
 on conflict(user_id,space_id) do update set last_read_at=greatest(space_reads.last_read_at,excluded.last_read_at);
 return cutoff;
end $$;
revoke all on function public.mark_server_history_read(uuid) from public,anon;
grant execute on function public.mark_server_history_read(uuid) to authenticated;

alter publication supabase_realtime add table public.notification_preferences;
