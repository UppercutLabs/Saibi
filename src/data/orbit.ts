/**
 * Orbit — a client-side demo community shown to every signed-in member.
 *
 * Live hydrate replaces the Hermes-era fixtures with whatever the member
 * actually belongs to. Orbit is deliberately re-attached afterwards so the
 * concept community stays reachable without inventing a real membership row.
 * Nothing here is written back to Supabase; see `isOrbitSpace` / `isOrbitServer`.
 */

import type {
  ID,
  Member,
  Message,
  Role,
  Server,
  ServerMembership,
  Space,
  UnreadState,
} from '../types/domain';
import type { CommunitySnapshot } from '../adapters/communityMap';

export const ORBIT_SERVER_ID = 'srv-orbit';

export const orbitServer: Server = {
  id: ORBIT_SERVER_ID,
  name: 'Orbit',
  tag: 'OR',
  description: 'A fictional product community used to explore Saibi’s shape.',
  iconColor: '#4f5fef',
  bannerGradient: ['#1a2049', '#0b0d14'],
  activeThemeId: 'theme-midnight',
  themeIds: ['theme-midnight'],
  ownerId: 'm-orbit-jonah',
  memberCount: 4,
  onlineCount: 2,
  primaryAction: { label: 'Say hello', kind: 'space', targetId: 'sp-orbit-general', icon: 'sparkle' },
  terminology: {
    space: 'space',
    spacePlural: 'spaces',
    member: 'member',
    memberPlural: 'members',
    reputation: 'reputation',
  },
  repositoryIds: [],
  categories: [
    { id: 'cat-orbit-start', name: 'Start here', spaceIds: ['sp-orbit-welcome', 'sp-orbit-updates'] },
    { id: 'cat-orbit-community', name: 'Community', spaceIds: ['sp-orbit-general'] },
    { id: 'cat-orbit-local', name: 'Gatherings', spaceIds: ['sp-orbit-events'] },
  ],
};

export const orbitSpaces: Space[] = [
  {
    id: 'sp-orbit-welcome',
    serverId: ORBIT_SERVER_ID,
    type: 'chat',
    name: 'welcome',
    topic: 'What Orbit is, and how to find your way around.',
    permissionOverrides: [
      { permission: 'message.send', roleId: null, effect: 'deny' },
      { permission: 'message.send', roleId: 'role-orbit-founder', effect: 'allow' },
    ],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
  {
    id: 'sp-orbit-updates',
    serverId: ORBIT_SERVER_ID,
    type: 'chat',
    name: 'updates',
    topic: 'Founder notes and product stories. Read-only for members.',
    permissionOverrides: [
      { permission: 'message.send', roleId: null, effect: 'deny' },
      { permission: 'message.send', roleId: 'role-orbit-founder', effect: 'allow' },
    ],
    unread: { hasUnread: true, mentions: 0, count: 1 },
  },
  {
    id: 'sp-orbit-general',
    serverId: ORBIT_SERVER_ID,
    type: 'chat',
    name: 'general',
    topic: 'Anything Orbit-adjacent. Introduce yourself, share what you are making.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 3 },
  },
  {
    id: 'sp-orbit-events',
    serverId: ORBIT_SERVER_ID,
    type: 'event',
    name: 'gatherings',
    topic: 'Digital sessions and IRL meetups. Propose something, or just turn up.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 1 },
  },
];

export const orbitRoles: Role[] = [
  {
    id: 'role-orbit-founder',
    serverId: ORBIT_SERVER_ID,
    name: 'Founder',
    color: '#4f5fef',
    colorSecondary: '#4fd1e0',
    style: 'foil',
    rank: 0,
    hoisted: true,
    permissions: [
      'space.view',
      'manage.server',
      'manage.spaces',
      'manage.roles',
      'manage.theme',
      'moderate.messages',
      'moderate.members',
      'events.approve',
      'events.propose',
      'message.send',
      'message.pin',
      'message.react',
    ],
  },
  {
    id: 'role-orbit-member',
    serverId: ORBIT_SERVER_ID,
    name: 'Member',
    color: null,
    style: 'flat',
    rank: 9,
    hoisted: false,
    isDefault: true,
    earnedBy: 'Everyone who opens Orbit.',
    permissions: [
      'space.view',
      'message.send',
      'message.react',
      'events.propose',
      'live.connect',
      'live.speak',
    ],
  },
];

export const orbitMembers: Member[] = [
  {
    id: 'm-orbit-jonah',
    handle: 'jonah',
    displayName: 'Jonah Ellis',
    avatarColor: '#4f5fef',
    initials: 'JE',
    bio: 'Co-founder of Orbit. Based in Bristol.',
    location: 'Bristol',
    presence: 'online',
    joinedSaibi: '2024-06-12',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: 'cos-frame-orbit', bannerId: null, badgeIds: [] },
    achievements: [],
    showcaseStampIds: [],
    visibleServerIds: [ORBIT_SERVER_ID],
  },
  {
    id: 'm-orbit-maya',
    handle: 'maya',
    displayName: 'Maya Chen',
    avatarColor: '#f0a202',
    initials: 'MC',
    bio: 'Making things with Orbit. Weekly studio sessions.',
    location: 'London',
    presence: 'online',
    joinedSaibi: '2025-03-04',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    showcaseStampIds: [],
    visibleServerIds: [ORBIT_SERVER_ID],
  },
  {
    id: 'm-orbit-amara',
    handle: 'amara',
    displayName: 'Amara Okafor',
    avatarColor: '#ef476f',
    initials: 'AO',
    bio: 'Hosts the London chapter.',
    location: 'London',
    presence: 'idle',
    joinedSaibi: '2025-08-21',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    showcaseStampIds: [],
    visibleServerIds: [ORBIT_SERVER_ID],
  },
];

