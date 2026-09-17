-- Keep agent writes atomic and derive authorship from the authenticated
-- database session. The MCP gateway never gets to nominate a different user.
create or replace function public.upsert_custom_space_record(
  p_space uuid,
  p_record_type text,
  p_external_key text,
  p_data jsonb
)
returns public.custom_space_records
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_record public.custom_space_records;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if length(btrim(p_record_type)) not between 1 and 80 then
    raise exception 'Record type must be between 1 and 80 characters' using errcode = '22023';
  end if;
  if length(btrim(p_external_key)) not between 1 and 200 then
    raise exception 'External key must be between 1 and 200 characters' using errcode = '22023';
  end if;
  if jsonb_typeof(p_data) <> 'object' then
    raise exception 'Record data must be a JSON object' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.spaces sp
    join public.custom_space_installs install on install.space_id = sp.id
    where sp.id = p_space
      and sp.type = 'custom'
      and public.has_server_permission(sp.server_id, 'manage.spaces')
      and install.manifest->'capabilities' ? 'records.write'
      and exists (
        select 1
        from jsonb_array_elements(coalesce(install.manifest->'recordTypes', '[]'::jsonb)) record_type
        where record_type->>'name' = btrim(p_record_type)
      )
  ) then
    raise exception 'This custom space does not allow that record type or write operation'
      using errcode = '42501';
  end if;

  insert into public.custom_space_records (
    space_id,
    record_type,
    external_key,
    data,
    created_by
  ) values (
    p_space,
    btrim(p_record_type),
    btrim(p_external_key),
    p_data,
    (select auth.uid())
  )
  on conflict (space_id, external_key) where external_key is not null
  do update set
    record_type = excluded.record_type,
    data = excluded.data,
    updated_at = now()
  returning * into v_record;

  return v_record;
end;
$$;

revoke all on function public.upsert_custom_space_record(uuid, text, text, jsonb) from public;
grant execute on function public.upsert_custom_space_record(uuid, text, text, jsonb) to authenticated;

-- Publishing is explicit. Updating a manifest puts it back into draft; this
-- function is the review boundary that increments the visible version.
create or replace function public.publish_custom_space(p_space uuid)
returns public.custom_space_installs
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_install public.custom_space_installs;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  update public.custom_space_installs install
  set status = 'published',
      published_version = install.published_version + 1,
      updated_at = now()
  where install.space_id = p_space
    and exists (
      select 1
      from public.spaces sp
      where sp.id = install.space_id
        and sp.type = 'custom'
        and public.has_server_permission(sp.server_id, 'manage.spaces')
    )
  returning * into v_install;

  if not found then
    raise exception 'Custom space not found or you cannot publish it' using errcode = '42501';
  end if;
  return v_install;
end;
$$;

revoke all on function public.publish_custom_space(uuid) from public;
grant execute on function public.publish_custom_space(uuid) to authenticated;

-- Manifests and records are low-volume control-plane/content events. RLS still
-- filters every subscriber to spaces they can view.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['custom_space_installs', 'custom_space_records']
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;
