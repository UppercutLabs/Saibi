import {
  ALL_PERMISSIONS,
  type ID,
  type PermissionKey,
  type Role,
  type Server,
  type ServerMembership,
  type Space,
} from '../types/domain';

/**
 * Permission resolution.
 *
 * The rule the canvas asks for is "inherit from the server by default, allow a
 * space-specific override". That is implemented in two passes:
 *
 *   1. Server pass. Union the permissions of every role the member effectively
 *      holds. The server owner holds everything.
 *   2. Space pass. Apply the space's overrides in increasing precedence:
 *      the @everyone override first, then role overrides from the lowest-ranked
 *      role upwards, so a higher role's decision wins.
 *
 * A space with no overrides therefore resolves to exactly the server result,
 * which is what makes inheritance the real default rather than a copy.
 */

/**
 * The roles a member effectively holds: the ones explicitly granted, plus any
 * role whose reputation threshold their score has reached. Threshold roles are
 * derived rather than stored so a reputation award unlocks the role in the same
 * render, which is the behaviour the recognition loop needs.
 */
export function effectiveRoleIds(
  membership: ServerMembership | undefined,
  roles: Role[],
  reputation: number,
): ID[] {
  if (!membership) return [];
  const granted = new Set(membership.roleIds);
  for (const role of roles) {
    if (role.serverId !== membership.serverId) continue;
    if (role.reputationThreshold !== undefined && reputation >= role.reputationThreshold) {
      granted.add(role.id);
    }
  }
  return [...granted];
}

/** The single role shown beside a username: the highest-ranked one held. */
export function displayRole(roleIds: ID[], roles: Role[]): Role | undefined {
  return roles
    .filter((r) => roleIds.includes(r.id))
    .sort((a, b) => a.rank - b.rank)[0];
}

/** Roles that group members into their own section of the member list. */
export function hoistedRole(roleIds: ID[], roles: Role[]): Role | undefined {
  return roles
    .filter((r) => roleIds.includes(r.id) && r.hoisted)
    .sort((a, b) => a.rank - b.rank)[0];
}

export interface PermissionContext {
  memberId: ID;
  server: Server;
  space?: Space;
  roles: Role[];
  membership: ServerMembership | undefined;
  reputation: number;
}

export interface PermissionResult {
  granted: Set<PermissionKey>;
  /** permissions whose value differs from what the server alone would give */
  overridden: PermissionKey[];
}

export function isStaffPermission(permission: PermissionKey): boolean {
  return permission.startsWith('manage.') || permission.startsWith('moderate.')
    || ['solution.markAny', 'events.approve', 'events.manageHosts', 'events.checkIn',
      'live.moderate', 'repo.link', 'knowledge.promote', 'knowledge.edit',
      'reputation.award', 'message.mentionEveryone'].includes(permission);
}

export function hasTeamAccess(ctx: Omit<PermissionContext, 'space' | 'reputation'>): boolean {
  if (ctx.server.ownerId === ctx.memberId) return true;
  return Boolean(ctx.membership && ctx.roles.some((role) => role.serverId === ctx.server.id
    && role.isStaff && ctx.membership?.roleIds.includes(role.id)));
}

/** Shared override ordering for the runtime and role-access editor. */
export function applySpaceOverrides(
  base: Iterable<PermissionKey>,
  overrides: Space['permissionOverrides'],
  roles: Role[],
  heldRoleIds: ID[],
): Set<PermissionKey> {
  const granted = new Set(base);
  const ordered = [...overrides].sort((a, b) => {
    if (a.roleId === null && b.roleId !== null) return -1;
    if (b.roleId === null && a.roleId !== null) return 1;
    const rank = (id: ID | null) => roles.find((role) => role.id === id)?.rank ?? 99;
    return rank(b.roleId) - rank(a.roleId);
  });
  for (const override of ordered) {
    if (override.roleId !== null && !heldRoleIds.includes(override.roleId)) continue;
    if (override.effect === 'allow') granted.add(override.permission);
    else granted.delete(override.permission);
  }
  return granted;
}

export function resolvePermissions(ctx: PermissionContext): PermissionResult {
  const { memberId, server, space, roles, membership, reputation } = ctx;

  const isOwner = server.ownerId === memberId;
  if (space?.audience === 'team' && !hasTeamAccess(ctx)) return { granted: new Set(), overridden: [] };
  const heldRoleIds = effectiveRoleIds(membership, roles, reputation);
  const heldRoles = roles.filter((r) => heldRoleIds.includes(r.id));

  const fromServer = new Set<PermissionKey>();
  if (isOwner) {
    // The owner is not a role and cannot be locked out of their own server,
    // even when that server has not defined any roles yet.
    for (const permission of ALL_PERMISSIONS) fromServer.add(permission);
  } else {
    for (const role of heldRoles) {
      const explicit = membership?.roleIds.includes(role.id);
      role.permissions.forEach((permission) => { if (explicit || !isStaffPermission(permission)) fromServer.add(permission); });
    }
  }

  const granted = space && !isOwner
    ? applySpaceOverrides(fromServer, space.permissionOverrides, roles, heldRoleIds)
    : new Set(fromServer);
  const overridden: PermissionKey[] = [];

  if (space && !isOwner) {
    for (const override of space.permissionOverrides) {
      const differs = fromServer.has(override.permission) !== granted.has(override.permission);
      if (differs && !overridden.includes(override.permission)) overridden.push(override.permission);
    }
  }

  for (const permission of granted) {
    if (!isOwner && isStaffPermission(permission) && !fromServer.has(permission)) granted.delete(permission);
  }
  return { granted, overridden };
}

export const can = (result: PermissionResult, permission: PermissionKey): boolean =>
  result.granted.has(permission);

/**
 * Roles a member has not yet earned, with the reputation still needed. Drives
 * the "what does reputation unlock" panel, which is the only place the two
 * systems are shown together and it says explicitly that they are separate.
 */
export function nextRoleUnlock(
  roles: Role[],
  serverId: ID,
  reputation: number,
): { role: Role; remaining: number } | undefined {
  const candidates = roles
    .filter((r) => r.serverId === serverId && r.reputationThreshold !== undefined)
    .filter((r) => reputation < (r.reputationThreshold as number))
    .sort((a, b) => (a.reputationThreshold as number) - (b.reputationThreshold as number));

  const role = candidates[0];
  if (!role) return undefined;
  return { role, remaining: (role.reputationThreshold as number) - reputation };
}
