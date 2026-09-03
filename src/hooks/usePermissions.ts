import { useMemo } from 'react';

import { serverById, spaceById } from '../data/servers';
import { displayRole, effectiveRoleIds, resolvePermissions } from '../state/permissions';
import { useStore } from '../state/store';
import { activeSpaceId, membershipOf, reputationOf, rolesForServer } from '../state/selectors';
import type { ID, PermissionKey, Role } from '../types/domain';

export interface PermissionView {
  can: (permission: PermissionKey) => boolean;
  /** permissions this space resolves differently from the server default */
  overridden: PermissionKey[];
  roles: Role[];
  /** the single role shown beside the member's name */
  displayRole?: Role;
  reputation: number;
  /** true while the interface is previewing a lower role */
  previewing: boolean;
}

/**
 * Permissions for the signed-in member in the active space.
 *
 * When `viewAsRoleId` is set the member's real roles are replaced by that one
 * role. Nothing else changes, so every gated control in the interface can be
 * checked against a lower role without signing in as somebody else.
 */
export function usePermissions(spaceIdOverride?: ID): PermissionView {
  const { state } = useStore();
  const serverId = state.activeServerId;
  const spaceId = spaceIdOverride ?? activeSpaceId(state);

  return useMemo(() => {
    const server = serverById(serverId);
    const space = spaceById(spaceId);
    const allRoles = rolesForServer(serverId);
    const reputation = reputationOf(state, state.currentMemberId, serverId);
    const realMembership = membershipOf(state.currentMemberId, serverId);

    const previewing = state.viewAsRoleId !== null;
    const membership = previewing
      ? realMembership && { ...realMembership, roleIds: [state.viewAsRoleId as ID] }
      : realMembership;

    const result = resolvePermissions({
      // Previewing a role must also drop owner privilege, or the preview shows
      // nothing useful in a server the member happens to own.
      memberId: previewing ? '__preview__' : state.currentMemberId,
      server,
      space,
      roles: allRoles,
      membership,
      reputation: previewing ? 0 : reputation,
    });

    const heldIds = effectiveRoleIds(membership, allRoles, previewing ? 0 : reputation);

    return {
      can: (permission: PermissionKey) => result.granted.has(permission),
      overridden: result.overridden,
      roles: allRoles.filter((r) => heldIds.includes(r.id)),
      displayRole: displayRole(heldIds, allRoles),
      reputation,
      previewing,
    };
  }, [serverId, spaceId, state]);
}

/** Roles and reputation for any member, used by profile cards and member lists. */
export function useMemberStanding(memberId: ID, serverIdOverride?: ID) {
  const { state } = useStore();
  const serverId = serverIdOverride ?? state.activeServerId;

  return useMemo(() => {
    const allRoles = rolesForServer(serverId);
    const membership = membershipOf(memberId, serverId);
    const reputation = reputationOf(state, memberId, serverId);
    const heldIds = effectiveRoleIds(membership, allRoles, reputation);
    return {
      roles: allRoles.filter((r) => heldIds.includes(r.id)).sort((a, b) => a.rank - b.rank),
      displayRole: displayRole(heldIds, allRoles),
      reputation,
      membership,
      isOwner: serverById(serverId).ownerId === memberId,
    };
  }, [memberId, serverId, state]);
}
