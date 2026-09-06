-- A paid community may let specific roles carry its affiliation badge. The
-- member still chooses whether to show it, and only an owner may opt a role in.
alter table public.roles
  add column if not exists allow_affiliation boolean not null default false;

create or replace function public.can_use_server_affiliation(p_server uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.servers s
    join public.server_entitlements e on e.server_id = s.id
    where s.id = p_server
      and e.feature = 'founder-affiliation'
      and e.active
      and (e.expires_at is null or e.expires_at > now())
      and (
        s.owner_id = p_user
        or exists (
          select 1
          from public.memberships m
          join public.roles r on r.server_id = m.server_id and r.allow_affiliation
          left join public.member_roles mr
            on mr.role_id = r.id and mr.server_id = m.server_id and mr.user_id = m.user_id
          where m.server_id = s.id
            and m.user_id = p_user
            and (
              mr.user_id is not null
              or (r.reputation_threshold is not null and m.reputation >= r.reputation_threshold)
            )
        )
      )
  );
$$;

revoke all on function public.can_use_server_affiliation(uuid, uuid) from public, anon, authenticated;

create or replace function public.guard_role_affiliation_setting()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if TG_OP = 'INSERT' then
    if not new.allow_affiliation then return new; end if;
  elsif new.allow_affiliation is not distinct from old.allow_affiliation then
    return new;
  end if;

  if not exists (
      select 1 from public.servers s
      where s.id = new.server_id and s.owner_id = (select auth.uid())
    )
  then
    raise exception 'Only the server owner can change affiliation access' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_role_affiliation_setting() from public, anon, authenticated;

drop trigger if exists guard_role_affiliation_setting on public.roles;
create trigger guard_role_affiliation_setting
  before insert or update of allow_affiliation on public.roles
  for each row execute function public.guard_role_affiliation_setting();

create or replace function public.validate_profile_affiliation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.affiliate_server_id is null then return new; end if;
  if new.id <> (select auth.uid())
    or not public.can_use_server_affiliation(new.affiliate_server_id, new.id)
  then
    raise exception 'That community is not eligible for affiliation' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.set_profile_affiliation(p_server uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_server is not null
    and not public.can_use_server_affiliation(p_server, (select auth.uid()))
  then
    raise exception 'That community is not eligible for affiliation' using errcode = '42501';
  end if;
  update public.profiles set affiliate_server_id = p_server, updated_at = now()
  where id = (select auth.uid());
end;
$$;

create or replace function public.eligible_profile_affiliations()
returns table (id uuid, name text, tag text, icon_color text, icon_url text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.tag, s.icon_color, s.icon_url
  from public.servers s
  where (select auth.uid()) is not null
    and public.can_use_server_affiliation(s.id, (select auth.uid()))
  order by s.name;
$$;

create or replace function public.member_affiliations(p_members uuid[])
returns table (member_id uuid, server_id uuid, server_name text, server_tag text, icon_color text, icon_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, s.id, s.name, s.tag, s.icon_color, s.icon_url
  from public.profiles p
  join public.servers s on s.id = p.affiliate_server_id
  where (select auth.uid()) is not null
    and p.id = any(coalesce(p_members, '{}'::uuid[]))
    and public.can_use_server_affiliation(s.id, p.id)
    and (
      p.id = (select auth.uid())
      or exists (
        select 1 from public.memberships mine
        join public.memberships theirs on theirs.server_id = mine.server_id
        where mine.user_id = (select auth.uid()) and theirs.user_id = p.id
      )
      or exists (
        select 1 from public.conversation_members mine
        join public.conversation_members theirs on theirs.conversation_id = mine.conversation_id
        where mine.user_id = (select auth.uid()) and theirs.user_id = p.id
      )
    );
$$;

revoke all on function public.set_profile_affiliation(uuid) from public, anon;
revoke all on function public.eligible_profile_affiliations() from public, anon;
revoke all on function public.member_affiliations(uuid[]) from public, anon;
grant execute on function public.set_profile_affiliation(uuid) to authenticated;
grant execute on function public.eligible_profile_affiliations() to authenticated;
grant execute on function public.member_affiliations(uuid[]) to authenticated;

-- The previous partial unique index could not be inferred by an ON CONFLICT
-- target without repeating its predicate. A regular unique index still permits
-- multiple null GitHub ids and makes repository upserts work for public and
-- private repositories alike.
drop index if exists public.repositories_server_github_idx;
create unique index repositories_server_github_idx
  on public.repositories (server_id, github_id);