const fixtureMemberships: ServerMembership[] = [
  {
    memberId: 'm-orbit-jonah',
    serverId: ORBIT_SERVER_ID,
    roleIds: ['role-orbit-founder'],
    reputation: 2400,
    joinedOn: '2024-06-12',
  },
  {
    memberId: 'm-orbit-maya',
    serverId: ORBIT_SERVER_ID,
    roleIds: ['role-orbit-member'],
    reputation: 640,
    joinedOn: '2025-03-04',
  },
  {
    memberId: 'm-orbit-amara',
    serverId: ORBIT_SERVER_ID,
    roleIds: ['role-orbit-member'],
    reputation: 410,
    joinedOn: '2025-08-21',
  },
];

export const orbitMessages: Message[] = [
  {
    id: 'msg-orbit-w1',
    spaceId: 'sp-orbit-welcome',
    authorId: 'm-orbit-jonah',
    sentAt: '2025-06-12T10:00:00Z',
    body: 'Welcome to Orbit. This is a fictional community used to show what Saibi feels like for a product with people around it.\n\nStart in #general, read the latest note in #updates, and peek at #gatherings for what is coming up.',
    reactions: [{ emoji: '👋', memberIds: ['m-orbit-maya', 'm-orbit-amara'] }],
    pinned: true,
  },
  {
    id: 'msg-orbit-u1',
    spaceId: 'sp-orbit-updates',
    authorId: 'm-orbit-jonah',
    sentAt: '2026-09-02T09:30:00Z',
    body: "**Your best ideas rarely happen alone.**\n\nOver the last month we have watched you use Orbit for studio sessions, London meetups and shared projects. Friday's demo is a first look at that last piece — come if you can.",
    reactions: [
      { emoji: '✨', memberIds: ['m-orbit-maya', 'm-orbit-amara'] },
      { emoji: '❤️', memberIds: ['m-orbit-maya'] },
    ],
    pinned: true,
  },
  {
    id: 'msg-orbit-g1',
    spaceId: 'sp-orbit-general',
    authorId: 'm-orbit-maya',
    sentAt: '2026-09-03T08:40:00Z',
    body: 'Morning. Taking Field Notes into Friday’s shared-projects demo — anyone else bringing something half-finished on purpose?',
    reactions: [{ emoji: '🙌', memberIds: ['m-orbit-jonah'] }],
  },
  {
    id: 'msg-orbit-g2',
    spaceId: 'sp-orbit-general',
    authorId: 'm-orbit-jonah',
    sentAt: '2026-09-03T08:52:00Z',
    body: 'Half-finished is the point. Bring the awkward middle, not the polished ending.',
    reactions: [{ emoji: '👍', memberIds: ['m-orbit-maya', 'm-orbit-amara'] }],
  },
  {
    id: 'msg-orbit-g3',
    spaceId: 'sp-orbit-general',
    authorId: 'm-orbit-amara',
    sentAt: '2026-09-03T09:05:00Z',
    body: 'London meetup is still open for the 24th if anyone local wants a seat. Shoreditch, bring something you are making or just come talk.',
    reactions: [],
  },
];

export function isOrbitServer(serverId: ID | null | undefined): boolean {
  return serverId === ORBIT_SERVER_ID;
}

export function isOrbitSpace(spaceId: ID | null | undefined): boolean {
  return Boolean(spaceId && orbitSpaces.some((space) => space.id === spaceId));
}

function orbitUnread(): Record<ID, UnreadState> {
  return Object.fromEntries(orbitSpaces.map((space) => [space.id, space.unread]));
}

/**
 * Re-attaches Orbit after a live hydrate (or onto an empty snapshot) so every
 * signed-in member can open it. Skips if a live server already claims the id.
 */
export function attachOrbitDemo(snapshot: CommunitySnapshot): CommunitySnapshot {
  if (snapshot.servers.some((server) => server.id === ORBIT_SERVER_ID)) return snapshot;

  const you: ServerMembership = {
    memberId: snapshot.currentMemberId,
    serverId: ORBIT_SERVER_ID,
    roleIds: ['role-orbit-member'],
    reputation: 0,
    joinedOn: new Date().toISOString().slice(0, 10),
  };

  const knownIds = new Set(snapshot.members.map((member) => member.id));
  const members = [
    ...snapshot.members.map((member) =>
      member.id === snapshot.currentMemberId
        ? {
            ...member,
            visibleServerIds: member.visibleServerIds.includes(ORBIT_SERVER_ID)
              ? member.visibleServerIds
              : [...member.visibleServerIds, ORBIT_SERVER_ID],
          }
        : member,
    ),
    ...orbitMembers.filter((member) => !knownIds.has(member.id)),
  ];

  const memberCount = 1 + fixtureMemberships.length;

  return {
    ...snapshot,
    members,
    servers: [
      ...snapshot.servers,
      { ...orbitServer, memberCount, onlineCount: Math.min(memberCount, orbitServer.onlineCount) },
    ],
    spaces: [...snapshot.spaces, ...orbitSpaces],
    memberships: [...snapshot.memberships, ...fixtureMemberships, you],
    roles: [...snapshot.roles, ...orbitRoles],
    messages: [...snapshot.messages, ...orbitMessages],
    activeServerId: snapshot.activeServerId || ORBIT_SERVER_ID,
    activeSpaceIdByServer: {
      ...snapshot.activeSpaceIdByServer,
      [ORBIT_SERVER_ID]: 'sp-orbit-general',
    },
    activeThemeByServer: {
      ...snapshot.activeThemeByServer,
      [ORBIT_SERVER_ID]: 'theme-midnight',
    },
    unread: { ...snapshot.unread, ...orbitUnread() },
  };
}
