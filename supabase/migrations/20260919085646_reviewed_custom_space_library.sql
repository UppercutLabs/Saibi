-- A library version is a reviewed code package, never a clone of a server.
create function public.can_review_space_library() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.is_team_member('94e1254e-82fc-468f-a89e-ecb9cd127dc9');
$$;
revoke all on function public.can_review_space_library() from public,anon;
grant execute on function public.can_review_space_library() to authenticated;
create table public.space_library_apps(id uuid primary key default gen_random_uuid(),developer_id uuid not null references public.profiles(id) on delete cascade,created_at timestamptz not null default now());
create table public.space_library_versions(
 id uuid primary key default gen_random_uuid(),app_id uuid not null references public.space_library_apps(id) on delete cascade,
 version integer not null,title text not null check(length(trim(title)) between 3 and 80),description text not null check(length(trim(description)) between 20 and 1200),
 manifest jsonb not null,configuration_schema jsonb not null default '[]',content_hash text not null,
 status text not null default 'pending' check(status in('pending','approved','rejected','revoked')),
 submitted_by uuid not null references public.profiles(id),submitted_at timestamptz not null default now(),reviewed_by uuid references public.profiles(id),reviewed_at timestamptz,
 unique(app_id,version)
);
create index space_library_review_queue on public.space_library_versions(status,submitted_at);
create table public.space_library_reviews(id uuid primary key default gen_random_uuid(),version_id uuid not null references public.space_library_versions(id) on delete cascade,reviewer_id uuid not null references public.profiles(id),decision text not null,notes text not null,created_at timestamptz not null default now());
create table public.space_library_installs(space_id uuid primary key references public.custom_space_installs(space_id) on delete cascade,version_id uuid not null references public.space_library_versions(id));
create table public.custom_space_configuration(space_id uuid primary key references public.custom_space_installs(space_id) on delete cascade,schema jsonb not null default '[]',values jsonb not null default '{}');
alter table public.space_library_apps enable row level security;
alter table public.space_library_versions enable row level security;
alter table public.space_library_reviews enable row level security;
alter table public.space_library_installs enable row level security;
alter table public.custom_space_configuration enable row level security;
revoke all on public.space_library_apps,public.space_library_versions,public.space_library_reviews,public.space_library_installs,public.custom_space_configuration from public,anon,authenticated;
grant select on public.space_library_apps,public.space_library_versions,public.space_library_reviews,public.space_library_installs,public.custom_space_configuration to authenticated;
create policy library_apps_read on public.space_library_apps for select to authenticated using(true);
create policy library_versions_read on public.space_library_versions for select to authenticated using(status='approved' or submitted_by=auth.uid() or public.can_review_space_library());
create policy library_reviews_read on public.space_library_reviews for select to authenticated using(public.can_review_space_library() or exists(select 1 from public.space_library_versions v where v.id=version_id and v.submitted_by=auth.uid()));
create policy library_installs_read on public.space_library_installs for select to authenticated using(public.has_space_permission(space_id,'space.view'));
create policy configuration_read on public.custom_space_configuration for select to authenticated using(public.has_space_permission(space_id,'space.view'));

