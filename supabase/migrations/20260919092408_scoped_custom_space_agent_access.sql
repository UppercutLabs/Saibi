-- OAuth identity consent is not permission to every server a user manages.
create table public.custom_space_agent_grants(
 user_id uuid not null references public.profiles(id) on delete cascade,
 client_id uuid not null,space_id uuid not null references public.custom_space_installs(space_id) on delete cascade,
 client_name text not null,created_at timestamptz not null default now(),revoked_at timestamptz,
 primary key(user_id,client_id,space_id)
);
create index custom_agent_grants_space on public.custom_space_agent_grants(space_id);
alter table public.custom_space_agent_grants enable row level security;
revoke all on public.custom_space_agent_grants from public,anon,authenticated;
grant select on public.custom_space_agent_grants to authenticated;
create policy custom_agent_grants_read on public.custom_space_agent_grants for select to authenticated using(
 user_id=auth.uid() or (public.has_space_permission(space_id,'space.view') and public.has_space_permission(space_id,'manage.spaces')));

create function public.grant_custom_space_agent(p_client uuid,p_space uuid) returns void
language plpgsql security definer set search_path='' as $$
declare client_name text;
begin
 if auth.uid() is null or nullif(auth.jwt()->>'client_id','') is not null then raise exception 'Authorize agents from your own Saibi account'; end if;
 if not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') or not exists(select 1 from public.custom_space_installs where space_id=p_space) then raise exception 'Choose a Custom Space you manage'; end if;
 select left(c.client_name,100) into client_name from auth.oauth_clients c where c.id=p_client and c.deleted_at is null;
 if client_name is null then raise exception 'OAuth client unavailable'; end if;
 insert into public.custom_space_agent_grants(user_id,client_id,space_id,client_name) values(auth.uid(),p_client,p_space,client_name)
 on conflict(user_id,client_id,space_id) do update set revoked_at=null,client_name=excluded.client_name,created_at=now();
end $$;
create function public.revoke_custom_space_agent(p_client uuid,p_space uuid,p_user uuid default null) returns void
language plpgsql security definer set search_path='' as $$
declare target uuid=coalesce(p_user,auth.uid());
begin
 if auth.uid() is null or nullif(auth.jwt()->>'client_id','') is not null then raise exception 'Revoke agents from your own Saibi account'; end if;
 if target<>auth.uid() and not (public.has_space_permission(p_space,'space.view') and public.has_space_permission(p_space,'manage.spaces')) then raise exception 'You cannot revoke this connection'; end if;
 update public.custom_space_agent_grants set revoked_at=clock_timestamp() where user_id=target and client_id=p_client and space_id=p_space;
end $$;
create function public.managed_custom_spaces() returns table(id uuid,server_id uuid,name text,server_name text)
language sql stable security invoker set search_path='' as $$
 select sp.id,sp.server_id,sp.name,s.name from public.spaces sp join public.servers s on s.id=sp.server_id
 where sp.type='custom' and public.has_space_permission(sp.id,'space.view') and public.has_space_permission(sp.id,'manage.spaces')
 order by s.name,sp.name limit 250;
$$;
revoke all on function public.grant_custom_space_agent(uuid,uuid),public.revoke_custom_space_agent(uuid,uuid,uuid),public.managed_custom_spaces() from public,anon;
grant execute on function public.grant_custom_space_agent(uuid,uuid),public.revoke_custom_space_agent(uuid,uuid,uuid),public.managed_custom_spaces() to authenticated;

