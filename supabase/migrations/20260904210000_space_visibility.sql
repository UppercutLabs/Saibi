-- Space-level visibility.
--
-- Until now every member of a server could see every space: `spaces_read` was
-- `is_server_member(server_id)` and there was no permission an override could
-- deny. That made a private channel unexpressible, and made "private repo, so
-- private channel" impossible to honour.
--
-- `space.view` is the missing key. Combined with `message.send` it gives the
-- three states a role can have in a space:
--
--   no access  deny space.view
--   read only  allow space.view, deny message.send
--   read/write allow space.view, allow message.send
--
-- Nothing new is stored: these are ordinary rows in `spaces.permission_overrides`,
-- so the existing per-space permission editor and the new per-role space matrix
-- are two views of one mechanism.

/* ----------------------------------------------------------- permission */

create or replace function public.server_permissions(p_server uuid, p_user uuid)
returns text[]
language sql
stable
security definer
set search_path to 'public'
as $$
  select case
    when exists (select 1 from servers s where s.id = p_server and s.owner_id = p_user)
      then array(select distinct unnest(permissions) from roles where server_id = p_server)
           || array[
             'manage.server','manage.branding','manage.spaces','manage.categories',
             'manage.roles','manage.theme','manage.invites','manage.cosmetics',
             'manage.terminology','manage.agent','moderate.messages','moderate.members',
             'moderate.nicknames','moderate.kick','moderate.ban','space.view','message.send',
             'message.attach','message.embed','message.react','message.pin',
             'message.mentionEveryone','knowledge.promote','knowledge.edit',
             'solution.markAny','events.propose','events.approve','events.manageHosts',
             'live.connect','live.speak','live.video','live.openRoom','live.moderate',
             'repo.link','repo.comment','agent.ask','reputation.award'
           ]
    else coalesce((
      select array_agg(distinct p)
      from (
        select unnest(r.permissions) as p
        from member_roles mr
        join roles r on r.id = mr.role_id
        where mr.user_id = p_user and mr.server_id = p_server
        union
        select unnest(r.permissions)
        from memberships m
        join roles r on r.server_id = m.server_id
        where m.user_id = p_user
          and m.server_id = p_server
          and r.reputation_threshold is not null
          and m.reputation >= r.reputation_threshold
      ) unioned
    ), '{}'::text[])
  end;
$$;

-- Every role that exists today was written when seeing a space needed no
-- permission. Granting it keeps every server exactly as visible as it was this
-- morning; without this, applying the migration would hide every space from
-- everyone who is not an owner.
update public.roles
set permissions = array(select distinct unnest(permissions || array['space.view']));

/* ------------------------------------------------- the space-aware check */

/**
 * Whether the caller holds a permission *in one space*.
 *
 * The SQL twin of `resolvePermissions` in src/state/permissions.ts, and it has
 * to agree with it: the interface hides what this refuses, and a disagreement
 * is either a leak or a control that does nothing. Same two passes, same
 * precedence — @everyone first, then role overrides weakest to strongest, so
 * the highest role a member holds is the one that decides.
 */
create or replace function public.has_space_permission(p_space uuid, p_perm text)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_space spaces%rowtype;
  v_granted boolean;
  v_override jsonb;
  v_role_ids uuid[];
begin
  if auth.uid() is null then
    return false;
  end if;

  select * into v_space from spaces where id = p_space;
  if v_space is null then
    return false;
  end if;

  -- The owner cannot be locked out of their own server, by an override or
  -- otherwise. Same rule as the client resolver.
  if exists (
    select 1 from servers s where s.id = v_space.server_id and s.owner_id = auth.uid()
  ) then
    return true;
  end if;

  if not is_server_member(v_space.server_id) then
    return false;
  end if;

  v_granted := has_server_permission(v_space.server_id, p_perm);

  -- Roles held: granted outright, plus any whose reputation threshold is met.
  select coalesce(array_agg(r.id), '{}'::uuid[]) into v_role_ids
  from roles r
  where r.server_id = v_space.server_id
    and (
      exists (
        select 1 from member_roles mr
        where mr.role_id = r.id and mr.user_id = auth.uid()
      )
      or (
        r.reputation_threshold is not null
        and exists (
          select 1 from memberships m
          where m.server_id = v_space.server_id
            and m.user_id = auth.uid()
            and m.reputation >= r.reputation_threshold
        )
      )
    );

  for v_override in
    select o
    from jsonb_array_elements(coalesce(v_space.permission_overrides, '[]'::jsonb)) o
    where o->>'permission' = p_perm
    order by
      -- @everyone first, then weakest role to strongest.
      case when o->>'roleId' is null then 0 else 1 end,
      coalesce((select r.rank from roles r where r.id::text = o->>'roleId'), 2147483647) desc
  loop
    if v_override->>'roleId' is null
       or (v_override->>'roleId')::uuid = any(v_role_ids) then
      v_granted := (v_override->>'effect') = 'allow';
    end if;
  end loop;

  return v_granted;
