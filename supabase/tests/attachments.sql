-- Run in the isolated fixture database; every fixture and mutation rolls back.
begin;
create function pg_temp.assert_true(value boolean, label text) returns void language plpgsql as $$
begin if value is distinct from true then raise exception 'FAILED: %', label; end if; end $$;
create function pg_temp.assert_denied(statement text, expected text) returns void language plpgsql as $$
begin
  begin execute statement;
  exception when others then
    if sqlerrm not ilike '%' || expected || '%' then raise exception 'Unexpected error for %: %', statement, sqlerrm; end if;
    return;
  end;
  raise exception 'FAILED: operation unexpectedly succeeded: %', statement;
end $$;

insert into auth.users(id,email) values
('11000000-0000-4000-8000-000000000001','file-owner@test.invalid'),
('11000000-0000-4000-8000-000000000002','file-reader@test.invalid'),
('11000000-0000-4000-8000-000000000003','file-outsider@test.invalid');
insert into public.servers(id,name,tag,owner_id) values('22000000-0000-4000-8000-000000000001','File test','FT','11000000-0000-4000-8000-000000000001');
insert into public.memberships(server_id,user_id) select '22000000-0000-4000-8000-000000000001',id from auth.users where id in('11000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000002');
update public.roles set permissions=array['space.view','message.send','message.attach'] where server_id='22000000-0000-4000-8000-000000000001' and is_default;
insert into public.spaces(id,server_id,name,type) values('33000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000001','Files','chat');
set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000001',true);
select public.prepare_message_attachment('33000000-0000-4000-8000-000000000001',null,'notes.txt','text/plain',20);
select set_config('test.file_id',(select id::text from public.message_attachments where filename='notes.txt'),true);
select set_config('test.file_path',(select object_path from public.message_attachments where filename='notes.txt'),true);
select pg_temp.assert_denied($q$insert into storage.objects(bucket_id,name,metadata) values('message-attachments',current_setting('test.file_path'),'{"size":30}')$q$,'row-level security');
select pg_temp.assert_denied($q$insert into storage.objects(bucket_id,name,metadata) values('message-attachments',current_setting('test.file_path'),'{"size":20}')$q$,'row-level security');
select pg_temp.assert_denied($q$select public.claim_attachment_upload(current_setting('test.file_id')::uuid,21)$q$,'size');
select public.claim_attachment_upload(current_setting('test.file_id')::uuid,20);
select public.discard_message_attachment(current_setting('test.file_id')::uuid);
select pg_temp.assert_true((select count(*)=1 from public.message_attachments),'in-flight reservation cannot be discarded to evade quota');
reset role;
-- The upload endpoint checks the actual bytes, then writes through Storage API.
insert into storage.objects(bucket_id,name,metadata) values('message-attachments',current_setting('test.file_path'),'{"size":20}');
select public.finish_attachment_upload(current_setting('test.file_id')::uuid);
set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.message_attachments),'an unsent file is private to its uploader');
select pg_temp.assert_true((select count(*)=0 from storage.objects where bucket_id='message-attachments'),'unsent file object unreadable');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000001',true);
insert into public.messages(id,space_id,author_id,body) values('44000000-0000-4000-8000-000000000001','33000000-0000-4000-8000-000000000001',auth.uid(),'Read saibi-file:'||current_setting('test.file_id'));
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=1 from public.message_attachments),'published file visible to space member');
select pg_temp.assert_true((select count(*)=1 from storage.objects where bucket_id='message-attachments'),'published file object readable');
select pg_temp.assert_denied($q$insert into public.messages(space_id,author_id,body) values('33000000-0000-4000-8000-000000000001',auth.uid(),'Stolen saibi-file:'||current_setting('test.file_id'))$q$,'different message');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true((select count(*)=0 from public.message_attachments),'outsider cannot read file metadata');
select pg_temp.assert_true((select count(*)=0 from storage.objects where bucket_id='message-attachments'),'outsider cannot download');
reset role;
delete from public.memberships where user_id='11000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from storage.objects where bucket_id='message-attachments'),'membership removal revokes file reads');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000001',true);
delete from public.messages where id='44000000-0000-4000-8000-000000000001';
select pg_temp.assert_true((select count(*)=0 from storage.objects where bucket_id='message-attachments'),'message deletion revokes file reads');
select pg_temp.assert_true((select count(*)=1 from public.my_message_attachments()),'uploader can manage file metadata after message removal');
select pg_temp.assert_true(public.may_delete_attachment(current_setting('test.file_path')),'uploader can remove their file');
select pg_temp.assert_denied('select public.attachment_cleanup_candidates()','permission denied');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true((select count(*)=0 from public.my_message_attachments()),'other users cannot enumerate the file');
select pg_temp.assert_true(not public.may_delete_attachment(current_setting('test.file_path')),'other users cannot remove the file');
reset role;
update storage.objects set created_at=now()-interval '2 days' where name=current_setting('test.file_path');
update public.message_attachments set created_at=now()-interval '2 days' where id=current_setting('test.file_id')::uuid;
set local role service_role;
select pg_temp.assert_true((select count(*)=1 from public.attachment_cleanup_candidates()),'old unreferenced object eligible for cleanup');
select pg_temp.assert_true(public.release_missing_attachment_reservations()=0,'quota remains reserved until storage API removes physical file');
reset role;
-- Simulate successful Storage API deletion in the isolated metadata fixture.
delete from storage.objects where name=current_setting('test.file_path');
set local role service_role;
select pg_temp.assert_true(public.release_missing_attachment_reservations()=1,'physical removal releases the quota reservation');
rollback;
