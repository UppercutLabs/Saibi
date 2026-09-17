-- Custom spaces have one public visibility boundary. Anything not live is
-- explicitly unpublished and renders the construction state in Saibi.
update public.custom_space_installs
set status = 'unpublished',
    updated_at = now()
where status <> 'published';

alter table public.custom_space_installs
  drop constraint if exists custom_space_installs_status_check;

alter table public.custom_space_installs
  alter column status set default 'unpublished';

alter table public.custom_space_installs
  add constraint custom_space_installs_status_check
  check (status in ('unpublished', 'published'));

-- Taking a space offline is reversible and does not discard its manifest,
-- records or last published version. The caller must manage the community.
create or replace function public.unpublish_custom_space(p_space uuid)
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
  set status = 'unpublished',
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
    raise exception 'Custom space not found or you cannot unpublish it' using errcode = '42501';
  end if;

  return v_install;
end;
$$;

revoke all on function public.unpublish_custom_space(uuid) from public, anon;
grant execute on function public.unpublish_custom_space(uuid) to authenticated;
