begin;
create function pg_temp.assert_true(value boolean,label text) returns void language plpgsql as $$ begin if value is distinct from true then raise exception 'FAILED: %',label; end if; end $$;
create function pg_temp.assert_denied(statement text,expected text) returns void language plpgsql as $$ begin begin execute statement; exception when others then if sqlerrm not ilike '%'||expected||'%' then raise exception 'Unexpected error: %',sqlerrm; end if; return; end; raise exception 'FAILED: unexpectedly allowed: %',statement; end $$;
insert into auth.users(id,email) values
('a6000000-0000-4000-8000-000000000001','library-dev@test.invalid'),
('a6000000-0000-4000-8000-000000000002','library-customer@test.invalid'),
('a6000000-0000-4000-8000-000000000003','library-staff@test.invalid'),
('a6000000-0000-4000-8000-000000000004','library-member@test.invalid'),
('a6000000-0000-4000-8000-000000000005','library-owner@test.invalid');
insert into public.servers(id,name,tag,owner_id) values('94e1254e-82fc-468f-a89e-ecb9cd127dc9','Saibi','SA','a6000000-0000-4000-8000-000000000005') on conflict(id) do update set owner_id=excluded.owner_id;
insert into public.memberships(server_id,user_id) select '94e1254e-82fc-468f-a89e-ecb9cd127dc9',id from auth.users where id::text like 'a6000000%';
insert into public.roles(id,server_id,name,is_staff,permissions) values('b6000000-0000-4000-8000-000000000001','94e1254e-82fc-468f-a89e-ecb9cd127dc9','Saibi staff',true,array['space.view']);
insert into public.member_roles(role_id,server_id,user_id) values('b6000000-0000-4000-8000-000000000001','94e1254e-82fc-468f-a89e-ecb9cd127dc9','a6000000-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000001',true);
select public.create_server('Source','SRC','Developer server') as source_server \gset
select public.create_custom_space(:'source_server',null,'demo-board','Private developer topic',0,'team') as source_space \gset
select public.save_custom_space_draft(:'source_space','{"schemaVersion":2,"app":{"kind":"sandboxed-app","bridgeVersion":1,"document":"<h1>Demo board</h1>","permissions":["records.read","records.write.own","viewer.read"]},"recordTypes":[{"name":"item","label":"Idea","fields":[{"name":"title","type":"text"}]}],"capabilities":["records.read","records.write"]}');
select public.set_custom_setup_fields(:'source_space','[{"key":"project_url","label":"Project URL","type":"url","required":true}]');
select public.save_custom_configuration(:'source_space','{"project_url":"https://source.example/private-project"}');
update public.custom_space_installs set agent_instructions='Confidential developer brief' where space_id=:'source_space';
select public.publish_custom_space(:'source_space');
select public.upsert_custom_space_member_record(:'source_space','item','source','{"title":"Confidential source record"}');
select id as version_id,app_id as library_app from public.submit_space_library(:'source_space','Demo board','A board for community demo ideas.', '[{"key":"project_url","label":"Project URL","type":"url","required":true}]') \gset
select pg_temp.assert_true((select status='pending' and manifest::text not like '%Confidential%' and manifest::text not like '%source.example%' and manifest::text not like '%'||:'source_space'||'%' from public.space_library_versions where id=:'version_id'),'package excludes source data, entered settings, IDs and brief');
select pg_temp.assert_denied(format('select public.review_space_library(%L,%L,%L,true)',:'version_id','approved','I would like to approve myself'),'Only assigned Saibi staff');
select pg_temp.assert_denied(format('update public.space_library_versions set status=%L where id=%L','approved',:'version_id'),'permission denied');
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000002',true);
select public.create_server('Customer','BUY','Customer server') as target_server \gset
select pg_temp.assert_true((select count(*)=0 from public.space_library_versions where id=:'version_id'),'pending version not public');
select pg_temp.assert_denied(format('select public.install_space_library(%L,%L,%L)',:'version_id',:'target_server','new-app'),'approved version');
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true(public.can_review_space_library(),'explicit Saibi Team role can review');
select pg_temp.assert_denied(format('select public.review_space_library(%L,%L,%L,false)',:'version_id','approved','Inspected source and empty state'),'Review the exact source');
select public.review_space_library(:'version_id','approved','Inspected the package, setup, capabilities and empty state.',true);
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000002',true);
select public.install_space_library(:'version_id',:'target_server','community-demos','community') as installed_space \gset
select pg_temp.assert_true(:'installed_space'<>:'source_space','new independent installation');
select pg_temp.assert_true((select count(*)=0 from public.custom_space_records where space_id=:'installed_space'),'zero copied records');
select pg_temp.assert_true((select values='{}'::jsonb and jsonb_array_length(schema)=1 from public.custom_space_configuration where space_id=:'installed_space'),'field definitions copied but values empty');
select pg_temp.assert_true((select status='unpublished' and published_manifest is null and agent_instructions='' from public.custom_space_installs where space_id=:'installed_space'),'installation not live and private developer brief absent');
select pg_temp.assert_denied(format('select public.publish_custom_space(%L)',:'installed_space'),'required setup');
select pg_temp.assert_denied(format('select public.save_custom_configuration(%L,%L::jsonb)',:'installed_space','{"project_url":"https://user:password@api.example"}'),'without credentials');
select public.save_custom_configuration(:'installed_space','{"project_url":"https://customer.example/demos"}');
select public.publish_custom_space(:'installed_space');
select pg_temp.assert_denied(format('select public.save_custom_configuration(%L,%L::jsonb)',:'installed_space','{}'),'cannot be cleared');
reset role;
insert into public.memberships(server_id,user_id) values(:'target_server','a6000000-0000-4000-8000-000000000004');
set local role authenticated;
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000004',true);
select pg_temp.assert_true(not public.can_review_space_library(),'ordinary Saibi membership is not staff');
select pg_temp.assert_true((select values->>'project_url'='https://customer.example/demos' from public.custom_space_configuration where space_id=:'installed_space'),'members can read their published non-secret settings');
select pg_temp.assert_true((select count(*)=0 from public.custom_space_configuration where space_id=:'source_space'),'cannot read another server settings');
select pg_temp.assert_denied(format('select public.save_custom_configuration(%L,%L::jsonb)',:'installed_space','{}'),'cannot configure');
select pg_temp.assert_denied(format('select public.install_space_library(%L,%L,%L)',:'version_id',:'target_server','extra'),'cannot add');
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select values->>'project_url'='https://source.example/private-project' from public.custom_space_configuration where space_id=:'source_space'),'source settings unchanged');
select public.save_custom_space_draft(:'source_space',(select jsonb_set(manifest,'{app,document}','"<h1>New unpublished version</h1>"') from public.custom_space_installs where space_id=:'source_space'));
select public.publish_custom_space(:'source_space');
select id as second_version from public.submit_space_library(:'source_space','Demo board','Second version needs another review.','[]',:'library_app') \gset
select pg_temp.assert_true((select status='pending' and version=2 from public.space_library_versions where id=:'second_version'),'new version requires new review');
select pg_temp.assert_true((select manifest->'app'->>'document'='<h1>Demo board</h1>' from public.space_library_versions where id=:'version_id'),'old approved version immutable');
select pg_temp.assert_denied(format('select public.set_custom_setup_fields(%L,%L::jsonb)',:'source_space','[{"key":"api_key","label":"API key","type":"text","required":true}]'),'non-secret');
select pg_temp.assert_denied(format('select public.set_custom_setup_fields(%L,%L::jsonb)',:'source_space','[{"key":"project_url","label":"URL","type":"url","required":true,"default":"https://source.example"}]'),'without defaults');
select public.save_custom_space_draft(:'source_space',(select jsonb_set(manifest,'{app,document}',to_jsonb('<p>ghp_'||repeat('x',30)||'</p>')) from public.custom_space_installs where space_id=:'source_space'));
select public.publish_custom_space(:'source_space');
select pg_temp.assert_denied(format('select public.submit_space_library(%L,%L,%L)',:'source_space','Leaking app','Should reject embedded test credentials.'),'Remove embedded credentials');
select public.save_custom_space_draft(:'source_space',(select jsonb_set(manifest,'{app,document}',to_jsonb('<p>'||:'source_server'||'</p>')) from public.custom_space_installs where space_id=:'source_space'));
select public.publish_custom_space(:'source_space');
select pg_temp.assert_denied(format('select public.submit_space_library(%L,%L,%L)',:'source_space','Leaking app','Should reject embedded server identity.'),'Remove embedded credentials');
select public.save_custom_space_draft(:'source_space',(select jsonb_set(jsonb_set(manifest,'{app,document}','"<h1>Fine</h1>"'),'{recordTypes,0,fields,0,default}','"PRIVATE INSTANCE VALUE"') from public.custom_space_installs where space_id=:'source_space'));
select public.publish_custom_space(:'source_space');
select pg_temp.assert_denied(format('select public.submit_space_library(%L,%L,%L)',:'source_space','Leaking app','Should reject embedded default data.'),'cannot contain defaults');
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000003',true);
select public.review_space_library(:'second_version','rejected','Please add a useful empty state before approval.',false);
select public.review_space_library(:'version_id','revoked','Withdrawn after an issue was reported and verified.',false);
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select status='unpublished' and manifest->'app'->>'document'='<h1>Demo board</h1>' from public.custom_space_installs where space_id=:'installed_space'),'withdrawal disables installed version without silently replacing code');
select pg_temp.assert_true((select status='revoked' from public.space_library_versions where id=:'version_id'),'owner can inspect withdrawn installed version');
select pg_temp.assert_true((select revision>=2 from public.custom_space_activity where space_id=:'installed_space'),'publication and withdrawal emit content-free refresh signals');
select pg_temp.assert_denied(format('select public.publish_custom_space(%L)',:'installed_space'),'withdrew');
select pg_temp.assert_denied(format('select public.rollback_custom_space(%L,1)',:'installed_space'),'withdrew');
select pg_temp.assert_denied(format('select public.install_space_library(%L,%L,%L)',:'version_id',:'target_server','another'),'approved version');
select pg_temp.assert_true((select count(*)=0 from public.space_library_reviews),'review notes remain private to author and staff');
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select count(*)=3 from public.space_library_reviews),'developer can see approval, change request and withdrawal notes');
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000004',true);
select pg_temp.assert_true((select count(*)=0 from public.custom_space_configuration where space_id=:'installed_space'),'withdrawn app no longer supplies settings to members');
select pg_temp.assert_true((select count(*)=0 from public.space_library_versions),'unapproved packages not visible to ordinary member');
rollback;
