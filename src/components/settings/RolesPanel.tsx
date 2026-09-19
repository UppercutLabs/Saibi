import { useMemo, useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  LockSimpleIcon,
  PlusIcon,
  SparkleIcon,
  TrashIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';

import {
  createRole,
  deleteRole,
  grantRole,
  reorderRoles,
  revokeRole,
  updateRole,
  type RoleDraft,
} from '../../adapters/community';
import { members as allMembers } from '../../data/members';
import { removeRole, setMemberRoleIds, upsertRole } from '../../data/roles';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import { membershipOf, reputationOf, rolesForServer } from '../../state/selectors';
import {
  ESCALATING_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSION_LABELS,
  ROLE_STYLES,
  ROLE_STYLE_BY_ID,
  type ID,
  type PermissionKey,
  type Role,
  type RoleStyleId,
} from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, RoleName, SectionLabel } from '../ui/primitives';
import { RoleSpaceMatrix } from './RoleSpaceMatrix';
import './roles.css';

const PRESET_COLORS = [
  '#ef143e',
  '#f0a202',
  '#ffd60a',
  '#12b886',
  '#4fd6c9',
  '#38bdf8',
  '#4f5fef',
  '#8b5cf6',
  '#ec4899',
  '#94a3b8',
];

function draftFrom(role: Role): RoleDraft {
  return {
    isStaff: role.isStaff ?? false,
    name: role.name,
    color: role.color,
    colorSecondary: role.colorSecondary ?? null,
    style: role.style ?? 'flat',
    rank: role.rank,
    permissions: [...role.permissions],
    reputationThreshold: role.reputationThreshold ?? null,
    earnedBy: role.earnedBy ?? null,
    hoisted: role.hoisted,
    allowsAffiliation: role.allowsAffiliation ?? false,
  };
}

/**
 * The roles editor.
 *
 * Three things the canvas asks for are load-bearing here and worth naming:
 *
 *   - Order is the hierarchy. Rank 0 is the top, only the highest role a member
 *     holds shows beside their name, and a higher role wins a space-level
 *     conflict. Moving a role therefore changes who outranks whom, so the
 *     reorder writes ranks straight away rather than batching them behind a
 *     save.
 *   - Permissions are granular and grouped. The groups are presentational; the
 *     resolver only ever sees a flat list.
 *   - Role colour and reputation stay apart. A role can declare one reputation
 *     threshold, and that single field is the only bridge between them.
 */
