-- Paid founder affiliation. Entitlements are written by the billing/admin
-- backend only; the client can select an eligible community but cannot grant
-- itself the feature or affiliate a community it does not own.

create table if not exists public.server_entitlements (
  server_id uuid not null references public.servers (id) on delete cascade,
  feature text not null,
  active boolean not null default true,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  primary key (server_id, feature),
  constraint server_entitlements_feature_bounded check (length(feature) between 1 and 80)
);

alter table public.server_entitlements enable row level security;
revoke all on table public.server_entitlements from anon, authenticated;

insert into public.server_entitlements (server_id, feature, active)
select id, 'founder-affiliation', true from public.servers
where id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9'
on conflict (server_id, feature) do update set active = true, expires_at = null;

alter table public.profiles
  add column if not exists affiliate_server_id uuid references public.servers (id) on delete set null;

create index if not exists profiles_affiliate_server_idx
  on public.profiles (affiliate_server_id) where affiliate_server_id is not null;

create or replace function public.validate_profile_affiliation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.affiliate_server_id is null then return new; end if;
  if new.id <> (select auth.uid()) or not exists (
    select 1 from public.servers s
    join public.server_entitlements e on e.server_id = s.id
    where s.id = new.affiliate_server_id and s.owner_id = new.id
      and e.feature = 'founder-affiliation' and e.active
      and (e.expires_at is null or e.expires_at > now())
  ) then
    raise exception 'That community is not eligible for founder affiliation' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_profile_affiliation on public.profiles;
create trigger validate_profile_affiliation
  before insert or update of affiliate_server_id on public.profiles
  for each row execute function public.validate_profile_affiliation();

create or replace function public.set_profile_affiliation(p_server uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_server is not null and not exists (
    select 1 from public.servers s
    join public.server_entitlements e on e.server_id = s.id
    where s.id = p_server and s.owner_id = (select auth.uid())
      and e.feature = 'founder-affiliation' and e.active
      and (e.expires_at is null or e.expires_at > now())
  ) then
    raise exception 'That community is not eligible for founder affiliation' using errcode = '42501';
  end if;
  update public.profiles set affiliate_server_id = p_server, updated_at = now()
  where id = (select auth.uid());
end;
$$;

create or replace function public.eligible_profile_affiliations()
returns table (id uuid, name text, tag text, icon_color text, icon_url text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.tag, s.icon_color, s.icon_url
  from public.servers s join public.server_entitlements e on e.server_id = s.id
  where (select auth.uid()) is not null and s.owner_id = (select auth.uid())
    and e.feature = 'founder-affiliation' and e.active
    and (e.expires_at is null or e.expires_at > now())
  order by s.name;
$$;

create or replace function public.member_affiliations(p_members uuid[])
returns table (member_id uuid, server_id uuid, server_name text, server_tag text, icon_color text, icon_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, s.id, s.name, s.tag, s.icon_color, s.icon_url
  from public.profiles p
  join public.servers s on s.id = p.affiliate_server_id
  join public.server_entitlements e on e.server_id = s.id
  where (select auth.uid()) is not null
    and p.id = any(coalesce(p_members, '{}'::uuid[]))
    and e.feature = 'founder-affiliation' and e.active
    and (e.expires_at is null or e.expires_at > now())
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
