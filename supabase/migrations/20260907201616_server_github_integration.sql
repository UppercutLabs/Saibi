-- Installation credentials stay in Edge Function secrets. These tables contain
-- bindings, one-use OAuth state and explicitly authorised repository IDs only.
create table public.server_github_connections (
  server_id uuid primary key references public.servers(id) on delete cascade,
  installation_id bigint not null check (installation_id > 0),
  account_login text not null,
  connected_by uuid not null references public.profiles(id),
  connected_at timestamptz not null default now(),
  synced_at timestamptz,
  status text not null default 'connected' check (status in ('connected', 'suspended', 'removed'))
);
create index server_github_installation_idx on public.server_github_connections(installation_id);
create table public.server_github_repositories (
  server_id uuid not null references public.server_github_connections(server_id) on delete cascade,
  github_id bigint not null,
  full_name text not null,
  private boolean not null,
  primary key (server_id, github_id)
);
create table public.github_connection_states (
  nonce uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  installation_id bigint,
  verifier text not null,
  expires_at timestamptz not null default (now() + interval '15 minutes')
);
create index github_states_expiry_idx on public.github_connection_states(expires_at);
create index github_states_server_idx on public.github_connection_states(server_id);
create index github_states_user_idx on public.github_connection_states(user_id);
create index github_connections_user_idx on public.server_github_connections(connected_by);
alter table public.server_github_connections enable row level security;
alter table public.server_github_repositories enable row level security;
alter table public.github_connection_states enable row level security;
revoke all on public.server_github_connections, public.server_github_repositories, public.github_connection_states from public, anon, authenticated;
grant all on public.server_github_connections, public.server_github_repositories, public.github_connection_states to service_role;

-- Publicly published cards contain only the fields explicitly previewed by the
-- publisher; raw commit/PR bodies and source contents are never copied here.
alter table public.community_updates add column github_changes jsonb not null default '[]';
alter table public.community_updates add constraint github_changes_size check (
  jsonb_typeof(github_changes) = 'array' and jsonb_array_length(github_changes) <= 10
  and octet_length(github_changes::text) <= 20000
);

create function public.save_server_github_connection(
  p_server uuid, p_user uuid, p_installation bigint, p_login text, p_repos jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.server_github_connections where server_id = p_server;
  insert into public.server_github_connections(server_id, connected_by, installation_id, account_login, synced_at)
  values (p_server, p_user, p_installation, p_login, now());
  insert into public.server_github_repositories(server_id, github_id, full_name, private)
  select p_server, (r->>'id')::bigint, r->>'full_name', (r->>'private')::boolean
  from jsonb_array_elements(p_repos) r;
end;
$$;
revoke all on function public.save_server_github_connection(uuid, uuid, bigint, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_server_github_connection(uuid, uuid, bigint, text, jsonb) to service_role;