export function RolesPanel() {
  const { state, dispatch } = useStore();
  const server = serverById(state.activeServerId);
  const permissions = usePermissions();

  const roles = useMemo(
    () => [...rolesForServer(server.id)].sort((a, b) => a.rank - b.rank),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- module store, `state` is the revision signal
    [server.id, state],
  );

  const [selectedId, setSelectedId] = useState<ID | null>(roles[0]?.id ?? null);
  const [busy, setBusy] = useState(false);

  const isOwner = server.ownerId === state.currentMemberId;
  const mayManage = permissions.can('manage.roles');
  const selected = roles.find((role) => role.id === selectedId) ?? roles[0];

  /** The rank the signed-in member sits at; they cannot touch roles at or above it. */
  const myRank = useMemo(() => {
    if (isOwner) return -1;
    const held = permissions.roles.filter((role) => role.serverId === server.id);
    return held.length === 0 ? Number.MAX_SAFE_INTEGER : Math.min(...held.map((r) => r.rank));
  }, [isOwner, permissions.roles, server.id]);

  const mayEdit = (role: Role) => mayManage && (isOwner || role.rank > myRank);

  const report = (error: unknown, fallback: string) => {
    dispatch({
      type: 'push-toast',
      toast: {
        title: fallback,
        detail: error instanceof Error ? error.message : undefined,
        tone: 'warning',
      },
    });
  };

  const onCreate = async () => {
    setBusy(true);
    try {
      const rank = roles.length > 0 ? Math.max(...roles.map((r) => r.rank)) + 1 : 0;
      const role = await createRole(server.id, {
        name: 'New role',
        color: PRESET_COLORS[roles.length % PRESET_COLORS.length],
        colorSecondary: null,
        style: 'flat',
        rank,
        permissions: [],
        reputationThreshold: null,
        earnedBy: null,
        hoisted: false,
        allowsAffiliation: false,
      });
      upsertRole(role);
      setSelectedId(role.id);
      dispatch({ type: 'revise' });
    } catch (error) {
      report(error, 'Could not create the role');
    } finally {
      setBusy(false);
    }
  };

  const onPatch = async (role: Role, patch: Partial<RoleDraft>) => {
    // Paint the change first: colour and style edits are judged by eye, and a
    // round trip per keystroke would make the preview useless.
    upsertRole({ ...role, ...patchToRole(patch) });
    dispatch({ type: 'revise' });
    try {
      const saved = await updateRole(role.id, patch);
      upsertRole(saved);
      dispatch({ type: 'revise' });
    } catch (error) {
      report(error, 'Could not save the role');
    }
  };

  const onDelete = async (role: Role) => {
    setBusy(true);
    try {
      await deleteRole(role.id);
      removeRole(role.id);
      for (const member of allMembers) {
        const membership = membershipOf(member.id, server.id);
        if (membership?.roleIds.includes(role.id)) {
          setMemberRoleIds(
            member.id,
            server.id,
            membership.roleIds.filter((id) => id !== role.id),
          );
        }
      }
      setSelectedId(null);
      dispatch({ type: 'revise' });
      dispatch({
        type: 'push-toast',
        toast: { title: `${role.name} deleted`, tone: 'info' },
      });
    } catch (error) {
      report(error, 'Could not delete the role');
    } finally {
      setBusy(false);
    }
  };

  const onMove = async (role: Role, direction: -1 | 1) => {
    const index = roles.findIndex((r) => r.id === role.id);
    const target = index + direction;
    if (target < 0 || target >= roles.length) return;

    const next = [...roles];
    [next[index], next[target]] = [next[target], next[index]];

    setBusy(true);
    try {
      const saved = await reorderRoles(next);
      saved.forEach(upsertRole);
      dispatch({ type: 'revise' });
    } catch (error) {
      report(error, 'Could not reorder the roles');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="roles">
      <p className="settings__hint">
        Roles are ordered, and the order is the hierarchy: rank 0 sits at the top, only the highest
        role a member holds appears beside their name, and a higher role wins any space-level
        permission conflict. Reputation stays a separate number — the one bridge is the threshold
        field on a role, which an owner has to set deliberately.
      </p>

      <div className="roles__layout">
        <aside className="roles__list">
          <div className="roles__listhead">
            <SectionLabel>Roles</SectionLabel>
            <Button
              size="sm"
              variant="secondary"
              icon={<PlusIcon size={12} weight="bold" />}
              disabled={!mayManage || busy}
              title={mayManage ? undefined : 'Creating roles needs the Manage roles permission.'}
              onClick={() => void onCreate()}
            >
              New
            </Button>
          </div>

          <ul>
            {roles.map((role, index) => (
              <li key={role.id}>
                <button
                  type="button"
                  className="roles__item"
                  data-active={role.id === selected?.id || undefined}
                  onClick={() => setSelectedId(role.id)}
                >
                  <span className="roles__rank">{role.rank}</span>
                  <RoleName
                    className="roles__itemname"
                    name={role.name}
                    color={role.color ?? 'var(--text-muted)'}
                    colorSecondary={role.colorSecondary}
                    style={role.style ?? 'flat'}
                  />
                  {role.isDefault && <span className="roles__tag">default</span>}
                </button>
                <span className="roles__move">
                  <button
                    type="button"
                    aria-label={`Move ${role.name} up`}
                    disabled={index === 0 || !mayEdit(role) || busy}
                    onClick={() => void onMove(role, -1)}
                  >
                    <ArrowUpIcon size={11} weight="bold" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${role.name} down`}
                    disabled={index === roles.length - 1 || !mayEdit(role) || busy}
                    onClick={() => void onMove(role, 1)}
                  >
                    <ArrowDownIcon size={11} weight="bold" />
                  </button>
                </span>
              </li>
            ))}
          </ul>

          {roles.length === 0 && (
            <p className="settings__hint">
              This server has no roles yet. Until one exists the owner holds every permission and
              nobody else holds any.
            </p>
          )}
        </aside>

        {selected ? (
          <RoleEditor
            key={selected.id}
            role={selected}
            editable={mayEdit(selected)}
            isOwner={isOwner}
            myPermissions={permissions}
            onPatch={(patch) => void onPatch(selected, patch)}
            onDelete={() => void onDelete(selected)}
          />
        ) : (
          <div className="roles__empty">
            <p className="settings__hint">Select a role, or create the first one.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function patchToRole(patch: Partial<RoleDraft>): Partial<Role> {
  const out: Partial<Role> = {};
  if (patch.isStaff !== undefined) out.isStaff = patch.isStaff;
  if (patch.name !== undefined) out.name = patch.name;
  if (patch.color !== undefined) out.color = patch.color;
  if (patch.colorSecondary !== undefined) out.colorSecondary = patch.colorSecondary;
  if (patch.style !== undefined) out.style = patch.style;
  if (patch.rank !== undefined) out.rank = patch.rank;
  if (patch.permissions !== undefined) out.permissions = patch.permissions;
  if (patch.reputationThreshold !== undefined) {
    out.reputationThreshold = patch.reputationThreshold ?? undefined;
  }
  if (patch.earnedBy !== undefined) out.earnedBy = patch.earnedBy ?? undefined;
  if (patch.hoisted !== undefined) out.hoisted = patch.hoisted;
  if (patch.allowsAffiliation !== undefined) out.allowsAffiliation = patch.allowsAffiliation;
  return out;
}

/* -------------------------------------------------------------- one role */

function RoleEditor({
  role,
  editable,
  isOwner,
  myPermissions,
  onPatch,
  onDelete,
}: {
  role: Role;
  editable: boolean;
  isOwner: boolean;
  myPermissions: ReturnType<typeof usePermissions>;
  onPatch: (patch: Partial<RoleDraft>) => void;
  onDelete: () => void;
}) {
  const [tab, setTab] = useState<'display' | 'permissions' | 'spaces' | 'members'>('display');
  const [name, setName] = useState(role.name);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const draft = draftFrom(role);
  const styleDef = ROLE_STYLE_BY_ID[draft.style];

  return (
    <section className="roleedit">
      <header className="roleedit__head">
        <div className="roleedit__preview">
          <RoleName
            name={name || 'Untitled role'}
            color={role.color ?? 'var(--text-muted)'}
            colorSecondary={role.colorSecondary}
            style={draft.style}
          />
        </div>
        <div className="roleedit__headmeta">
          {role.isDefault && <Chip>Given to everyone on join</Chip>}
          {role.hoisted && <Chip>Own section in the member list</Chip>}
          {role.reputationThreshold !== undefined && (
            <Chip tone="accent">Unlocks at {role.reputationThreshold} reputation</Chip>
          )}
          {!editable && (
            <Chip tone="warning">
              <LockSimpleIcon size={11} /> Read-only — this role outranks you
            </Chip>
          )}
        </div>
      </header>

      <nav className="roleedit__tabs">
        {(['display', 'permissions', 'spaces', 'members'] as const).map((id) => (
          <button
            key={id}
            type="button"
            data-active={tab === id || undefined}
            onClick={() => setTab(id)}
          >
            {id === 'display'
              ? 'Display'
              : id === 'permissions'
                ? 'Permissions'
                : id === 'spaces'
                  ? 'Spaces'
                  : 'Members'}
          </button>
        ))}
      </nav>

      {tab === 'display' && (
        <div className="roleedit__body">
          <label className="field">
            <span className="field__label">Role name</span>
            <input
              className="field__input"
              value={name}
              disabled={!editable}
              maxLength={40}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => {
                const trimmed = name.trim();
                if (!trimmed || trimmed === role.name) {
                  setName(role.name);
                  return;
                }
                onPatch({ name: trimmed });
              }}
            />
          </label>

          <div className="field">
            <span className="field__label">Colour</span>
            <div className="swatches">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="swatch"
                  style={{ background: color }}
                  data-active={role.color === color || undefined}
                  aria-label={`Set colour ${color}`}
                  disabled={!editable}
                  onClick={() => onPatch({ color })}
                />
              ))}
              <input
                type="color"
                className="swatch swatch--custom"
                value={role.color ?? '#94a3b8'}
                disabled={!editable}
                aria-label="Custom colour"
                onChange={(event) => onPatch({ color: event.target.value })}
              />
              <button
                type="button"
                className="swatch swatch--none"
                data-active={role.color === null || undefined}
                aria-label="No colour"
                disabled={!editable}
                onClick={() => onPatch({ color: null, style: 'flat' })}
              >
                ∅
              </button>
            </div>
            <p className="field__hint">
              ∅ leaves the default username treatment, which is what an ordinary member role should
              usually do.
            </p>
          </div>

          {styleDef.usesSecondColor && (
            <div className="field">
              <span className="field__label">Second colour</span>
              <div className="swatches">
                {PRESET_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className="swatch"
                    style={{ background: color }}
                    data-active={role.colorSecondary === color || undefined}
                    aria-label={`Set second colour ${color}`}
                    disabled={!editable}
                    onClick={() => onPatch({ colorSecondary: color })}
                  />
                ))}
                <input
                  type="color"
                  className="swatch swatch--custom"
                  value={role.colorSecondary ?? role.color ?? '#94a3b8'}
                  disabled={!editable}
                  aria-label="Custom second colour"
                  onChange={(event) => onPatch({ colorSecondary: event.target.value })}
                />
              </div>
            </div>
          )}

          <div className="field">
            <span className="field__label">Style</span>
            <div className="rolestyles">
              {ROLE_STYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  className="rolestyle"
                  data-active={draft.style === style.id || undefined}
                  disabled={!editable}
                  onClick={() => onPatch({ style: style.id as RoleStyleId })}
                >
                  <span className="rolestyle__preview">
                    <RoleName
                      name={name || role.name}
                      color={role.color ?? '#94a3b8'}
                      colorSecondary={role.colorSecondary ?? role.color ?? '#94a3b8'}
                      style={style.id}
                    />
                  </span>
                  <span className="rolestyle__name">
                    {style.name}
                    {style.premium && <SparkleIcon size={11} weight="fill" />}
                  </span>
                  <span className="rolestyle__hint">{style.description}</span>
                </button>
              ))}
            </div>
            <p className="field__hint">
              Animated styles hold still for anyone who has asked their system to reduce motion, and
              the flat colour stays as the fallback if the gradient cannot paint.
            </p>
          </div>

          <label className="field field--row">
            <input
              type="checkbox"
              checked={role.hoisted}
              disabled={!editable}
              onChange={(event) => onPatch({ hoisted: event.target.checked })}
            />
            <span>
              <span className="field__label">Show separately in the member list</span>
              <span className="field__hint">
                Members group under their highest hoisted role. Leave this off for roles that are
                about permission rather than standing.
              </span>
            </span>
          </label>

          {isOwner && !role.isDefault && (
            <label className="field field--row">
              <input type="checkbox" checked={role.isStaff ?? false} disabled={!editable}
                onChange={(event) => onPatch({ isStaff: event.target.checked, ...(event.target.checked ? { reputationThreshold: null } : {}) })} />
              <span><span className="field__label">Give this role Team access</span>
                <span className="field__hint">Members you assign this role can enter private Team spaces. Only the owner can enable this; reputation never grants Team access.</span></span>
            </label>
          )}

          {isOwner && (
            <label className="field field--row">
              <input
                type="checkbox"
                checked={role.allowsAffiliation ?? false}
                disabled={!editable}
                onChange={(event) => onPatch({ allowsAffiliation: event.target.checked })}
              />
              <span>
                <span className="field__label">Let this role display the community affiliation</span>
                <span className="field__hint">
                  Members holding this role may choose to show this server’s square badge beside their name. This is a paid server feature.
                </span>
              </span>
            </label>
          )}

          <label className="field">
            <span className="field__label">Grant automatically at reputation</span>
            <input
              className="field__input field__input--short"
              type="number"
              min={0}
              placeholder="never"
              key={`${role.id}-${role.isStaff}`}
              defaultValue={role.reputationThreshold ?? ''}
              disabled={!editable || role.isStaff}
              onBlur={(event) => {
                const raw = event.target.value.trim();
                const value = raw === '' ? null : Number(raw);
                if (value !== null && (!Number.isFinite(value) || value < 0)) return;
                if ((role.reputationThreshold ?? null) === value) return;
                onPatch({ reputationThreshold: value });
              }}
            />
            <p className="field__hint">
              Leave blank to hand the role out by name only. With a number set, anybody whose server
              reputation reaches it holds the role immediately, without it being stored against them.
            </p>
          </label>

          <label className="field">
            <span className="field__label">How it is earned</span>
            <input
              className="field__input"
              defaultValue={role.earnedBy ?? ''}
              placeholder="Shown to members so they know how to get it"
              disabled={!editable}
              onBlur={(event) => {
                const value = event.target.value.trim() || null;
                if ((role.earnedBy ?? null) === value) return;
                onPatch({ earnedBy: value });
              }}
            />
          </label>

          {editable && !role.isDefault && (
            <div className="roleedit__danger">
              {confirmDelete ? (
                <>
                  <span>
                    Delete <strong>{role.name}</strong>? Everyone holding it loses its permissions.
                  </span>
                  <Button size="sm" variant="danger" onClick={onDelete}>
                    Delete
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<TrashIcon size={12} />}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete role
                </Button>
              )}
            </div>
          )}

          {role.isDefault && (
            <p className="field__hint">
              This is the role every member receives on joining, so it cannot be deleted. Emptying
              its permissions would silence the whole server.
            </p>
          )}
        </div>
      )}

      {tab === 'spaces' && <RoleSpaceMatrix role={role} editable={editable} />}

      {tab === 'permissions' && (
        <PermissionEditor
          role={role}
          editable={editable}
          isOwner={isOwner}
          myPermissions={myPermissions}
          onPatch={onPatch}
        />
      )}

      {tab === 'members' && <RoleMembers role={role} editable={editable} />}
    </section>
  );
}

/* ------------------------------------------------------- permission editor */

function PermissionEditor({
  role,
  editable,
  isOwner,
  myPermissions,
  onPatch,
}: {
  role: Role;
  editable: boolean;
  isOwner: boolean;
  myPermissions: ReturnType<typeof usePermissions>;
  onPatch: (patch: Partial<RoleDraft>) => void;
}) {
  const held = new Set(role.permissions);

  const toggle = (permission: PermissionKey, on: boolean) => {
    const next = new Set(held);
    if (on) next.add(permission);
    else next.delete(permission);
    onPatch({ permissions: [...next] });
  };

  /**
   * A role manager can hand out only what they hold themselves, and the three
   * permissions that could be used to take the server over are owner-only. The
   * database enforces the same rule in `can_manage_role`; this is the version
   * that explains itself.
   */
  const blockedReason = (permission: PermissionKey): string | undefined => {
    if (isOwner) return undefined;
    if (ESCALATING_PERMISSIONS.includes(permission)) {
      return 'Only the server owner can hand out this permission.';
    }
    if (!myPermissions.can(permission)) {
      return 'You cannot grant a permission you do not hold yourself.';
    }
    return undefined;
  };

  return (
    <div className="roleedit__body">
      <div className="permsummary">
        <span>
          <strong>{role.permissions.length}</strong> of{' '}
          {PERMISSION_GROUPS.reduce((sum, group) => sum + group.permissions.length, 0)} permissions
        </span>
        {editable && (
          <span className="permsummary__actions">
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onPatch({
                  permissions: PERMISSION_GROUPS.flatMap((group) =>
                    group.permissions.filter((p) => !blockedReason(p)),
                  ),
                })
              }
            >
              Select all
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onPatch({ permissions: [] })}>
              Clear
            </Button>
          </span>
        )}
      </div>

      {PERMISSION_GROUPS.map((group) => {
        const count = group.permissions.filter((p) => held.has(p)).length;
        return (
          <fieldset key={group.id} className="permgroup">
            <legend>
              {group.label}
              <span className="permgroup__count">
                {count}/{group.permissions.length}
              </span>
            </legend>
            <p className="field__hint">{group.description}</p>

            <ul>
              {group.permissions.map((permission) => {
                const blocked = blockedReason(permission);
                return (
                  <li key={permission}>
                    <label className="permrow" data-blocked={blocked ? true : undefined}>
                      <input
                        type="checkbox"
                        checked={held.has(permission)}
                        disabled={!editable || Boolean(blocked)}
                        onChange={(event) => toggle(permission, event.target.checked)}
                      />
                      <span className="permrow__text">
                        <span className="permrow__label">{PERMISSION_LABELS[permission]}</span>
                        <code className="permrow__key">{permission}</code>
                      </span>
                      {blocked && (
                        <span className="permrow__blocked" title={blocked}>
                          <WarningCircleIcon size={13} />
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        );
      })}

      <div className="settings__guard">
        <LockSimpleIcon size={18} />
        <div>
          <p className="settings__guardtitle">Spaces can still override this</p>
          <p className="settings__hint">
            What a role grants here is the server default. A space may allow or deny any single
            permission for a role or for everyone, and a higher role wins that conflict. Right-click
            a space and choose Manage permissions to see which rows are inherited.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ role members */

function RoleMembers({ role, editable }: { role: Role; editable: boolean }) {
  const { state, dispatch } = useStore();
  const [busyId, setBusyId] = useState<ID | null>(null);

  const serverMembers = useMemo(
    () => allMembers.filter((member) => membershipOf(member.id, role.serverId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- module store, `state` is the revision signal
    [role.serverId, state],
  );

  const holders = serverMembers.filter((member) =>
    membershipOf(member.id, role.serverId)?.roleIds.includes(role.id),
  );
  const others = serverMembers.filter((member) => !holders.includes(member));

  const byThreshold =
    role.reputationThreshold === undefined
      ? []
      : serverMembers.filter(
          (member) =>
            !holders.includes(member) &&
            reputationOf(state, member.id, role.serverId) >= (role.reputationThreshold as number),
        );

  const change = async (memberId: ID, grant: boolean) => {
    const membership = membershipOf(memberId, role.serverId);
    if (!membership) return;
    setBusyId(memberId);
    try {
      if (grant) await grantRole(role.serverId, memberId, role.id);
      else await revokeRole(memberId, role.id);

      setMemberRoleIds(
        memberId,
        role.serverId,
        grant
          ? [...membership.roleIds, role.id]
          : membership.roleIds.filter((id) => id !== role.id),
      );
      dispatch({ type: 'revise' });
    } catch (error) {
      dispatch({
        type: 'push-toast',
        toast: {
          title: grant ? 'Could not grant the role' : 'Could not remove the role',
          detail: error instanceof Error ? error.message : undefined,
          tone: 'warning',
        },
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="roleedit__body">
      <SectionLabel>
        Holds this role <span className="roles__count">{holders.length}</span>
      </SectionLabel>
      <ul className="rolemembers">
        {holders.map((member) => (
          <li key={member.id}>
            <Avatar member={member} size={26} />
            <span className="rolemembers__name">{member.displayName}</span>
            <Button
              size="sm"
              variant="ghost"
              disabled={!editable || role.isDefault || busyId === member.id}
              title={
                role.isDefault
                  ? 'Every member holds the default role.'
                  : editable
                    ? undefined
                    : 'This role outranks you.'
              }
              onClick={() => void change(member.id, false)}
            >
              Remove
            </Button>
          </li>
        ))}
        {holders.length === 0 && <p className="settings__hint">Nobody holds this role yet.</p>}
      </ul>

      {byThreshold.length > 0 && (
        <>
          <SectionLabel>
            Also holds it through reputation{' '}
            <span className="roles__count">{byThreshold.length}</span>
          </SectionLabel>
          <ul className="rolemembers">
            {byThreshold.map((member) => (
              <li key={member.id}>
                <Avatar member={member} size={26} />
                <span className="rolemembers__name">{member.displayName}</span>
                <Chip tone="accent">
                  <CheckIcon size={10} weight="bold" />{' '}
                  {reputationOf(state, member.id, role.serverId)} rep
                </Chip>
              </li>
            ))}
          </ul>
          <p className="field__hint">
            These are derived from the threshold rather than stored, so the role appears the moment
            the score crosses it and disappears if it falls back.
          </p>
        </>
      )}

      {editable && !role.isDefault && others.length > 0 && (
        <>
          <SectionLabel>Add someone</SectionLabel>
          <ul className="rolemembers">
            {others.map((member) => (
              <li key={member.id}>
                <Avatar member={member} size={26} />
                <span className="rolemembers__name">{member.displayName}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busyId === member.id}
                  onClick={() => void change(member.id, true)}
                >
                  Grant
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
