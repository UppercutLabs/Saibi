import { describe, expect, it } from 'vitest';

import type { CommunitySnapshot } from '../adapters/communityMap';
import {
  ORBIT_SERVER_ID,
  attachOrbitDemo,
  isOrbitServer,
  isOrbitSpace,
} from '../data/orbit';

function empty(userId = 'user-1'): CommunitySnapshot {
  return {
    currentMemberId: userId,
    members: [
      {
        id: userId,
        handle: 'you',
        displayName: 'You',
        avatarColor: '#4f5fef',
        initials: 'YO',
        bio: '',
        presence: 'online',
        joinedSaibi: '2026-09-01',
        pinnedRepositoryIds: [],
        cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
        achievements: [],
        showcaseStampIds: [],
        visibleServerIds: [],
      },
    ],
    servers: [],
    spaces: [],
    memberships: [],
    messages: [],
    activeServerId: '',
    activeSpaceIdByServer: {},
    activeThemeByServer: {},
    unread: {},
    reads: {},
    reputation: {},
    roles: [],
    ledger: [],
    questions: [],
    chapters: [],
    events: [],
    projects: [],
    repositories: [],
    cosmetics: [],
    themes: [],
    rooms: {},
    rsvps: {},
    agents: {},
    stamps: [],
    passport: {},
    showcaseStampIds: [],
    equipped: { frameId: null, bannerId: null, badgeIds: [] },
  };
}

describe('Orbit demo', () => {
  it('attaches Orbit for every member, including an empty snapshot', () => {
    const next = attachOrbitDemo(empty('user-42'));
    expect(next.servers.map((s) => s.id)).toContain(ORBIT_SERVER_ID);
    expect(next.spaces.some((s) => s.serverId === ORBIT_SERVER_ID)).toBe(true);
    expect(next.spaces.some((s) => s.id === 'sp-orbit-general')).toBe(true);
    expect(
      next.memberships.some((m) => m.memberId === 'user-42' && m.serverId === ORBIT_SERVER_ID),
    ).toBe(true);
    expect(next.activeServerId).toBe(ORBIT_SERVER_ID);
    expect(next.members.find((m) => m.id === 'user-42')?.visibleServerIds).toContain(ORBIT_SERVER_ID);
  });

  it('does not duplicate Orbit when it is already present', () => {
    const once = attachOrbitDemo(empty());
    const twice = attachOrbitDemo(once);
    expect(twice.servers.filter((s) => s.id === ORBIT_SERVER_ID)).toHaveLength(1);
  });

  it('recognises Orbit ids', () => {
    expect(isOrbitServer(ORBIT_SERVER_ID)).toBe(true);
    expect(isOrbitServer('srv-saibi')).toBe(false);
    expect(isOrbitSpace('sp-orbit-general')).toBe(true);
    expect(isOrbitSpace('sp-general')).toBe(false);
  });
});
