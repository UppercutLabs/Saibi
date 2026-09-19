-- Storage preflight does not reliably contain actual byte size. Only the
-- authenticated upload endpoint may write private files, after reading their
-- bounded payload and claiming a matching reservation.
drop policy private_attachment_insert on storage.objects;
alter table public.message_attachments add column upload_started_at timestamptz;
create function public.claim_attachment_upload(p_attachment uuid,p_bytes bigint) returns public.message_attachments
language plpgsql security definer set search_path='' as $$
declare a public.message_attachments;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 select * into a from public.message_attachments where id=p_attachment for update;
 if a.id is null or a.uploaded_by is distinct from auth.uid() or a.published_at is not null
  or a.byte_size is distinct from p_bytes or a.created_at<now()-interval '1 hour'
  or (a.upload_started_at is not null and a.upload_started_at>now()-interval '10 minutes')
  or exists(select 1 from storage.objects where bucket_id='message-attachments' and name=a.object_path)
  or not coalesce(case when a.space_id is not null then public.has_space_permission(a.space_id,'space.view') and public.has_space_permission(a.space_id,'message.attach') and public.has_space_permission(a.space_id,'message.send') else public.is_conversation_member(a.conversation_id) end,false)
 then raise exception 'File upload is unavailable or its size does not match the reservation' using errcode='42501'; end if;
 update public.message_attachments set upload_started_at=clock_timestamp() where id=a.id returning * into a;
 return a;
end $$;
create function public.finish_attachment_upload(p_attachment uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.message_attachments set upload_started_at=null where id=p_attachment;
end $$;
create or replace function public.discard_message_attachment(p_attachment uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 delete from public.message_attachments a where a.id=p_attachment and a.uploaded_by=auth.uid()
  and (a.upload_started_at is null or a.upload_started_at<now()-interval '10 minutes')
  and not exists(select 1 from storage.objects o where o.bucket_id='message-attachments' and o.name=a.object_path);
end $$;
revoke all on function public.claim_attachment_upload(uuid,bigint),public.finish_attachment_upload(uuid) from public,anon,authenticated;
grant execute on function public.claim_attachment_upload(uuid,bigint) to authenticated;
grant execute on function public.finish_attachment_upload(uuid) to service_role;
