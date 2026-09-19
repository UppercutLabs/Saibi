begin;
create function pg_temp.assert_true(value boolean,label text) returns void language plpgsql as $$ begin if value is distinct from true then raise exception 'FAILED: %',label; end if; end $$;
insert into auth.users(id,email) values('a5000000-0000-4000-8000-000000000001','collection-owner@test.invalid'),('a5000000-0000-4000-8000-000000000002','collection-member@test.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000001',true);
select public.create_server('Collections','COL','Test sources') as server_id \gset
select id as space_id from public.spaces where server_id=:'server_id' and audience='community' and type='chat' limit 1 \gset
insert into public.messages(space_id,author_id,body) values(:'space_id','a5000000-0000-4000-8000-000000000001','A useful private resource') returning id as message_id \gset
reset role;
insert into public.memberships(server_id,user_id) values(:'server_id','a5000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000002',true);
insert into public.saved_items(user_id,source_kind,source_id,note) values('a5000000-0000-4000-8000-000000000002','message',:'message_id','For later');
select pg_temp.assert_true((select count(*)=1 from public.personal_collection()),'member can export currently accessible content');
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select count(*)=0 from public.saved_items),'server owner cannot read another person collections');
reset role;
delete from public.memberships where server_id=:'server_id' and user_id='a5000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.personal_collection()),'revoked content cannot be read or exported');
select pg_temp.assert_true(public.collection_source('message',:'message_id') is null,'direct source helper respects revocation');
rollback;