-- All MCP operations enter one checked gateway. It never accepts a user ID,
-- SQL fragment, dynamic table, unrestricted function or service credential.
create function public.mcp_space_call(p_server uuid,p_space uuid,p_tool text,p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare client uuid=nullif(auth.jwt()->>'client_id','')::uuid; session uuid=nullif(auth.jwt()->>'session_id','')::uuid; result jsonb;
begin
 if auth.uid() is null or client is null or session is null or not exists(
   select 1 from auth.sessions s where s.id=session and s.user_id=auth.uid() and s.oauth_client_id=client and (s.not_after is null or s.not_after>now())
 ) then raise exception 'Agent session expired or revoked. Reconnect your agent.' using errcode='42501'; end if;
 if not exists(select 1 from public.custom_space_agent_grants g where g.user_id=auth.uid() and g.client_id=client and g.space_id=p_space and g.revoked_at is null)
 or not exists(select 1 from public.spaces where id=p_space and server_id=p_server and type='custom')
 or not public.has_space_permission(p_space,'space.view') or not public.has_space_permission(p_space,'manage.spaces') then
   raise exception 'This agent is not authorized for that space. Grant access in its Developer tools.' using errcode='42501';
 end if;
 if jsonb_typeof(p_args) is distinct from 'object' or octet_length(p_args::text)>700000 then raise exception 'Invalid tool arguments'; end if;
 case p_tool
 when 'context' then
   select jsonb_build_object('authenticated_user_id',auth.uid(),'server_id',s.id,'server_name',s.name,'space_id',sp.id,'space_name',sp.name,'topic',sp.topic,'install',public.get_custom_space_install(p_space),'docs_url','https://saibi.pages.dev/docs#spaces-library') into result
   from public.spaces sp join public.servers s on s.id=sp.server_id where sp.id=p_space;
 when 'manifest' then
   result=public.get_custom_space_install(p_space)||jsonb_build_object('setup_fields',coalesce((select schema from public.custom_space_configuration where space_id=p_space),'[]'::jsonb));
 when 'save-draft' then result=to_jsonb(public.save_custom_space_draft(p_space,p_args->'manifest'));
 when 'setup-fields' then perform public.set_custom_setup_fields(p_space,p_args->'fields');result=jsonb_build_object('saved',true);
 when 'records' then
   select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into result from (
     select id,record_type,external_key,data,created_at,updated_at from public.custom_space_records where space_id=p_space
     and (p_args->>'record_type' is null or record_type=p_args->>'record_type') order by created_at desc,id desc limit least(greatest(coalesce((p_args->>'limit')::integer,50),1),100)
   ) r;
 when 'upsert-record' then result=to_jsonb(public.upsert_custom_space_record(p_space,p_args->>'record_type',p_args->>'external_key',p_args->'data'));
 when 'delete-record' then delete from public.custom_space_records where space_id=p_space and id=(p_args->>'id')::uuid;result=jsonb_build_object('deleted',p_args->>'id');
 when 'publish' then result=to_jsonb(public.publish_custom_space(p_space));
 when 'unpublish' then result=to_jsonb(public.unpublish_custom_space(p_space));
 else raise exception 'Unsupported agent tool';
 end case;
 return result;
end $$;
revoke all on function public.mcp_space_call(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.mcp_space_call(uuid,uuid,text,jsonb) to authenticated;

-- PostgREST also exposes definer RPCs; deny third-party tokens outside the
-- gateway. RLS below separately covers Storage and Realtime (no pre-request).
create function public.check_api_client() returns void language plpgsql stable security invoker set search_path='' as $$
begin
 if nullif(auth.jwt()->>'client_id','') is not null and coalesce(trim(leading '/' from current_setting('request.path',true)),'')<>'rpc/mcp_space_call' then
  raise exception 'OAuth clients can only use the authorized Custom Space gateway' using errcode='42501';
 end if;
end $$;
revoke all on function public.check_api_client() from public;
grant execute on function public.check_api_client() to anon,authenticated,service_role;
do $$ declare t record; prior text; begin
 for t in select schemaname,tablename from pg_tables where schemaname='public' or (schemaname='storage' and tablename='objects') loop
   execute format('create policy first_party_api on %I.%I as restrictive for all to authenticated using ((select nullif(auth.jwt()->>''client_id'','''')) is null) with check ((select nullif(auth.jwt()->>''client_id'','''')) is null)',t.schemaname,t.tablename);
 end loop;
 if exists(select 1 from pg_roles where rolname='authenticator') then
   select substring(setting from length('pgrst.db_pre_request=')+1) into prior from pg_roles r cross join lateral unnest(r.rolconfig) setting where r.rolname='authenticator' and setting like 'pgrst.db_pre_request=%';
   if coalesce(prior,'') not in('','public.check_api_client') then raise exception 'Existing API request guard must be composed before migration: %',prior; end if;
   execute 'alter role authenticator set pgrst.db_pre_request = ''public.check_api_client''';
 end if;
end $$;
notify pgrst, 'reload config';
