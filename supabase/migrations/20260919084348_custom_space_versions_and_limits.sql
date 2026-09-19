alter table public.custom_space_installs add column published_manifest jsonb;
update public.custom_space_installs set published_manifest=manifest where status='published';
create table public.custom_space_versions(
  space_id uuid not null references public.custom_space_installs(space_id) on delete cascade,
  version integer not null,manifest jsonb not null,created_by uuid references public.profiles(id) on delete set null,created_at timestamptz not null default now(),
  primary key(space_id,version)
);
alter table public.custom_space_versions enable row level security;
revoke all on public.custom_space_versions from public,anon,authenticated;
grant select on public.custom_space_versions to authenticated;
create policy manage_versions on public.custom_space_versions for select to authenticated using(
  public.has_space_permission(space_id,'space.view') and public.has_space_permission(space_id,'manage.spaces'));
insert into public.custom_space_versions(space_id,version,manifest,created_by)
select space_id,published_version,manifest,created_by from public.custom_space_installs where status='published';
-- Raw draft manifests are only visible to authorised managers. Members use the
-- redacted accessor below, which returns the last explicitly published manifest.
drop policy custom_space_installs_read on public.custom_space_installs;
create policy custom_space_installs_read on public.custom_space_installs for select to authenticated
using(public.has_space_permission(space_id,'space.view') and public.has_space_permission(space_id,'manage.spaces'));
revoke update,insert,delete on public.custom_space_installs from authenticated;
grant update(agent_instructions) on public.custom_space_installs to authenticated;
create function public.get_custom_space_install(p_space uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare i public.custom_space_installs; result jsonb;
begin
  if auth.uid() is null or not public.has_space_permission(p_space,'space.view') then raise exception 'Space unavailable'; end if;
  select * into i from public.custom_space_installs where space_id=p_space;
  if i.space_id is null then raise exception 'Custom space unavailable'; end if;
  result=to_jsonb(i);
  if not public.has_space_permission(p_space,'manage.spaces') then
    result=result||jsonb_build_object('agent_instructions','','manifest',case when i.status='published' then i.published_manifest else '{}'::jsonb end,'published_manifest',case when i.status='published' then i.published_manifest else null end);
  end if;
  return result;
end $$;
create function public.save_custom_space_draft(p_space uuid,p_manifest jsonb) returns public.custom_space_installs
language plpgsql security definer set search_path='' as $$
declare i public.custom_space_installs;
begin
  if auth.uid() is null or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then raise exception 'Managing this space requires permission'; end if;
  if jsonb_typeof(p_manifest) is distinct from 'object' or octet_length(p_manifest::text)>600000
    or coalesce(p_manifest->>'schemaVersion','') not in('1','2')
    or jsonb_typeof(p_manifest->'recordTypes') is distinct from 'array' or jsonb_array_length(p_manifest->'recordTypes')>20 then raise exception 'Invalid app manifest'; end if;
  if p_manifest->>'schemaVersion'='2' and (
    coalesce(p_manifest->'app'->>'kind','')<>'sandboxed-app' or coalesce(p_manifest->'app'->>'bridgeVersion','')<>'1'
    or length(coalesce(p_manifest->'app'->>'document','')) not between 1 and 500000
    or jsonb_typeof(p_manifest->'app'->'permissions') is distinct from 'array'
    or exists(select 1 from jsonb_array_elements_text(p_manifest->'app'->'permissions') permission where permission not in('records.read','records.write.own','viewer.read','toast.show'))
  ) then raise exception 'This app requests an unsupported capability. Direct network access is not available.'; end if;
  update public.custom_space_installs set manifest=p_manifest,updated_at=clock_timestamp() where space_id=p_space returning * into i;
  if i.space_id is null then raise exception 'Custom space unavailable'; end if;
  return i;
end $$;
create or replace function public.publish_custom_space(p_space uuid) returns public.custom_space_installs
language plpgsql security definer set search_path='' as $$
declare i public.custom_space_installs;
begin
  if auth.uid() is null or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then raise exception 'You cannot publish this space'; end if;
  select * into i from public.custom_space_installs where space_id=p_space for update;
  if i.space_id is null then raise exception 'Custom space unavailable'; end if;
  if i.status='published' and i.manifest=i.published_manifest then return i; end if;
  update public.custom_space_installs set published_manifest=manifest,status='published',published_version=published_version+1,updated_at=clock_timestamp() where space_id=p_space returning * into i;
  insert into public.custom_space_versions(space_id,version,manifest,created_by) values(p_space,i.published_version,i.published_manifest,auth.uid());
  delete from public.custom_space_versions where space_id=p_space and version<=i.published_version-50;
  return i;
end $$;
create function public.rollback_custom_space(p_space uuid,p_version integer) returns public.custom_space_installs
language plpgsql security definer set search_path='' as $$
declare previous_manifest jsonb;
begin
  if auth.uid() is null or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then raise exception 'You cannot restore this space'; end if;
  perform 1 from public.custom_space_installs where space_id=p_space for update;
  select manifest into previous_manifest from public.custom_space_versions where space_id=p_space and version=p_version;
  if previous_manifest is null then raise exception 'Version unavailable'; end if;
  perform public.save_custom_space_draft(p_space,previous_manifest);
  return public.publish_custom_space(p_space);
end $$;
create or replace function public.unpublish_custom_space(p_space uuid) returns public.custom_space_installs
language plpgsql security definer set search_path='' as $$
declare i public.custom_space_installs;
begin
  if auth.uid() is null or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then raise exception 'You cannot unpublish this space'; end if;
  update public.custom_space_installs set status='unpublished',updated_at=clock_timestamp() where space_id=p_space returning * into i;
  if i.space_id is null then raise exception 'Custom space unavailable'; end if;
  return i;
end $$;
revoke all on function public.get_custom_space_install(uuid),public.save_custom_space_draft(uuid,jsonb),public.publish_custom_space(uuid),public.rollback_custom_space(uuid,integer),public.unpublish_custom_space(uuid) from public,anon;
grant execute on function public.get_custom_space_install(uuid),public.save_custom_space_draft(uuid,jsonb),public.publish_custom_space(uuid),public.rollback_custom_space(uuid,integer),public.unpublish_custom_space(uuid) to authenticated;
-- Checks are centralised on writes so direct REST and MCP cannot bypass quotas.
create function public.guard_custom_record() returns trigger language plpgsql security definer set search_path='' as $$
declare i public.custom_space_installs; app_manifest jsonb; manager boolean; used_bytes bigint;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if not public.has_space_permission(new.space_id,'space.view') then raise exception 'Space unavailable'; end if;
  select * into i from public.custom_space_installs where space_id=new.space_id for update;
  manager=public.has_space_permission(new.space_id,'manage.spaces');
  app_manifest=case when manager then i.manifest else i.published_manifest end;
  if i.space_id is null or (not manager and (i.status<>'published' or not coalesce(app_manifest->'app'->'permissions','[]') ? 'records.write.own')) then raise exception 'App writes unavailable'; end if;
  if tg_op='UPDATE' and (new.id<>old.id or new.space_id<>old.space_id or new.created_by is distinct from old.created_by or new.external_key is distinct from old.external_key) then raise exception 'Record identity is immutable'; end if;
  if new.created_by is distinct from auth.uid() and tg_op='INSERT' then raise exception 'Record author must be you'; end if;
  if not manager and (new.created_by is distinct from auth.uid() or new.external_key not like 'member:'||auth.uid()||':%') then raise exception 'Members can edit their own records'; end if;
  if not exists(select 1 from jsonb_array_elements(app_manifest->'recordTypes') t where t->>'name'=new.record_type) then raise exception 'Unknown record type'; end if;
  if octet_length(new.data::text)>100000 then raise exception 'Record exceeds 100 KB'; end if;
  if tg_op='INSERT' and not exists(select 1 from public.custom_space_records r where r.space_id=new.space_id and r.external_key=new.external_key) then
    if (select count(*) from public.custom_space_records where space_id=new.space_id)>=1000 then raise exception 'Space has reached its 1,000 record limit'; end if;
    if not manager and (select count(*) from public.custom_space_records where space_id=new.space_id and created_by=auth.uid())>=100 then raise exception 'You have reached the 100 record limit'; end if;
  end if;
  select coalesce(sum(octet_length(data::text)),0) into used_bytes from public.custom_space_records where space_id=new.space_id and id<>new.id and external_key is distinct from new.external_key;
  if used_bytes+octet_length(new.data::text)>5000000 then raise exception 'Space has reached its 5 MB data limit'; end if;
  new.updated_at=clock_timestamp();return new;
end $$;
revoke all on function public.guard_custom_record() from public,anon,authenticated;
create trigger custom_record_bounds before insert or update on public.custom_space_records for each row execute function public.guard_custom_record();
-- Definer access helpers keep draft tables private without recursive policies.
create function public.custom_record_access(p_space uuid,p_write boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.has_space_permission(p_space,'space.view') and exists(
  select 1 from public.custom_space_installs i where i.space_id=p_space and
  (public.has_space_permission(p_space,'manage.spaces') or (i.status='published' and (not p_write or coalesce(i.published_manifest->'app'->'permissions','[]') ? 'records.write.own'))));
$$;
revoke all on function public.custom_record_access(uuid,boolean) from public,anon;
grant execute on function public.custom_record_access(uuid,boolean) to authenticated;
drop policy custom_space_records_read on public.custom_space_records;
drop policy custom_space_records_insert on public.custom_space_records;
drop policy custom_space_records_update on public.custom_space_records;
drop policy custom_space_records_delete on public.custom_space_records;
create policy custom_records_read on public.custom_space_records for select to authenticated using(public.custom_record_access(space_id,false));
create policy custom_records_insert on public.custom_space_records for insert to authenticated with check(public.custom_record_access(space_id,true) and created_by=auth.uid());
create policy custom_records_update on public.custom_space_records for update to authenticated using(public.custom_record_access(space_id,true) and (created_by=auth.uid() or public.has_space_permission(space_id,'manage.spaces'))) with check(public.custom_record_access(space_id,true));
create policy custom_records_delete on public.custom_space_records for delete to authenticated using(public.custom_record_access(space_id,true) and (created_by=auth.uid() or public.has_space_permission(space_id,'manage.spaces')));
create or replace function public.upsert_custom_space_member_record(p_space uuid,p_record_type text,p_key text,p_data jsonb) returns public.custom_space_records
language plpgsql security invoker set search_path='' as $$
declare r public.custom_space_records;
begin
 if auth.uid() is null or length(trim(coalesce(p_key,''))) not between 1 and 100 then raise exception 'A member record needs a key'; end if;
 insert into public.custom_space_records(space_id,record_type,external_key,data,created_by) values(p_space,p_record_type,'member:'||auth.uid()||':'||trim(p_key),p_data,auth.uid())
 on conflict(space_id,external_key) where external_key is not null do update set data=excluded.data,record_type=excluded.record_type returning * into r;
 return r;
end $$;
