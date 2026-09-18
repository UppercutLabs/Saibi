-- Jev runs beside the generative model in shadow mode first. Store only its
-- bounded decisions and usage metadata; member messages and prompt state are
-- deliberately not copied into telemetry.
alter table public.agent_runs
  add column if not exists router_model text not null default '',
  add column if not exists router_decision jsonb,
  add column if not exists router_prompt_tokens integer not null default 0,
  add column if not exists router_response_tokens integer not null default 0,
  add column if not exists router_duration_ms integer not null default 0,
  add column if not exists router_error text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'agent_runs_router_decision_object_check'
      and conrelid = 'public.agent_runs'::regclass
  ) then
    alter table public.agent_runs
      add constraint agent_runs_router_decision_object_check
      check (router_decision is null or jsonb_typeof(router_decision) = 'object');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'agent_runs_router_usage_nonnegative_check'
      and conrelid = 'public.agent_runs'::regclass
  ) then
    alter table public.agent_runs
      add constraint agent_runs_router_usage_nonnegative_check
      check (
        router_prompt_tokens >= 0
        and router_response_tokens >= 0
        and router_duration_ms >= 0
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'agent_runs_router_error_bounded_check'
      and conrelid = 'public.agent_runs'::regclass
  ) then
    alter table public.agent_runs
      add constraint agent_runs_router_error_bounded_check
      check (router_error is null or length(router_error) <= 500);
  end if;
end;
$$;

-- agent_runs rejects direct writes under RLS. This narrow function lets only
-- the member who claimed a run attach the router result to that same run.
create or replace function public.record_agent_router(
  p_run uuid,
  p_model text,
  p_decision jsonb default null,
  p_prompt_tokens integer default 0,
  p_response_tokens integer default 0,
  p_duration_ms integer default 0,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_decision is not null and jsonb_typeof(p_decision) <> 'object' then
    raise exception 'Router decision must be a JSON object' using errcode = '22023';
  end if;

  update public.agent_runs
  set router_model = left(coalesce(p_model, ''), 100),
      router_decision = p_decision,
      router_prompt_tokens = greatest(coalesce(p_prompt_tokens, 0), 0),
      router_response_tokens = greatest(coalesce(p_response_tokens, 0), 0),
      router_duration_ms = greatest(coalesce(p_duration_ms, 0), 0),
      router_error = case when p_error is null then null else left(p_error, 500) end
  where id = p_run
    and user_id = (select auth.uid());

  if not found then
    raise exception 'Agent run not found or it belongs to another member' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.record_agent_router(uuid, text, jsonb, integer, integer, integer, text)
  from public, anon;
grant execute on function public.record_agent_router(uuid, text, jsonb, integer, integer, integer, text)
  to authenticated;
