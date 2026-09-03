import { projects } from '../data/events';
import { memberships, roles } from '../data/roles';
import { spaces as spaceFixtures } from '../data/servers';
import type { ID, Space } from '../types/domain';
import type { AppState } from './appState';

/** Derived reads over app state. Kept apart from the reducer so both stay small. */
export const activeSpaceId = (state: AppState): ID =>
  state.activeSpaceIdByServer[state.activeServerId];

export const spacesForServer = (serverId: ID): Space[] =>
  spaceFixtures.filter((s) => s.serverId === serverId);

export const projectForSpace = (spaceId: ID) => projects.find((p) => p.spaceId === spaceId);

export const reputationOf = (state: AppState, memberId: ID, serverId = state.activeServerId): number =>
  state.reputation[serverId]?.[memberId] ?? 0;

export const membershipOf = (memberId: ID, serverId: ID) =>
  memberships.find((m) => m.memberId === memberId && m.serverId === serverId);

export const rolesForServer = (serverId: ID) => roles.filter((r) => r.serverId === serverId);
