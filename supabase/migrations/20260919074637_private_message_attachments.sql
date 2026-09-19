insert into storage.buckets(id,name,public,file_size_limit)
values('message-attachments','message-attachments',false,10485760)
on conflict(id) do update set public=false,file_size_limit=10485760;
create table public.message_attachments (
 id uuid primary key default gen_random_uuid(),
 uploaded_by uuid not null references public.profiles(id) on delete cascade,
 space_id uuid references public.spaces(id) on delete cascade,
 conversation_id uuid references public.conversations(id) on delete cascade,
 message_id uuid references public.messages(id) on delete set null,
 object_path text not null unique,
 filename text not null check(length(filename) between 1 and 180),
 mime_type text not null,
 byte_size bigint not null check(byte_size between 1 and 10485760),
 created_at timestamptz not null default now(),
 published_at timestamptz,
 check((space_id is null) <> (conversation_id is null))
);
create index message_attachments_message_idx on public.message_attachments(message_id);
create index message_attachments_owner_idx on public.message_attachments(uploaded_by,created_at);
alter table public.message_attachments enable row level security;
revoke all on public.message_attachments from public,anon,authenticated;
grant select on public.message_attachments to authenticated;
create policy attachment_read on public.message_attachments for select to authenticated using(
  ((space_id is not null and public.has_space_permission(space_id,'space.view'))
    or (conversation_id is not null and public.is_conversation_member(conversation_id)))
  and ((published_at is null and uploaded_by=auth.uid()) or exists(select 1 from public.messages m where m.id=message_id))
);
create function public.prepare_message_attachment(p_space uuid,p_conversation uuid,p_filename text,p_mime text,p_bytes bigint)
returns public.message_attachments language plpgsql security definer set search_path='' as $$
declare result public.message_attachments; attachment_id uuid:=gen_random_uuid(); stored_bytes bigint; stored_count integer;
begin
 if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
 if (p_space is null) = (p_conversation is null) then raise exception 'Choose one destination'; end if;
 if p_space is not null and not (public.has_space_permission(p_space,'space.view') and public.has_space_permission(p_space,'message.send') and public.has_space_permission(p_space,'message.attach')) then raise exception 'Attachments are not allowed here' using errcode='42501'; end if;
 if p_conversation is not null and not public.is_conversation_member(p_conversation) then raise exception 'Conversation unavailable' using errcode='42501'; end if;
 if p_bytes is null or p_bytes not between 1 and 10485760 then raise exception 'Files must be between 1 byte and 10 MB'; end if;
 -- Serialize reservations so parallel uploads cannot evade the free capacity.
 perform 1 from public.profiles where id=auth.uid() for update;
 select coalesce(sum(byte_size),0),count(*) into stored_bytes,stored_count from public.message_attachments where uploaded_by=auth.uid();
 if stored_bytes+p_bytes>104857600 or stored_count>=100 then raise exception 'Your attachment storage is full. Remove older files before adding more.'; end if;
 insert into public.message_attachments(id,uploaded_by,space_id,conversation_id,object_path,filename,mime_type,byte_size)
 values(attachment_id,auth.uid(),p_space,p_conversation,auth.uid()::text||'/'||attachment_id::text||'/'||left(regexp_replace(p_filename,'[^a-zA-Z0-9._-]','-','g'),120),left(p_filename,180),left(coalesce(p_mime,'application/octet-stream'),120),p_bytes)
 returning * into result;
 return result;
end;
$$;
create function public.may_read_attachment(p_path text) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.message_attachments where object_path=p_path);
$$;
create function public.may_upload_attachment(p_path text,p_size bigint) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.message_attachments where object_path=p_path and uploaded_by=auth.uid()
  and published_at is null and created_at>now()-interval '1 hour' and byte_size=p_size);
$$;
create policy private_attachment_read on storage.objects for select to authenticated
using(bucket_id='message-attachments' and public.may_read_attachment(name));
create policy private_attachment_insert on storage.objects for insert to authenticated
with check(bucket_id='message-attachments' and public.may_upload_attachment(name,(metadata->>'size')::bigint));
-- References are attached atomically with a message, after checking destination
-- and ownership. A copied reference cannot grant access to another space.
create function public.bind_message_attachments() returns trigger language plpgsql security definer set search_path='' as $$
declare ref text[]; a public.message_attachments%rowtype;
begin
 for ref in select regexp_matches(new.body,'saibi-file:([0-9a-fA-F-]{36})','g') loop
  select * into a from public.message_attachments where id=ref[1]::uuid for update;
  if not found or a.uploaded_by is distinct from new.author_id or a.space_id is distinct from new.space_id or a.conversation_id is distinct from new.conversation_id
    or (a.message_id is not null and a.message_id<>new.id) then raise exception 'That attachment belongs to a different message or destination' using errcode='42501'; end if;
  if not exists(select 1 from storage.objects where bucket_id='message-attachments' and name=a.object_path) then raise exception 'The attachment has not finished uploading'; end if;
  update public.message_attachments set message_id=new.id,published_at=coalesce(published_at,now()) where id=a.id;
 end loop;
 update public.message_attachments set message_id=null where message_id=new.id and strpos(new.body,'saibi-file:'||id::text)=0;
 return new;
end;
$$;
create trigger bind_message_attachments after insert or update of body on public.messages for each row execute function public.bind_message_attachments();
revoke all on function public.prepare_message_attachment(uuid,uuid,text,text,bigint),public.may_read_attachment(text),public.may_upload_attachment(text,bigint),public.bind_message_attachments() from public,anon;
revoke all on function public.bind_message_attachments() from authenticated;
grant execute on function public.prepare_message_attachment(uuid,uuid,text,text,bigint),public.may_read_attachment(text),public.may_upload_attachment(text,bigint) to authenticated;
-- New private files must never be uploaded via the old avatar attachment path.
create policy no_public_attachments on storage.objects as restrictive for insert to authenticated
with check(bucket_id<>'public-assets' or name not like 'avatars/%/attachments/%');

create function public.discard_message_attachment(p_attachment uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 delete from public.message_attachments a where a.id=p_attachment and a.uploaded_by=auth.uid()
  and not exists(select 1 from storage.objects o where o.bucket_id='message-attachments' and o.name=a.object_path);
end;
$$;
revoke all on function public.discard_message_attachment(uuid) from public,anon;
grant execute on function public.discard_message_attachment(uuid) to authenticated;
create policy private_attachment_delete on storage.objects for delete to authenticated using(
 bucket_id='message-attachments' and exists(select 1 from public.message_attachments where object_path=storage.objects.name and uploaded_by=auth.uid()));
