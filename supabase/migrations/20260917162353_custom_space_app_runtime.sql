-- Published custom spaces can run an isolated app document. Member writes stay
-- inside records owned by the authenticated profile; developer/MCP writes keep
-- their existing manage.spaces boundary.

create index if not exists custom_space_records_space_creator_type_idx
  on public.custom_space_records (space_id, created_by, record_type);

drop policy if exists custom_space_records_insert on public.custom_space_records;
create policy custom_space_records_insert on public.custom_space_records
  for insert to authenticated with check (
    created_by = (select auth.uid())
    and exists (
      select 1
      from public.spaces sp
      join public.custom_space_installs install on install.space_id = sp.id
      where sp.id = custom_space_records.space_id
        and sp.type = 'custom'
        and (
          public.has_server_permission(sp.server_id, 'manage.spaces')
          or (
            install.status = 'published'
            and public.is_server_member(sp.server_id)
            and public.has_space_permission(sp.id, 'space.view')
            and coalesce(install.manifest->'app'->'permissions', '[]'::jsonb)
              ? 'records.write.own'
            and custom_space_records.external_key like
              'member:' || (select auth.uid())::text || ':%'
            and exists (
              select 1
              from jsonb_array_elements(
                coalesce(install.manifest->'recordTypes', '[]'::jsonb)
              ) as manifest_record(value)
              where manifest_record.value->>'name' = custom_space_records.record_type
            )
          )
        )
    )
  );

drop policy if exists custom_space_records_update on public.custom_space_records;
create policy custom_space_records_update on public.custom_space_records
  for update to authenticated
  using (
    exists (
      select 1
      from public.spaces sp
      join public.custom_space_installs install on install.space_id = sp.id
      where sp.id = custom_space_records.space_id
        and (
          public.has_server_permission(sp.server_id, 'manage.spaces')
          or (
            custom_space_records.created_by = (select auth.uid())
            and install.status = 'published'
            and public.is_server_member(sp.server_id)
            and public.has_space_permission(sp.id, 'space.view')
            and coalesce(install.manifest->'app'->'permissions', '[]'::jsonb)
              ? 'records.write.own'
          )
        )
    )
  )
  with check (
    exists (
      select 1
      from public.spaces sp
      join public.custom_space_installs install on install.space_id = sp.id
      where sp.id = custom_space_records.space_id
        and sp.type = 'custom'
        and (
          public.has_server_permission(sp.server_id, 'manage.spaces')
          or (
            custom_space_records.created_by = (select auth.uid())
            and
            install.status = 'published'
            and public.is_server_member(sp.server_id)
            and public.has_space_permission(sp.id, 'space.view')
            and coalesce(install.manifest->'app'->'permissions', '[]'::jsonb)
              ? 'records.write.own'
            and custom_space_records.external_key like
              'member:' || (select auth.uid())::text || ':%'
            and exists (
              select 1
              from jsonb_array_elements(
                coalesce(install.manifest->'recordTypes', '[]'::jsonb)
              ) as manifest_record(value)
              where manifest_record.value->>'name' = custom_space_records.record_type
            )
          )
        )
    )
  );

drop policy if exists custom_space_records_delete on public.custom_space_records;
create policy custom_space_records_delete on public.custom_space_records
  for delete to authenticated using (
    exists (
      select 1
      from public.spaces sp
      join public.custom_space_installs install on install.space_id = sp.id
      where sp.id = custom_space_records.space_id
        and (
          public.has_server_permission(sp.server_id, 'manage.spaces')
          or (
            custom_space_records.created_by = (select auth.uid())
            and install.status = 'published'
            and public.is_server_member(sp.server_id)
            and public.has_space_permission(sp.id, 'space.view')
            and coalesce(install.manifest->'app'->'permissions', '[]'::jsonb)
              ? 'records.write.own'
          )
        )
    )
  );

create or replace function public.upsert_custom_space_member_record(
  p_space uuid,
  p_record_type text,
  p_key text,
  p_data jsonb
)
returns public.custom_space_records
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_record public.custom_space_records;
  v_external_key text;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if length(btrim(p_record_type)) not between 1 and 80 then
    raise exception 'Record type must be between 1 and 80 characters' using errcode = '22023';
  end if;
  if length(btrim(p_key)) not between 1 and 100 then
    raise exception 'Record key must be between 1 and 100 characters' using errcode = '22023';
  end if;
  if jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 100000 then
    raise exception 'Record data must be a JSON object no larger than 100 KB' using errcode = '22023';
  end if;

  v_external_key := 'member:' || (select auth.uid())::text || ':' || btrim(p_key);

  if not exists (
    select 1
    from public.spaces sp
    join public.custom_space_installs install on install.space_id = sp.id
    where sp.id = p_space
      and sp.type = 'custom'
      and coalesce(install.manifest->'app'->'permissions', '[]'::jsonb)
        ? 'records.write.own'
      and exists (
        select 1
        from jsonb_array_elements(
          coalesce(install.manifest->'recordTypes', '[]'::jsonb)
        ) as manifest_record(value)
        where manifest_record.value->>'name' = btrim(p_record_type)
      )
      and (
        public.has_server_permission(sp.server_id, 'manage.spaces')
        or (
          install.status = 'published'
          and public.is_server_member(sp.server_id)
          and public.has_space_permission(sp.id, 'space.view')
        )
      )
  ) then
    raise exception 'This app does not allow member writes for that record type'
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
    v_external_key,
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

revoke all on function public.upsert_custom_space_member_record(uuid, text, text, jsonb)
  from public, anon;
grant execute on function public.upsert_custom_space_member_record(uuid, text, text, jsonb)
  to authenticated;

create or replace function public.delete_custom_space_member_record(
  p_space uuid,
  p_key text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_deleted uuid;
  v_external_key text;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if length(btrim(p_key)) not between 1 and 100 then
    raise exception 'Record key must be between 1 and 100 characters' using errcode = '22023';
  end if;

  v_external_key := 'member:' || (select auth.uid())::text || ':' || btrim(p_key);

  delete from public.custom_space_records record
  where record.space_id = p_space
    and record.created_by = (select auth.uid())
    and record.external_key = v_external_key
  returning record.id into v_deleted;

  return v_deleted;
end;
$$;

revoke all on function public.delete_custom_space_member_record(uuid, text)
  from public, anon;
grant execute on function public.delete_custom_space_member_record(uuid, text)
  to authenticated;
