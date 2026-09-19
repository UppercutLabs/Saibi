/**
 * A role's access to a space, as three states.
 *
 * The underlying model is two permissions — `space.view` and `message.send` —
 * resolved per space per role. This module is the only place that translates
 * between the two, so the per-space permission editor and the per-role space
 * matrix cannot drift into disagreeing about what a given set of overrides
 * means.
 */

import { applySpaceOverrides } from './permissions';

import type {
  PermissionOverride,
  Role,
  Space,
  SpaceAccess,
} from '../types/domain';

/**
 * Enough of a space to answer the question. Both readers below only ever look
 * at the overrides, so an editor holding unsaved ones can ask about those
 * instead of having to write them to a space first.
 */
type HasOverrides = Pick<Space, 'permissionOverrides'>;

/**
 * What a role can do in a space today.
 *
 * With no override the answer comes from the role's own server permissions,
 * which is what makes "inherit" the real default: a space nobody has touched
 * resolves to exactly what the server grants.
 */
export function accessFor(space: HasOverrides, role: Role): SpaceAccess {
  const granted = applySpaceOverrides(role.permissions, space.permissionOverrides ?? [], [role], [role.id]);
  if (!granted.has('space.view')) return 'none';
  return granted.has('message.send') ? 'write' : 'read';
}

/**
 * The overrides a space should carry to give this role that access.
 *
 * Explicit on both permissions rather than clearing back to inheritance: a
 * choice made in this matrix should survive the role's server permissions
 * changing underneath it, which is the behaviour somebody setting "read only"
 * on a space is asking for.
 */
export function withAccess(
  space: HasOverrides,
  role: Role,
  access: SpaceAccess,
): PermissionOverride[] {
  const kept = (space.permissionOverrides ?? []).filter(
    (o) =>
      o.roleId !== role.id ||
      (o.permission !== 'space.view' && o.permission !== 'message.send'),
  );

  if (access === 'none') {
    return [...kept, { permission: 'space.view', roleId: role.id, effect: 'deny' }];
  }

  return [
    ...kept,
    { permission: 'space.view', roleId: role.id, effect: 'allow' },
    {
      permission: 'message.send',
      roleId: role.id,
      effect: access === 'write' ? 'allow' : 'deny',
    },
  ];
}

/**
 * Whether a space is restricted at all — anybody denied, or @everyone denied.
 *
 * Drives the lock beside a space's name, so a private channel is visibly
 * private to the people who can see it rather than looking like any other.
 */
export function isRestricted(space: Space): boolean {
  return (space.permissionOverrides ?? []).some(
    (o) => o.permission === 'space.view' && o.effect === 'deny',
  );
}

/** Roles that keep access when a space is made private. */
export function rolesWithAccess(space: Space, roles: Role[]): Role[] {
  return roles.filter((role) => accessFor(space, role) !== 'none');
}
