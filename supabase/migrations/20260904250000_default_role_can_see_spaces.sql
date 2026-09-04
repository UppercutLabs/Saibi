-- New servers were being created blind.
--
-- The space-visibility migration made `space.view` the permission that decides
-- whether a space exists for you, and granted it to every role that already
-- existed so nothing changed for anybody that morning. What it did not do was
-- update the function that mints the default role for a *new* server — so
-- every server created since has handed its members a Member role with no
-- `space.view` on it.
--
-- The effect is not cosmetic. `spaces_read` refuses the row, so those members
-- do not see a quiet interface: they see a server with nothing in it at all,
-- while the owner sees everything and cannot reproduce the problem.

create or replace function public.ensure_default_role(p_server uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_role uuid;
begin
  select id into v_role from roles where server_id = p_server and is_default;
  if v_role is null then
    insert into roles (server_id, name, color, style, rank, permissions, hoisted, is_default, earned_by)
    values (
      p_server,
      'Member',
      null,
      'flat',
      1000,
      array[
        -- Without this first entry the role can join a server and see none of it.
        'space.view',
        'message.send','message.attach','message.embed','message.react',
        'events.propose','live.connect','live.speak','live.video','repo.comment'
      ],
      false,
      true,
      'Everyone who joins the server.'
    )
    returning id into v_role;
  end if;
  return v_role;
end;
$$;

-- Repair the roles minted by the old function. Idempotent, and the same shape
-- as the original backfill: a per-space deny override still wins over this.
update public.roles
set permissions = array(select distinct unnest(permissions || array['space.view']))
where not ('space.view' = any (permissions));
