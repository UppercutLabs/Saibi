import { memberships, roles } from '../data/roles';
import { spaces as spaceFixtures } from '../data/servers';
import type { ID, PresenceState, Space } from '../types/domain';
import type { AppState } from './appState';

/** Derived reads over app state. Kept apart from the reducer so both stay small. */
export const activeSpaceId = (state: AppState): ID =>
  state.activeSpaceIdByServer[state.activeServerId];

export const spacesForServer = (serverId: ID): Space[] =>
  spaceFixtures.filter((s) => s.serverId === serverId);

export const projectForSpace = (state: AppState, spaceId: ID) =>
  state.projects.find((project) => project.spaceId === spaceId);

/**
 * Presence comes off the Realtime channel, not the profile row. Anybody the
 * channel has not reported is offline — which is the honest answer, and the
 * reason the member list used to show every single person as online.
 */
export const presenceOf = (state: AppState, memberId: ID): PresenceState =>
  state.presence[memberId] ?? 'offline';

export const reputationOf = (state: AppState, memberId: ID, serverId = state.activeServerId): number =>
  state.reputation[serverId]?.[memberId] ?? 0;

export const membershipOf = (memberId: ID, serverId: ID) =>
  memberships.find((m) => m.memberId === memberId && m.serverId === serverId);

export const rolesForServer = (serverId: ID) => roles.filter((r) => r.serverId === serverId);
