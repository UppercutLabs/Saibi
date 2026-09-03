import type {
  ID,
  PermissionKey,
  Role,
  Server,
  ServerMembership,
  Space,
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

export function resolvePermissions(ctx: PermissionContext): PermissionResult {
  const { memberId, server, space, roles, membership, reputation } = ctx;

  const isOwner = server.ownerId === memberId;
  const heldRoleIds = effectiveRoleIds(membership, roles, reputation);
  const heldRoles = roles.filter((r) => heldRoleIds.includes(r.id));

  const fromServer = new Set<PermissionKey>();
  if (isOwner) {
    // The owner is not a role and cannot be locked out of their own server.
    for (const role of roles.filter((r) => r.serverId === server.id)) {
      role.permissions.forEach((p) => fromServer.add(p));
    }
    fromServer.add('manage.server');
    fromServer.add('manage.roles');
    fromServer.add('manage.theme');
  } else {
    for (const role of heldRoles) role.permissions.forEach((p) => fromServer.add(p));
  }

  const granted = new Set(fromServer);
  const overridden: PermissionKey[] = [];

  if (space && space.permissionOverrides.length > 0 && !isOwner) {
    // @everyone first, then role overrides weakest to strongest.
    const ordered = [...space.permissionOverrides].sort((a, b) => {
      if (a.roleId === null && b.roleId !== null) return -1;
      if (b.roleId === null && a.roleId !== null) return 1;
      const rankOf = (id: ID | null) => roles.find((r) => r.id === id)?.rank ?? 99;
      return rankOf(b.roleId) - rankOf(a.roleId);
    });

    for (const override of ordered) {
      const appliesToMember = override.roleId === null || heldRoleIds.includes(override.roleId);
      if (!appliesToMember) continue;
      if (override.effect === 'allow') granted.add(override.permission);
      else granted.delete(override.permission);
    }

    for (const override of space.permissionOverrides) {
      const differs = fromServer.has(override.permission) !== granted.has(override.permission);
      if (differs && !overridden.includes(override.permission)) overridden.push(override.permission);
    }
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
