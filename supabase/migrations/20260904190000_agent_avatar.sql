-- A face for the agent, and a storage policy that matches who may set it.

alter table public.server_agents
  add column if not exists avatar_url text;

/* ------------------------------------------------------------- storage */

-- The bucket policy let only a server's *owner* write under `servers/<id>/`,
-- while the interface gates branding on manage.branding and the agent on
-- manage.agent. A member holding either could open the editor, choose a file,
-- and be refused by storage. The permission functions are the same ones every
-- other policy uses, so this brings the bucket in line with the rest.
create or replace function public.may_write_server_asset(p_path text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select case
    when (storage.foldername(p_path))[1] = 'avatars'
      then (storage.foldername(p_path))[2] = (auth.uid())::text
    when (storage.foldername(p_path))[1] = 'servers'
      then exists (
        select 1 from public.servers s
        where s.id::text = (storage.foldername(p_path))[2]
          and (
            public.has_server_permission(s.id, 'manage.branding')
            or public.has_server_permission(s.id, 'manage.agent')
          )
      )
    else false
  end;
$$;

drop policy if exists public_assets_insert on storage.objects;
create policy public_assets_insert on storage.objects
for insert to authenticated
with check (bucket_id = 'public-assets' and public.may_write_server_asset(name));

drop policy if exists public_assets_update on storage.objects;
create policy public_assets_update on storage.objects
for update to authenticated
using (bucket_id = 'public-assets' and public.may_write_server_asset(name))
with check (bucket_id = 'public-assets' and public.may_write_server_asset(name));

drop policy if exists public_assets_delete on storage.objects;
create policy public_assets_delete on storage.objects
for delete to authenticated
using (bucket_id = 'public-assets' and public.may_write_server_asset(name));
