-- Private launch-interest records. Browser roles cannot read or write either
-- table; the public waitlist Edge Function validates submissions and writes
-- with the service role.

create table public.launch_waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  source text not null default 'landing-page',
  utm_source text,
  utm_medium text,
  utm_campaign text,
  referrer text,
  consented_at timestamptz not null default now(),
  provider text,
  provider_status text not null default 'stored'
    check (provider_status in ('stored', 'submitted', 'provider-error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint launch_waitlist_email_normalized check (
    email = lower(btrim(email))
    and char_length(email) between 3 and 254
  ),
  constraint launch_waitlist_source_length check (char_length(source) between 1 and 80)
);

create index launch_waitlist_created_at_idx
  on public.launch_waitlist (created_at desc);

create index launch_waitlist_provider_status_idx
  on public.launch_waitlist (provider_status, created_at desc);

create table public.launch_waitlist_attempts (
  id bigint generated always as identity primary key,
  fingerprint text not null,
  created_at timestamptz not null default now(),
  constraint launch_waitlist_fingerprint_length check (char_length(fingerprint) = 64)
);

create index launch_waitlist_attempts_recent_idx
  on public.launch_waitlist_attempts (fingerprint, created_at desc);

alter table public.launch_waitlist enable row level security;
alter table public.launch_waitlist_attempts enable row level security;

revoke all on table public.launch_waitlist from public, anon, authenticated;
revoke all on table public.launch_waitlist_attempts from public, anon, authenticated;
revoke all on sequence public.launch_waitlist_attempts_id_seq from public, anon, authenticated;

-- Serialise checks per fingerprint so parallel requests cannot bypass the cap.
-- Old attempts for that fingerprint are removed as part of the same transaction.
create or replace function public.claim_launch_waitlist_attempt(p_fingerprint text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_attempts integer;
begin
  if char_length(p_fingerprint) <> 64 then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_fingerprint, 0));

  delete from public.launch_waitlist_attempts
  where fingerprint = p_fingerprint
    and created_at < now() - interval '1 day';

  select count(*)
  into v_attempts
  from public.launch_waitlist_attempts
  where fingerprint = p_fingerprint
    and created_at >= now() - interval '10 minutes';

  if v_attempts >= 5 then
    return false;
  end if;

  insert into public.launch_waitlist_attempts (fingerprint)
  values (p_fingerprint);

  return true;
end;
$$;

revoke all on function public.claim_launch_waitlist_attempt(text) from public;
revoke all on function public.claim_launch_waitlist_attempt(text) from anon, authenticated;
grant execute on function public.claim_launch_waitlist_attempt(text) to service_role;

create or replace function public.platform_waitlist_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if (select auth.uid()) is null or not exists (
    select 1
    from public.servers s
    where s.id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9'
      and s.owner_id = (select auth.uid())
  ) then
    raise exception 'Platform administration is restricted to the Saibi team'
      using errcode = '42501';
  end if;

  select jsonb_build_object(
    'total', count(*),
    'last7d', count(*) filter (where created_at >= now() - interval '7 days'),
    'submitted', count(*) filter (where provider_status = 'submitted'),
    'needsSync', count(*) filter (where provider_status <> 'submitted')
  )
  into v_result
  from public.launch_waitlist;

  return v_result;
end;
$$;

revoke all on function public.platform_waitlist_overview() from public;
revoke all on function public.platform_waitlist_overview() from anon;
grant execute on function public.platform_waitlist_overview() to authenticated;
