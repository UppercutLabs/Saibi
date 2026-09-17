-- Custom spaces are declarative installations, not executable third-party
-- bundles. Supabase remains the source of truth; an authenticated MCP gateway
-- may call the same API on a developer's behalf.

alter table public.spaces drop constraint if exists spaces_type_check;
alter table public.spaces add constraint spaces_type_check check (
  type in (
    'chat', 'forum', 'knowledge', 'repository', 'project', 'event', 'chapter',
    'audio', 'video', 'admin', 'home', 'updates', 'custom'
  )
);

create table if not exists public.custom_space_installs (
  space_id uuid primary key references public.spaces (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  status text not null default 'draft',
  manifest jsonb not null default '{
    "schemaVersion": 1,
    "display": {
      "layout": "cards",
      "titleField": "title",
      "summaryField": "summary",
      "statusField": "status"
    },
    "recordTypes": [
      {
        "name": "item",
        "label": "Item",
        "fields": [
          {"name": "title", "type": "text", "required": true},
          {"name": "summary", "type": "textarea"},
          {"name": "status", "type": "text"}
        ]
      }
    ],
    "capabilities": ["records.read", "records.write"]
  }'::jsonb,
  agent_instructions text not null default '',
  published_version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_space_installs_status_check
    check (status in ('draft', 'published', 'suspended')),
  constraint custom_space_installs_manifest_object_check
    check (jsonb_typeof(manifest) = 'object'),
  constraint custom_space_installs_version_check
    check (published_version >= 0),
  constraint custom_space_installs_instructions_bounded
    check (length(agent_instructions) <= 10000)
);

create table if not exists public.custom_space_records (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.custom_space_installs (space_id) on delete cascade,
  record_type text not null default 'item',
  external_key text,
  data jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_space_records_type_not_blank check (length(btrim(record_type)) between 1 and 80),
  constraint custom_space_records_external_key_bounded
    check (external_key is null or length(external_key) between 1 and 200),
  constraint custom_space_records_data_object_check check (jsonb_typeof(data) = 'object')
);

create index if not exists custom_space_records_space_created_idx
  on public.custom_space_records (space_id, created_at desc);
create index if not exists custom_space_records_space_type_idx
  on public.custom_space_records (space_id, record_type);
create unique index if not exists custom_space_records_external_key_unique
  on public.custom_space_records (space_id, external_key)
  where external_key is not null;

alter table public.custom_space_installs enable row level security;
alter table public.custom_space_records enable row level security;

revoke all on table public.custom_space_installs from anon, authenticated;
revoke all on table public.custom_space_records from anon, authenticated;
grant select, insert, update, delete on table public.custom_space_installs to authenticated;
grant select, insert, update, delete on table public.custom_space_records to authenticated;

create policy custom_space_installs_read on public.custom_space_installs
  for select to authenticated using (
    exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_installs.space_id
        and sp.type = 'custom'
        and public.is_server_member(sp.server_id)
        and public.has_space_permission(sp.id, 'space.view')
    )
  );

create policy custom_space_installs_insert on public.custom_space_installs
  for insert to authenticated with check (
    created_by = (select auth.uid())
    and exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_installs.space_id
        and sp.type = 'custom'
        and public.has_server_permission(sp.server_id, 'manage.spaces')
    )
  );

create policy custom_space_installs_update on public.custom_space_installs
  for update to authenticated
  using (
    exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_installs.space_id
        and public.has_server_permission(sp.server_id, 'manage.spaces')
    )
  )
  with check (
    exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_installs.space_id
        and sp.type = 'custom'
        and public.has_server_permission(sp.server_id, 'manage.spaces')
    )
  );

create policy custom_space_installs_delete on public.custom_space_installs
  for delete to authenticated using (
    exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_installs.space_id
        and public.has_server_permission(sp.server_id, 'manage.spaces')
    )
  );

create policy custom_space_records_read on public.custom_space_records
  for select to authenticated using (
    exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_records.space_id
        and public.is_server_member(sp.server_id)
        and public.has_space_permission(sp.id, 'space.view')
    )
  );

create policy custom_space_records_insert on public.custom_space_records
  for insert to authenticated with check (
    created_by = (select auth.uid())
    and exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_records.space_id
        and sp.type = 'custom'
        and public.has_server_permission(sp.server_id, 'manage.spaces')
    )
  );

create policy custom_space_records_update on public.custom_space_records
  for update to authenticated
  using (
    exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_records.space_id
        and public.has_server_permission(sp.server_id, 'manage.spaces')
    )
  )
  with check (
    exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_records.space_id
        and sp.type = 'custom'
        and public.has_server_permission(sp.server_id, 'manage.spaces')
    )
  );

create policy custom_space_records_delete on public.custom_space_records
  for delete to authenticated using (
    exists (
      select 1
      from public.spaces sp
      where sp.id = custom_space_records.space_id
        and public.has_server_permission(sp.server_id, 'manage.spaces')
    )
  );

-- Creating the space and its install atomically prevents an empty custom shell
-- if either write fails. The category must belong to the same server.
create or replace function public.create_custom_space(
  p_server uuid,
  p_category uuid,
  p_name text,
  p_topic text default '',
  p_position integer default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in';
  end if;
  if not public.has_server_permission(p_server, 'manage.spaces') then
    raise exception 'You do not have permission to create spaces' using errcode = '42501';
  end if;
  if length(btrim(p_name)) = 0 then
    raise exception 'A space needs a name';
  end if;
  if p_category is not null and not exists (
    select 1 from public.server_categories c
    where c.id = p_category and c.server_id = p_server
  ) then
    raise exception 'Category does not belong to this server' using errcode = '23514';
  end if;

  insert into public.spaces (server_id, category_id, type, name, topic, position)
  values (p_server, p_category, 'custom', btrim(p_name), coalesce(p_topic, ''), p_position)
  returning id into v_space;

  insert into public.custom_space_installs (space_id, created_by)
  values (v_space, (select auth.uid()))
  on conflict (space_id) do nothing;

  return v_space;
end;
$$;

revoke all on function public.create_custom_space(uuid, uuid, text, text, integer) from public;
grant execute on function public.create_custom_space(uuid, uuid, text, text, integer) to authenticated;

-- Existing rows converted to custom through the editor receive a default
-- install. The owner/manager performing the conversion is recorded when known.
create or replace function public.ensure_custom_space_install()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.type = 'custom' then
    insert into public.custom_space_installs (space_id, created_by)
    values (new.id, (select auth.uid()))
    on conflict (space_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_space_became_custom on public.spaces;
create trigger on_space_became_custom
  after insert or update of type on public.spaces
  for each row execute function public.ensure_custom_space_install();
