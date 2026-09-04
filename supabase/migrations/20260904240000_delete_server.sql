-- Closing a server.
--
-- There was no way to do it. `servers` had insert and update policies and no
-- delete policy at all, so the row was permanent: an owner could empty a
-- community but never close it. Worse, the membership policy let the owner
-- delete their own membership, which left the server standing with an owner
-- who was not in it — the one state nothing in the interface can render.
--
-- Both are fixed here, in opposite directions: leaving is closed off for the
-- owner, and closing is opened up.

/* ------------------------------------------------- an owner cannot leave */

-- Leaving is still a self-service membership delete for everybody else. The
-- owner is the server's anchor: they close it or they stay.
drop policy if exists memberships_delete on public.memberships;
create policy memberships_delete on public.memberships
  for delete using (
    (
      user_id = auth.uid()
      and not exists (
        select 1 from servers s
        where s.id = memberships.server_id and s.owner_id = auth.uid()
      )
    )
    or (
      has_server_permission(server_id, 'moderate.kick')
      and highest_role_rank(server_id, user_id) > highest_role_rank(server_id, auth.uid())
      and not exists (
        select 1 from servers s where s.id = memberships.server_id and s.owner_id = memberships.user_id
      )
    )
  );

/* ------------------------------------------- stamps outlive their server */

-- Closing a community must not reach into other people's profiles and delete
-- the evenings they turned up to. A stamp is the member's, so it keeps the
-- issuing community's name rather than only a foreign key, and the key is
-- allowed to go null when the server does.
alter table public.stamps add column if not exists issuer text not null default '';

update public.stamps s
  set issuer = v.name
  from public.servers v
  where v.id = s.server_id and s.issuer = '';

alter table public.stamps alter column server_id drop not null;

do $$
declare
  v_constraint text;
begin
  select conname into v_constraint
  from pg_constraint
  where conrelid = 'public.stamps'::regclass
    and contype = 'f'
    and conkey = array[(
      select attnum from pg_attribute
      where attrelid = 'public.stamps'::regclass and attname = 'server_id'
    )];

  if v_constraint is not null then
    execute format('alter table public.stamps drop constraint %I', v_constraint);
  end if;

  alter table public.stamps
    add constraint stamps_server_fk
    foreign key (server_id) references public.servers (id) on delete set null;
end;
$$;

-- A stamp whose server is gone can no longer be redesigned by anybody, which
-- is correct: there is no team left to decide.
drop policy if exists stamps_write on public.stamps;
create policy stamps_write on public.stamps
  for all using (
    server_id is not null
    and (
      has_server_permission(server_id, 'events.approve')
      or exists (
        select 1 from public.events e
        where e.id = stamps.event_id and (e.host_id = auth.uid() or e.proposed_by = auth.uid())
      )
    )
  )
  with check (
    server_id is not null
    and (
      has_server_permission(server_id, 'events.approve')
      or exists (
        select 1 from public.events e
        where e.id = stamps.event_id and (e.host_id = auth.uid() or e.proposed_by = auth.uid())
      )
    )
  );

-- New stamps record who issued them at the moment they are cut.
create or replace function public.stamp_for_event()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into stamps (server_id, issuer, event_id, name, place, shape, mark, ink, ink_soft, issued_on)
  values (
    new.server_id,
    coalesce((select name from servers where id = new.server_id), ''),
    new.id,
    new.title,
    new.venue,
    case new.blueprint
      when 'run-club' then 'oval'
      when 'build-night' then 'hex'
      when 'breakfast' then 'round'
      when 'coworking' then 'diamond'
      else 'shield'
    end,
    new.blueprint,
    new.cover_to,
    new.cover_from,
    (new.starts_at at time zone 'utc')::date
  )
  on conflict (event_id) do nothing;
  return new;
end;
$$;

/* ------------------------------------------------------ closing a server */

-- Deliberately an RPC and not a delete policy. Everything a community has ever
-- said cascades off this one row, so the name is typed back before it goes —
-- and that check belongs where it cannot be skipped by calling the table
-- directly.
create or replace function public.delete_server(p_server uuid, p_confirm text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text;
begin
  select name into v_name from servers where id = p_server;
  if v_name is null then
    raise exception 'No such server';
  end if;

  if not exists (select 1 from servers where id = p_server and owner_id = auth.uid()) then
    raise exception 'Only the owner can close a server';
  end if;

  if btrim(coalesce(p_confirm, '')) <> v_name then
    raise exception 'Type the server name exactly to confirm';
  end if;

  delete from servers where id = p_server;
end;
$$;

revoke all on function public.delete_server(uuid, text) from public;
grant execute on function public.delete_server(uuid, text) to authenticated;