create function public.validate_library_package(p_manifest jsonb,p_schema jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare payload text=coalesce(p_manifest::text,'')||coalesce(p_schema::text,''); field jsonb; record_type jsonb;
begin
 if jsonb_typeof(p_manifest) is distinct from 'object' or octet_length(payload)>600000 or coalesce(p_manifest->>'schemaVersion','') not in('1','2')
 or jsonb_typeof(p_manifest->'recordTypes') is distinct from 'array' or jsonb_array_length(p_manifest->'recordTypes') not between 1 and 20 then raise exception 'Invalid library app package'; end if;
 -- These checks supplement mandatory human review. A scanner cannot establish
 -- that arbitrary source code contains no secrets or private information.
 if payload ~* '(-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]+|sk_(live|test)_[A-Za-z0-9]+|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{12,}\.eyJ|sb_secret_[A-Za-z0-9_-]+)'
 or payload ~* '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
 or payload ~* '(api[_-]?key|access[_-]?token|password|secret)[[:space:]\\]*[=:][[:space:]\\]*["''][A-Za-z0-9_/-]{12,}'
 or payload ~* '(/storage/v1/object/|[?&](token|key|secret|signature)=)' then
 raise exception 'Remove embedded credentials, server IDs and uploaded-data URLs. Use fresh per-installation settings for non-secret configuration.';
 end if;
 if jsonb_typeof(p_manifest->'schemaVersion') is distinct from 'number'
 or p_manifest-ARRAY['schemaVersion','app','display','recordTypes','capabilities']<>'{}'::jsonb
 or jsonb_typeof(p_manifest->'capabilities') is distinct from 'array'
 or exists(select 1 from jsonb_array_elements(p_manifest->'capabilities') c where jsonb_typeof(c)<>'string' or c#>>'{}' not in('records.read','records.write','server.spaces.read')) then raise exception 'Unsupported package fields or capabilities'; end if;
 for record_type in select * from jsonb_array_elements(p_manifest->'recordTypes') loop
   if jsonb_typeof(record_type) is distinct from 'object' or record_type-ARRAY['name','label','fields']<>'{}'::jsonb
   or coalesce(record_type->>'name','') !~ '^[a-zA-Z][a-zA-Z0-9_-]{0,59}$'
   or length(coalesce(record_type->>'label','')) not between 1 and 80
   or jsonb_typeof(record_type->'fields') is distinct from 'array' or jsonb_array_length(record_type->'fields')>30 then raise exception 'Record types must contain field definitions only'; end if;
   for field in select * from jsonb_array_elements(record_type->'fields') loop
     if jsonb_typeof(field) is distinct from 'object' or field-ARRAY['name','label','type','required']<>'{}'::jsonb
     or coalesce(field->>'name','') !~ '^[a-zA-Z][a-zA-Z0-9_-]{0,59}$'
     or coalesce(field->>'type','') not in('text','textarea','number','boolean','date','url')
     or (field ? 'label' and (jsonb_typeof(field->'label') is distinct from 'string' or length(field->>'label')>80))
     or (field ? 'required' and jsonb_typeof(field->'required') is distinct from 'boolean') then raise exception 'Record fields cannot contain defaults or instance data'; end if;
   end loop;
   if (select count(*) from jsonb_array_elements(record_type->'fields'))<>(select count(distinct f->>'name') from jsonb_array_elements(record_type->'fields') f) then raise exception 'Record field names must be unique'; end if;
 end loop;
 if (select count(*) from jsonb_array_elements(p_manifest->'recordTypes'))<>(select count(distinct t->>'name') from jsonb_array_elements(p_manifest->'recordTypes') t) then raise exception 'Record type names must be unique'; end if;
 if p_manifest->>'schemaVersion'='1' and (
 p_manifest ? 'app' or jsonb_typeof(p_manifest->'display') is distinct from 'object'
 or (p_manifest->'display')-ARRAY['layout','titleField','summaryField','statusField']<>'{}'::jsonb
 or coalesce(p_manifest->'display'->>'layout','') not in('cards','table','feed')
 or length(coalesce(p_manifest->'display'->>'titleField','')) not between 1 and 60
 ) then raise exception 'Invalid record layout'; end if;
 if p_manifest->>'schemaVersion'='2' and (
 p_manifest ? 'display' or (p_manifest->'app')-ARRAY['kind','bridgeVersion','document','permissions']<>'{}'::jsonb
 or jsonb_typeof(p_manifest->'app'->'document') is distinct from 'string'
 or jsonb_typeof(p_manifest->'app'->'bridgeVersion') is distinct from 'number' or
 coalesce(p_manifest->'app'->>'kind','')<>'sandboxed-app' or coalesce(p_manifest->'app'->>'bridgeVersion','')<>'1'
 or length(coalesce(p_manifest->'app'->>'document','')) not between 1 and 500000
 or jsonb_typeof(p_manifest->'app'->'permissions') is distinct from 'array'
 or exists(select 1 from jsonb_array_elements_text(p_manifest->'app'->'permissions') x where x not in('records.read','records.write.own','viewer.read','toast.show'))
 ) then raise exception 'Unsupported app capability'; end if;
 if jsonb_typeof(p_schema) is distinct from 'array' or jsonb_array_length(p_schema)>12 then raise exception 'Choose up to twelve setup fields'; end if;
 for field in select * from jsonb_array_elements(p_schema) loop
   if coalesce(field->>'key','') !~ '^[a-z][a-z0-9_]{0,39}$' or length(coalesce(field->>'label','')) not between 1 and 80 or coalesce(field->>'type','') not in('text','url')
   or field->>'key' ~* '(secret|token|password|api_?key|credential|webhook)' or field->>'label' ~* '(secret|token|password|api.?key|credential|webhook)'
   or field-ARRAY['key','label','type','required'] <> '{}'::jsonb or (field ? 'required' and jsonb_typeof(field->'required')<>'boolean') then raise exception 'Setup fields may describe non-secret text or URLs only, without defaults or copied values'; end if;
 end loop;
 if (select count(*) from jsonb_array_elements(p_schema))<>(select count(distinct f->>'key') from jsonb_array_elements(p_schema) f) then raise exception 'Setup field keys must be unique'; end if;
end $$;
revoke all on function public.validate_library_package(jsonb,jsonb) from public,anon,authenticated;

create function public.submit_space_library(p_space uuid,p_title text,p_description text,p_schema jsonb default '[]',p_app uuid default null) returns public.space_library_versions
language plpgsql security definer set search_path='' as $$
declare source public.custom_space_installs; package jsonb; app uuid=p_app; next_version integer; result public.space_library_versions;
begin
 if auth.uid() is null or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then raise exception 'You can submit a custom space you manage'; end if;
 select * into source from public.custom_space_installs where space_id=p_space;
 if source.status<>'published' or source.published_manifest is null then raise exception 'Publish and test this app in your server before submitting it'; end if;
 -- Whitelist only code, schema and supported capabilities. Never copy records,
 -- configuration values, developer briefs, member identities or integration grants.
 package=jsonb_strip_nulls(jsonb_build_object('schemaVersion',source.published_manifest->'schemaVersion','app',source.published_manifest->'app','display',source.published_manifest->'display','recordTypes',source.published_manifest->'recordTypes','capabilities',source.published_manifest->'capabilities'));
 perform public.validate_library_package(package,p_schema);
 perform 1 from public.profiles where id=auth.uid() for update;
 if (select count(*) from public.space_library_versions where submitted_by=auth.uid() and status='pending')>=5 then raise exception 'You already have five versions awaiting review'; end if;
 if app is null then insert into public.space_library_apps(developer_id) values(auth.uid()) returning id into app;
 elsif not exists(select 1 from public.space_library_apps where id=app and developer_id=auth.uid()) then raise exception 'This app belongs to another developer'; end if;
 perform 1 from public.space_library_apps where id=app for update;
 select coalesce(max(version),0)+1 into next_version from public.space_library_versions where app_id=app;
 insert into public.space_library_versions(app_id,version,title,description,manifest,configuration_schema,content_hash,submitted_by)
 values(app,next_version,trim(p_title),trim(p_description),package,p_schema,encode(sha256(convert_to(package::text||p_schema::text,'UTF8')),'hex'),auth.uid()) returning * into result;
 return result;
end $$;
create function public.review_space_library(p_version uuid,p_decision text,p_notes text,p_attested boolean) returns void
language plpgsql security definer set search_path='' as $$
declare v public.space_library_versions;
begin
 if not public.can_review_space_library() then raise exception 'Only assigned Saibi staff can review the library'; end if;
 if p_decision not in('approved','rejected','revoked') or p_decision is null or length(trim(coalesce(p_notes,''))) not between 10 and 2000 then raise exception 'Add a review decision and meaningful notes'; end if;
 select * into v from public.space_library_versions where id=p_version for update;
 if v.id is null or (p_decision='revoked' and v.status<>'approved') or (p_decision<>'revoked' and v.status<>'pending') then raise exception 'That version is not awaiting this decision'; end if;
 if p_decision='approved' then
   if not coalesce(p_attested,false) then raise exception 'Review the exact source, capabilities, configuration and private-data checks before approval'; end if;
   perform public.validate_library_package(v.manifest,v.configuration_schema);
 end if;
 update public.space_library_versions set status=p_decision,reviewed_by=auth.uid(),reviewed_at=now() where id=p_version;
 insert into public.space_library_reviews(version_id,reviewer_id,decision,notes) values(p_version,auth.uid(),p_decision,trim(p_notes));
 if p_decision='revoked' then
   update public.custom_space_installs i set status='unpublished' from public.space_library_installs l where l.space_id=i.space_id and l.version_id=p_version;
 end if;
end $$;
create function public.save_custom_configuration(p_space uuid,p_values jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare c public.custom_space_configuration; field jsonb; value text;
begin
 if auth.uid() is null or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then raise exception 'You cannot configure this app'; end if;
 select * into c from public.custom_space_configuration where space_id=p_space for update;
 if c.space_id is null then raise exception 'This app has no setup fields'; end if;
 if jsonb_typeof(p_values) is distinct from 'object' or octet_length(p_values::text)>12000 or exists(select 1 from jsonb_object_keys(p_values) k where not exists(select 1 from jsonb_array_elements(c.schema) f where f->>'key'=k)) then raise exception 'Only declared setup fields can be saved'; end if;
 for field in select * from jsonb_array_elements(c.schema) loop
   value=p_values->> (field->>'key');
   if coalesce((field->>'required')::boolean,false) and trim(coalesce(value,''))='' and exists(select 1 from public.custom_space_installs where space_id=p_space and status='published') then raise exception 'Required settings cannot be cleared while the app is published'; end if;
   if jsonb_typeof(p_values->(field->>'key')) is not null and jsonb_typeof(p_values->(field->>'key'))<>'string' then raise exception 'Setup values must be text'; end if;
   if length(coalesce(value,''))>1000 then raise exception 'Setup values must be shorter than 1,000 characters'; end if;
   if field->>'type'='url' and coalesce(value,'')<>'' and (value !~ '^https://[^[:space:]@]+$' or value ~* '[?&](token|key|secret|signature)=') then raise exception 'Use an HTTPS URL without credentials'; end if;
   if coalesce(value,'') ~* '(-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_|sk_live_|sb_secret_|eyJ[A-Za-z0-9_-]{12,}\.eyJ)' then raise exception 'Do not enter secrets. These settings are visible to people using this space.'; end if;
 end loop;
 update public.custom_space_configuration set values=p_values where space_id=p_space;
end $$;
create function public.install_space_library(p_version uuid,p_server uuid,p_name text,p_audience text default 'community') returns uuid
language plpgsql security definer set search_path='' as $$
declare v public.space_library_versions; space uuid;
begin
 if auth.uid() is null or not public.has_server_permission(p_server,'manage.spaces') or not public.can_access_audience(p_server,p_audience) then raise exception 'You cannot add an app for that audience'; end if;
 select * into v from public.space_library_versions where id=p_version and status='approved' for share;
 if v.id is null then raise exception 'Choose an approved version from the library'; end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 40 then raise exception 'Name the new space'; end if;
 space=public.create_custom_space(p_server,null,trim(p_name),v.description,0,p_audience);
 perform public.save_custom_space_draft(space,v.manifest);
 insert into public.custom_space_configuration(space_id,schema,values) values(space,v.configuration_schema,'{}');
 insert into public.space_library_installs(space_id,version_id) values(space,v.id);
 -- Start unpublished so its new owner can configure and review their instance.
 return space;
end $$;
create function public.validate_custom_configuration(p_space uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c public.custom_space_configuration;
begin
 select * into c from public.custom_space_configuration where space_id=p_space;
 if c.space_id is not null and exists(select 1 from jsonb_array_elements(c.schema) f where coalesce((f->>'required')::boolean,false) and trim(coalesce(c.values->>(f->>'key'),''))='') then raise exception 'Complete this installation’s required setup fields before publishing'; end if;
 if exists(select 1 from public.space_library_installs l join public.space_library_versions v on v.id=l.version_id join public.custom_space_installs i on i.space_id=l.space_id where l.space_id=p_space and v.status='revoked' ) then raise exception 'Saibi withdrew this library version. Install a reviewed replacement before publishing.'; end if;
end $$;
revoke all on function public.validate_custom_configuration(uuid) from public,anon,authenticated;
revoke all on function public.submit_space_library(uuid,text,text,jsonb,uuid),public.review_space_library(uuid,text,text,boolean),public.save_custom_configuration(uuid,jsonb),public.install_space_library(uuid,uuid,text,text) from public,anon;
grant execute on function public.submit_space_library(uuid,text,text,jsonb,uuid),public.review_space_library(uuid,text,text,boolean),public.save_custom_configuration(uuid,jsonb),public.install_space_library(uuid,uuid,text,text) to authenticated;

create or replace function public.publish_custom_space(p_space uuid) returns public.custom_space_installs
language plpgsql security definer set search_path='' as $$
declare i public.custom_space_installs;
begin
  if auth.uid() is null or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then raise exception 'You cannot publish this space'; end if;
  -- Lock the library version before the installation, matching withdrawal order.
  perform 1 from public.space_library_versions v join public.space_library_installs l on l.version_id=v.id where l.space_id=p_space for share of v;
  select * into i from public.custom_space_installs where space_id=p_space for update;
  perform public.validate_custom_configuration(p_space);
  if i.space_id is null then raise exception 'Custom space unavailable'; end if;
  if i.status='published' and i.manifest=i.published_manifest then return i; end if;
  update public.custom_space_installs set published_manifest=manifest,status='published',published_version=published_version+1,updated_at=clock_timestamp() where space_id=p_space returning * into i;
  insert into public.custom_space_versions(space_id,version,manifest,created_by) values(p_space,i.published_version,i.published_manifest,auth.uid());
  delete from public.custom_space_versions where space_id=p_space and version<=i.published_version-50;
  return i;
end $$;
create function public.set_custom_setup_fields(p_space uuid,p_schema jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare manifest jsonb;
begin
 if auth.uid() is null or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then raise exception 'You cannot configure this app'; end if;
 select i.manifest into manifest from public.custom_space_installs i where space_id=p_space;
 perform public.validate_library_package(manifest,p_schema);
 if exists(select 1 from public.custom_space_installs i left join public.custom_space_configuration c on c.space_id=i.space_id where i.space_id=p_space and i.status='published' and coalesce(c.schema,'[]'::jsonb)<>p_schema) then raise exception 'Unpublish this space before changing setup fields'; end if;
 insert into public.custom_space_configuration(space_id,schema) values(p_space,p_schema)
 on conflict(space_id) do update set schema=excluded.schema,values=(select coalesce(jsonb_object_agg(k,v),'{}') from jsonb_each(public.custom_space_configuration.values) e(k,v) where exists(select 1 from jsonb_array_elements(p_schema) f where f->>'key'=k));
end $$;
revoke all on function public.set_custom_setup_fields(uuid,jsonb) from public,anon;
grant execute on function public.set_custom_setup_fields(uuid,jsonb) to authenticated;
drop policy configuration_read on public.custom_space_configuration;
create policy configuration_read on public.custom_space_configuration for select to authenticated using(public.custom_record_access(space_id,false));

-- Configuration changes refresh members' running installations through RLS.
alter publication supabase_realtime add table public.custom_space_configuration;
-- An installed version remains inspectable by that space's managers if withdrawn.
drop policy library_versions_read on public.space_library_versions;
create policy library_versions_read on public.space_library_versions for select to authenticated using(
 status='approved' or submitted_by=auth.uid() or public.can_review_space_library() or exists(
 select 1 from public.space_library_installs i where i.version_id=id and public.has_space_permission(i.space_id,'manage.spaces') and public.has_space_permission(i.space_id,'space.view')));
create index library_installs_version on public.space_library_installs(version_id);
create index library_versions_submitter on public.space_library_versions(submitted_by,submitted_at desc);
create index library_reviews_version on public.space_library_reviews(version_id,created_at desc);

-- Members cannot subscribe to raw draft manifests. A content-free signal makes
-- publishing, withdrawal and unpublishing observable without exposing drafts.
create table public.custom_space_activity(space_id uuid primary key references public.custom_space_installs(space_id) on delete cascade,revision bigint not null default 0);
alter table public.custom_space_activity enable row level security;
revoke all on public.custom_space_activity from public,anon,authenticated;
grant select on public.custom_space_activity to authenticated;
create policy custom_activity_read on public.custom_space_activity for select to authenticated using(public.has_space_permission(space_id,'space.view'));
insert into public.custom_space_activity(space_id) select space_id from public.custom_space_installs;
create function public.notify_custom_space_publication() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or new.status is distinct from old.status or new.published_manifest is distinct from old.published_manifest then
   insert into public.custom_space_activity(space_id) values(new.space_id)
   on conflict(space_id) do update set revision=public.custom_space_activity.revision+1;
 end if;
 return new;
end $$;
revoke all on function public.notify_custom_space_publication() from public,anon,authenticated;
create trigger custom_space_publication_changed after insert or update on public.custom_space_installs for each row execute function public.notify_custom_space_publication();
alter publication supabase_realtime add table public.custom_space_activity;

create or replace function public.rollback_custom_space(p_space uuid,p_version integer) returns public.custom_space_installs
language plpgsql security definer set search_path='' as $$
declare previous_manifest jsonb;
begin
 if auth.uid() is null or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then raise exception 'You cannot restore this space'; end if;
 perform 1 from public.space_library_versions v join public.space_library_installs l on l.version_id=v.id where l.space_id=p_space for share of v;
 perform 1 from public.custom_space_installs where space_id=p_space for update;
 select manifest into previous_manifest from public.custom_space_versions where space_id=p_space and version=p_version;
 if previous_manifest is null then raise exception 'Version unavailable'; end if;
 perform public.save_custom_space_draft(p_space,previous_manifest);
 return public.publish_custom_space(p_space);
end $$;

create function public.list_space_library(p_mode text default 'browse',p_before_at timestamptz default null,p_before_id uuid default null,p_query text default '')
returns setof public.space_library_versions language sql stable security invoker set search_path='' as $$
 select v.* from public.space_library_versions v
 where ((p_mode='browse' and v.status='approved' and not exists(select 1 from public.space_library_versions newer where newer.app_id=v.app_id and newer.status='approved' and newer.version>v.version))
 or (p_mode='mine' and v.submitted_by=auth.uid())
 or (p_mode='review' and public.can_review_space_library() and v.status in('pending','approved')))
 and (p_before_at is null or (v.submitted_at,v.id)<(p_before_at,p_before_id))
 and (trim(coalesce(p_query,''))='' or position(lower(left(trim(p_query),100)) in lower(v.title||' '||v.description))>0)
 order by v.submitted_at desc,v.id desc limit 51;
$$;
revoke all on function public.list_space_library(text,timestamptz,uuid,text) from public,anon;
grant execute on function public.list_space_library(text,timestamptz,uuid,text) to authenticated;
