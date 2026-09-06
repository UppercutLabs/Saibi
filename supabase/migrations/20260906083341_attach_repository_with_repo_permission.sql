-- Attaching a repository is governed by repo.link. The spaces table itself is
-- manage.spaces-only, so this narrow function performs just the validated
-- foreign-key update without granting repository managers general space edits.
create or replace function public.attach_repository_to_space(
  p_space uuid,
  p_repository uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_server uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select sp.server_id into v_server
  from public.spaces sp
  join public.repositories r on r.id = p_repository and r.server_id = sp.server_id
  where sp.id = p_space;

  if v_server is null or not public.has_server_permission(v_server, 'repo.link') then
    raise exception 'Repository and space must belong to a community where you can link repositories'
      using errcode = '42501';
  end if;

  update public.spaces set repository_id = p_repository where id = p_space;
end;
$$;

revoke all on function public.attach_repository_to_space(uuid, uuid) from public, anon;
grant execute on function public.attach_repository_to_space(uuid, uuid) to authenticated;
