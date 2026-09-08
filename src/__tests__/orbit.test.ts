import { describe, expect, it } from 'vitest';

import type { CommunitySnapshot } from '../adapters/communityMap';
import { connectedRepositoryContent, githubConnection, productChanges } from '../adapters/github-app';
import { createCommunityUpdate, loadCommunityUpdates } from '../adapters/updates';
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

  it('populates conversations and occupied rooms with existing members and spaces', () => {
    const next = attachOrbitDemo(empty());
    const members = new Set(next.members.map((member) => member.id));
    const spaces = new Set(next.spaces.map((space) => space.id));
    expect(next.members.length).toBeGreaterThanOrEqual(30);
    expect(next.messages.length).toBeGreaterThanOrEqual(50);
    expect(next.spaces.length).toBeGreaterThanOrEqual(14);
    for (const message of next.messages) {
      expect(message.authorId !== null && members.has(message.authorId)).toBe(true);
      expect(message.spaceId !== null && spaces.has(message.spaceId)).toBe(true);
    }
    expect(Object.keys(next.rooms)).toHaveLength(3);
    for (const [spaceId, room] of Object.entries(next.rooms)) {
      expect(spaces.has(spaceId)).toBe(true);
      expect(room.participants.length).toBeGreaterThanOrEqual(3);
      for (const participant of room.participants) {
        expect(members.has(participant.memberId)).toBe(true);
      }
    }
  });

  it('contains a complete founder demo across product, support and belonging', () => {
    const next = attachOrbitDemo(empty('founder-demo'));
    const orbit = next.servers.find((server) => server.id === ORBIT_SERVER_ID);
    const spaceTypes = new Set(
      next.spaces.filter((space) => space.serverId === ORBIT_SERVER_ID).map((space) => space.type),
    );

    expect(orbit?.ownerId).toBe('founder-demo');
    expect(next.memberships.find((membership) => membership.memberId === 'founder-demo')?.roleIds)
      .toContain('role-orbit-founder');
    expect(next.activeSpaceIdByServer[ORBIT_SERVER_ID]).toBe('sp-orbit-home');
    for (const type of ['home', 'updates', 'repository', 'project', 'forum', 'knowledge', 'event']) {
      expect(spaceTypes.has(type as never)).toBe(true);
    }
    expect(next.repositories.some((repository) => repository.id === 'repo-orbit-app')).toBe(true);
    expect(next.questions.some((question) => question.spaceId === 'sp-orbit-support')).toBe(true);
    expect(next.articles?.some((article) => article.serverId === ORBIT_SERVER_ID)).toBe(true);
    expect(next.projects.some((project) => project.spaceId === 'sp-orbit-roadmap')).toBe(true);
    expect(next.passport['founder-demo']).toHaveLength(3);
    expect(next.messages.some((message) => message.id === 'msg-orbit-review' && message.code)).toBe(true);
  });

  it('keeps the private repository and product-update demo self-contained', async () => {
    const status = await githubConnection(ORBIT_SERVER_ID);
    const changes = await productChanges(ORBIT_SERVER_ID, 7_100_042, 'pulls');
    const repository = await connectedRepositoryContent(
      ORBIT_SERVER_ID,
      'sp-orbit-repository',
      7_100_042,
    );
    const update = await createCommunityUpdate({
      serverId: ORBIT_SERVER_ID,
      authorId: 'founder-demo',
      title: 'Demo release',
      body: 'A founder note with product context.',
      audience: 'everyone',
      status: 'published',
      githubChanges: changes.changes,
    });

    expect(status.connection?.status).toBe('connected');
    expect(changes.changes[0]?.private).toBe(true);
    expect(repository.files.length).toBeGreaterThan(0);
    expect((await loadCommunityUpdates(ORBIT_SERVER_ID)).map((item) => item.id)).toContain(update.id);
  });
});
