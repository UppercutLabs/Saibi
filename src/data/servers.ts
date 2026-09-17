import type { Server, Space } from '../types/domain';

/**
 * Servers and their spaces.
 *
 * A space's `permissionOverrides` array is empty for almost everything: the
 * default really is "inherit from the server". The two spaces that carry
 * overrides are the ones where the interface needs to show that the escape
 * hatch exists and what it costs.
 */
export const servers: Server[] = [
  {
    id: 'srv-hermes',
    name: 'Hermes Labs',
    tag: 'HL',
    description: 'The community around Hermes, the typed agent runtime.',
    iconColor: '#ef143e',
    bannerGradient: ['#3a1620', '#12070c'],
    activeThemeId: 'theme-ember',
    themeIds: ['theme-ember', 'theme-midnight', 'theme-fieldnote'],
    ownerId: 'm-marguerite',
    memberCount: 14208,
    onlineCount: 1642,
    primaryAction: { label: 'Ask for help', kind: 'space', targetId: 'sp-help', icon: 'lifebuoy' },
    terminology: {
      space: 'space',
      spacePlural: 'spaces',
      member: 'member',
      memberPlural: 'members',
      reputation: 'reputation',
    },
    repositoryIds: ['repo-hermes-core', 'repo-hermes-py', 'repo-hermes-eval'],
    categories: [
      { id: 'cat-start', name: 'Start here', spaceIds: ['sp-welcome', 'sp-announcements'] },
      { id: 'cat-community', name: 'Community', spaceIds: ['sp-general', 'sp-showcase', 'sp-introductions'] },
      { id: 'cat-support', name: 'Support', spaceIds: ['sp-help', 'sp-knowledge'] },
      { id: 'cat-dev', name: 'Development', spaceIds: ['sp-hermes-core', 'sp-hermes-py', 'sp-rfc'] },
      { id: 'cat-projects', name: 'Projects', spaceIds: ['sp-eval-harness'] },
      { id: 'cat-local', name: 'Local and events', spaceIds: ['sp-events', 'sp-london', 'sp-berlin'] },
      { id: 'cat-live', name: 'Live', spaceIds: ['sp-office-hours', 'sp-pairing', 'sp-stage'] },
    ],
  },
  {
    id: 'srv-halyard',
    name: 'Halyard',
    tag: 'HY',
    description: 'A small, boring HTTP framework for Rust.',
    iconColor: '#10736e',
    bannerGradient: ['#0e2b2b', '#080f11'],
    activeThemeId: 'theme-slate',
    themeIds: ['theme-slate', 'theme-midnight'],
    ownerId: 'm-elias',
    memberCount: 3806,
    onlineCount: 214,
    primaryAction: { label: 'Read the guide', kind: 'repo', targetId: 'repo-halyard', icon: 'code' },
    terminology: {
      space: 'room',
      spacePlural: 'rooms',
      member: 'member',
      memberPlural: 'members',
      reputation: 'standing',
    },
    repositoryIds: ['repo-halyard'],
    categories: [
      { id: 'cat-hal-main', name: 'Rooms', spaceIds: ['sp-hal-general', 'sp-hal-help'] },
      { id: 'cat-hal-dev', name: 'Development', spaceIds: ['sp-hal-repo'] },
    ],
  },
  {
    id: 'srv-tessel',
    name: 'Tessel Type',
    tag: 'TT',
    description: 'An independent type foundry and the people who use it.',
    iconColor: '#8b5cf6',
    bannerGradient: ['#241a3d', '#0d0916'],
    activeThemeId: 'theme-midnight',
    themeIds: ['theme-midnight', 'theme-fieldnote'],
    ownerId: 'm-bea',
    memberCount: 1120,
    onlineCount: 63,
    primaryAction: { label: 'Browse releases', kind: 'space', targetId: 'sp-tes-general', icon: 'sparkle' },
    terminology: {
      space: 'channel',
      spacePlural: 'channels',
      member: 'member',
      memberPlural: 'members',
      reputation: 'credit',
    },
    repositoryIds: [],
    categories: [{ id: 'cat-tes-main', name: 'Studio', spaceIds: ['sp-tes-general'] }],
  },
  {
    id: 'srv-bramble',
    name: 'Bramble',
    tag: 'BR',
    description: 'Local-first sync for people who have been burned by conflict resolution.',
    iconColor: '#12b886',
    bannerGradient: ['#0d2b22', '#06110e'],
    activeThemeId: 'theme-midnight',
    themeIds: ['theme-midnight'],
    ownerId: 'm-hana',
    memberCount: 742,
    onlineCount: 38,
    primaryAction: { label: 'Say hello', kind: 'space', targetId: 'sp-bra-general', icon: 'sparkle' },
    terminology: {
      space: 'space',
      spacePlural: 'spaces',
      member: 'member',
      memberPlural: 'members',
      reputation: 'reputation',
    },
    repositoryIds: [],
    categories: [{ id: 'cat-bra-main', name: 'General', spaceIds: ['sp-bra-general'] }],
  },
];