end;
$$;

/* ------------------------------------------------------------------ rls */

-- A space you cannot view is a space you cannot list. This is what makes a
-- private channel private rather than merely hidden by the sidebar.
drop policy if exists spaces_read on public.spaces;
create policy spaces_read on public.spaces
  for select using (
    is_server_member(server_id) and has_space_permission(id, 'space.view')
  );

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages
  for select using (
    (
      space_id is not null
      and exists (
        select 1 from public.spaces sp
        where sp.id = messages.space_id
          and is_server_member(sp.server_id)
          and has_space_permission(sp.id, 'space.view')
      )
    )
    or (conversation_id is not null and is_conversation_member(conversation_id))
  );

-- Posting was membership-only, so a read-only space was read-only in the
-- interface and writable through the API.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert with check (
    (
      (author_id = auth.uid() and not is_agent)
      or (
        author_id is null
        and is_agent
        and space_id is not null
        and exists (
          select 1 from public.spaces sp
          where sp.id = messages.space_id
            and has_server_permission(sp.server_id, 'agent.ask')
        )
      )
    )
    and (
      (
        space_id is not null
        and exists (
          select 1 from public.spaces sp
          where sp.id = messages.space_id
            and is_server_member(sp.server_id)
            and has_space_permission(sp.id, 'space.view')
            and has_space_permission(sp.id, 'message.send')
        )
      )
      or (conversation_id is not null and is_conversation_member(conversation_id))
    )
  );

-- A forum space can be private too, and a question is the space's content.
drop policy if exists questions_read on public.support_questions;
create policy questions_read on public.support_questions
  for select using (
    is_server_member(server_id) and has_space_permission(space_id, 'space.view')
  );

drop policy if exists questions_insert on public.support_questions;
create policy questions_insert on public.support_questions
  for insert with check (
    author_id = auth.uid() and has_space_permission(space_id, 'message.send')
  );

/* ------------------------------------------------- private by convention */

/**
 * Makes a space visible only to the roles named, plus anyone who outranks the
 * override system entirely (the owner). Used when a private repository is
 * linked, and available to the space editor.
 *
 * Written as a function because "private" is three overrides that have to move
 * together: deny @everyone, then allow each role that keeps access.
 */
create or replace function public.set_space_private(p_space uuid, p_role_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_space spaces%rowtype;
  v_overrides jsonb;
  v_role uuid;
begin
  select * into v_space from spaces where id = p_space;
  if v_space is null then
    raise exception 'No such space';
  end if;
  if not has_server_permission(v_space.server_id, 'manage.spaces') then
    raise exception 'Making a space private needs the Manage spaces permission';
  end if;

  -- Everything that is not a space.view rule is left exactly as it was.
  select coalesce(
           jsonb_agg(o) filter (where o->>'permission' <> 'space.view'),
           '[]'::jsonb
         )
    into v_overrides
  from jsonb_array_elements(coalesce(v_space.permission_overrides, '[]'::jsonb)) o;

  v_overrides := v_overrides || jsonb_build_array(
    jsonb_build_object('permission', 'space.view', 'roleId', null, 'effect', 'deny')
  );

  foreach v_role in array coalesce(p_role_ids, '{}'::uuid[]) loop
    v_overrides := v_overrides || jsonb_build_array(
      jsonb_build_object('permission', 'space.view', 'roleId', v_role, 'effect', 'allow')
    );
  end loop;

  update spaces set permission_overrides = v_overrides where id = p_space;
  return v_overrides;
end;
$$;