export const spaces: Space[] = [
  {
    id: 'sp-welcome',
    serverId: 'srv-hermes',
    type: 'chat',
    name: 'welcome',
    topic: 'Read this first. Everything else is optional.',
    // The one place the server's default "everyone can post" is narrowed.
    permissionOverrides: [
      { permission: 'message.send', roleId: null, effect: 'deny' },
      { permission: 'message.send', roleId: 'role-maintainer', effect: 'allow' },
    ],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
  {
    id: 'sp-announcements',
    serverId: 'srv-hermes',
    type: 'chat',
    name: 'announcements',
    topic: 'Releases, breaking changes and anything that will cost you an afternoon.',
    permissionOverrides: [
      { permission: 'message.send', roleId: null, effect: 'deny' },
      { permission: 'message.send', roleId: 'role-maintainer', effect: 'allow' },
    ],
    unread: { hasUnread: true, mentions: 0, count: 2 },
  },
  {
    id: 'sp-general',
    serverId: 'srv-hermes',
    type: 'chat',
    name: 'general',
    topic: 'Anything Hermes-adjacent. Support questions belong in the help forum.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 2, count: 31 },
  },
  {
    id: 'sp-showcase',
    serverId: 'srv-hermes',
    type: 'chat',
    name: 'showcase',
    topic: 'Show what you built. Screenshots and traces welcome.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 6 },
  },
  {
    id: 'sp-introductions',
    serverId: 'srv-hermes',
    type: 'chat',
    name: 'introductions',
    topic: 'New here? Say what you are building.',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
  {
    id: 'sp-help',
    serverId: 'srv-hermes',
    type: 'forum',
    name: 'help-forum',
    topic: 'One question per thread. The support agent answers alongside everyone else.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 1, count: 9 },
  },
  {
    id: 'sp-knowledge',
    serverId: 'srv-hermes',
    type: 'knowledge',
    name: 'knowledge-base',
    topic: 'Solved answers a moderator has reviewed and kept.',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
  {
    id: 'sp-hermes-core',
    serverId: 'srv-hermes',
    type: 'repository',
    name: 'hermes',
    topic: 'The runtime. Issues, reviews and the code itself.',
    repositoryId: 'repo-hermes-core',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 12 },
  },
  {
    id: 'sp-hermes-py',
    serverId: 'srv-hermes',
    type: 'repository',
    name: 'hermes-py',
    topic: 'Python bindings.',
    repositoryId: 'repo-hermes-py',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
  {
    id: 'sp-rfc',
    serverId: 'srv-hermes',
    type: 'chat',
    name: 'rfc-discussion',
    topic: 'Design proposals before they become pull requests.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 4 },
  },
  {
    id: 'sp-eval-harness',
    serverId: 'srv-hermes',
    type: 'project',
    name: 'eval-harness',
    topic: 'Making grader results reproducible before the 1.0 release.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 3 },
  },
  {
    id: 'sp-events',
    serverId: 'srv-hermes',
    type: 'event',
    name: 'events',
    topic: 'Everything happening in the next few weeks, everywhere.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 2 },
  },
  {
    id: 'sp-london',
    serverId: 'srv-hermes',
    type: 'chapter',
    name: 'london',
    topic: 'The London chapter. Run club on Tuesdays, breakfast on the last Friday.',
    chapterId: 'ch-london',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 8 },
  },
  {
    id: 'sp-berlin',
    serverId: 'srv-hermes',
    type: 'chapter',
    name: 'berlin',
    topic: 'The Berlin chapter. Build nights and one very long coworking table.',
    chapterId: 'ch-berlin',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
  {
    id: 'sp-office-hours',
    serverId: 'srv-hermes',
    type: 'audio',
    name: 'Office Hours',
    topic: 'Maintainers answering whatever turns up. Thursdays.',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
    room: {
      id: 'room-office',
      state: 'open',
      medium: 'audio',
      openedById: 'm-marguerite',
      openedAt: '2026-09-03T09:00:00Z',
      topic: 'Retry semantics, and whatever else turns up',
      capacity: 40,
      participants: [
        { memberId: 'm-marguerite', muted: false, videoOn: false, speaking: true, screenSharing: false, joinedAt: '2026-09-03T09:00:00Z' },
        { memberId: 'm-tobias', muted: false, videoOn: false, speaking: false, screenSharing: false, joinedAt: '2026-09-03T09:04:00Z' },
        { memberId: 'm-hana', muted: true, videoOn: false, speaking: false, screenSharing: false, joinedAt: '2026-09-03T09:11:00Z' },
        { memberId: 'm-theo', muted: true, videoOn: false, speaking: false, screenSharing: false, joinedAt: '2026-09-03T09:18:00Z' },
        { memberId: 'm-kwame', muted: true, videoOn: false, speaking: false, screenSharing: false, joinedAt: '2026-09-03T09:22:00Z' },
      ],
    },
  },
  {
    id: 'sp-pairing',
    serverId: 'srv-hermes',
    type: 'audio',
    name: 'Pairing Room',
    topic: 'Open it when you need it, close it when you are done.',
    // Anyone with Contributor and up may open this one, which the server
    // default does not allow. This is the space-level override in action.
    permissionOverrides: [{ permission: 'live.openRoom', roleId: 'role-contributor', effect: 'allow' }],
    unread: { hasUnread: false, mentions: 0, count: 0 },
    room: {
      id: 'room-pairing',
      state: 'closed',
      medium: 'audio',
      openedById: null,
      capacity: 8,
      participants: [],
    },
  },
  {
    id: 'sp-stage',
    serverId: 'srv-hermes',
    type: 'video',
    name: 'Main Stage',
    topic: 'Release walkthroughs and community talks.',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
    room: {
      id: 'room-stage',
      state: 'open',
      medium: 'video',
      openedById: 'm-priya',
      openedAt: '2026-09-03T10:30:00Z',
      topic: '0.9 migration walkthrough',
      capacity: 250,
      participants: [
        { memberId: 'm-priya', muted: false, videoOn: true, speaking: true, screenSharing: true, joinedAt: '2026-09-03T10:30:00Z' },
        { memberId: 'm-ilya', muted: false, videoOn: true, speaking: false, screenSharing: false, joinedAt: '2026-09-03T10:33:00Z' },
        { memberId: 'm-aoife', muted: true, videoOn: false, speaking: false, screenSharing: false, joinedAt: '2026-09-03T10:35:00Z' },
        { memberId: 'm-lucia', muted: true, videoOn: true, speaking: false, screenSharing: false, joinedAt: '2026-09-03T10:41:00Z' },
        { memberId: 'm-zainab', muted: true, videoOn: false, speaking: false, screenSharing: false, joinedAt: '2026-09-03T10:44:00Z' },
        { memberId: 'm-bea', muted: true, videoOn: false, speaking: false, screenSharing: false, joinedAt: '2026-09-03T10:47:00Z' },
      ],
    },
  },

  /* Halyard */
  {
    id: 'sp-hal-general',
    serverId: 'srv-halyard',
    type: 'chat',
    name: 'general',
    topic: 'Halyard talk. Routing arguments encouraged.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 5 },
  },
  {
    id: 'sp-hal-help',
    serverId: 'srv-halyard',
    type: 'forum',
    name: 'questions',
    topic: 'Ask about extractors, middleware and lifetimes.',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
  {
    id: 'sp-hal-repo',
    serverId: 'srv-halyard',
    type: 'repository',
    name: 'halyard',
    topic: 'The framework itself.',
    repositoryId: 'repo-halyard',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },

  /* Tessel and Bramble exist so server switching has somewhere real to go. */
  {
    id: 'sp-tes-general',
    serverId: 'srv-tessel',
    type: 'chat',
    name: 'studio',
    topic: 'Type releases, proofs and licensing questions.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 3 },
  },
  {
    id: 'sp-bra-general',
    serverId: 'srv-bramble',
    type: 'chat',
    name: 'general',
    topic: 'Local-first sync, CRDTs and merge horror stories.',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
];

export function replaceServersAndSpaces(nextServers: Server[], nextSpaces: Space[]) {
  servers.splice(0, servers.length, ...nextServers);
  spaces.splice(0, spaces.length, ...nextSpaces);
}

export function patchSpace(id: string, patch: Partial<Space>) {
  const index = spaces.findIndex((space) => space.id === id);
  if (index === -1) return;
  spaces[index] = { ...spaces[index], ...patch };
}

/**
 * Applies a space write to the client cache immediately. The Realtime event
 * that follows is still authoritative, but nobody should wait for a round trip
 * to see a channel they just created or moved.
 */
export function upsertSpace(space: Space, categoryId: string | null) {
  const index = spaces.findIndex((candidate) => candidate.id === space.id);
  if (index === -1) spaces.push(space);
  else spaces[index] = space;

  const server = servers.find((candidate) => candidate.id === space.serverId);
  if (!server) return;
  server.categories = server.categories.map((category) => {
    const withoutSpace = category.spaceIds.filter((id) => id !== space.id);
    return category.id === categoryId
      ? { ...category, spaceIds: [...withoutSpace, space.id] }
      : { ...category, spaceIds: withoutSpace };
  });
}

export function removeSpace(id: string) {
  const index = spaces.findIndex((space) => space.id === id);
  if (index === -1) return;
  const [removed] = spaces.splice(index, 1);
  const server = servers.find((candidate) => candidate.id === removed.serverId);
  if (!server) return;
  server.categories = server.categories.map((category) => ({
    ...category,
    spaceIds: category.spaceIds.filter((spaceId) => spaceId !== id),
  }));
}

export function patchServer(id: string, patch: Partial<Server>) {
  const index = servers.findIndex((server) => server.id === id);
  if (index === -1) return;
  servers[index] = { ...servers[index], ...patch };
}

export const serverById = (id: string): Server =>
  servers.find((s) => s.id === id) ?? servers[0];

export const spaceById = (id: string): Space | undefined => spaces.find((s) => s.id === id);
