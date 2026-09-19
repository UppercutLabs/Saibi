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
  LiveRoom,
  CommunityEvent,
  Chapter,
} from '../types/domain';
import { people as conceptPeople, conversation } from '../components/concept/conceptData';
import type { CommunitySnapshot } from '../adapters/communityMap';
import {
  orbitArticles,
  orbitPassportFor,
  orbitProjects,
  orbitQuestions,
  orbitRepository,
  orbitStamps,
} from './orbitContent';

import { ORBIT_SERVER_ID } from './orbitIdentity';
export { ORBIT_SERVER_ID, isOrbitServer, isOrbitSpace } from './orbitIdentity';

export const orbitServer: Server = {
  id: ORBIT_SERVER_ID,
  name: 'Orbit',
  tag: 'OR',
  iconUrl: '/concept/communities/orbit.svg',
  description: 'A fictional product community used to explore Saibi’s shape.',
  iconColor: '#4f5fef',
  bannerGradient: ['#1a2049', '#0b0d14'],
  activeThemeId: 'theme-midnight',
  themeIds: ['theme-midnight'],
  ownerId: 'm-orbit-jonah',
  memberCount: 2847,
  onlineCount: 128,
  primaryAction: {
    label: 'Say hello',
    kind: 'space',
    targetId: 'sp-orbit-general',
    icon: 'sparkle',
  },
  terminology: {
    space: 'space',
    spacePlural: 'spaces',
    member: 'member',
    memberPlural: 'members',
    reputation: 'reputation',
  },
  repositoryIds: ['repo-orbit-app'],
  categories: [
    {
      id: 'cat-orbit-start',
      name: 'Start here',
      spaceIds: ['sp-orbit-home', 'sp-orbit-updates', 'sp-orbit-welcome'],
    },
    {
      id: 'cat-orbit-community',
      name: 'Community',
      spaceIds: [
        'sp-orbit-general',
        'sp-orbit-introductions',
        'sp-orbit-showcase',
        'sp-orbit-little-wins',
      ],
    },
    {
      id: 'cat-orbit-product',
      name: 'Around the product',
      spaceIds: [
        'sp-orbit-repository',
        'sp-orbit-roadmap',
        'sp-orbit-feedback',
        'sp-orbit-support',
        'sp-orbit-knowledge',
        'sp-orbit-help',
      ],
    },
    {
      id: 'cat-orbit-local',
      name: 'Closer to home',
      spaceIds: ['sp-orbit-events', 'sp-orbit-london', 'sp-orbit-berlin'],
    },
    {
      id: 'cat-orbit-voice',
      name: 'Hang out',
      spaceIds: ['sp-orbit-studio', 'sp-orbit-quiet', 'sp-orbit-screening'],
    },
  ],
};

export const orbitSpaces: Space[] = [
  {
    id: 'sp-orbit-home',
    serverId: ORBIT_SERVER_ID,
    type: 'home',
    name: 'community-home',
    topic: 'Everything worth returning for, in one place.',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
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
    type: 'updates',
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
  {
    id: 'sp-orbit-repository',
    serverId: ORBIT_SERVER_ID,
    type: 'repository',
    name: 'orbit-repository',
    topic: 'The private repository, active work and the code behind each release.',
    repositoryId: orbitRepository.id,
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 2 },
  },
  {
    id: 'sp-orbit-roadmap',
    serverId: ORBIT_SERVER_ID,
    type: 'project',
    name: 'product-roadmap',
    topic: 'What the team is building and where members can take part.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 0, count: 1 },
  },
  {
    id: 'sp-orbit-support',
    serverId: ORBIT_SERVER_ID,
    type: 'forum',
    name: 'support',
    topic: 'Questions become answers, and the best answers become lasting knowledge.',
    permissionOverrides: [],
    unread: { hasUnread: true, mentions: 1, count: 3 },
  },
  {
    id: 'sp-orbit-knowledge',
    serverId: ORBIT_SERVER_ID,
    type: 'knowledge',
    name: 'knowledge-base',
    topic: 'Trusted answers shaped by the team and community.',
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  },
];

const extraSpaces: [string, string, string, Space['type']][] = [
  [
    'introductions',
    'say-hello',
    'New faces, familiar welcomes. Tell us what brought you here.',
    'chat',
  ],
  [
    'showcase',
    'made-with-orbit',
    'Finished things, unfinished things and brave first attempts.',
    'chat',
  ],
  ['little-wins', 'little-wins', 'The small things count. What went right today?', 'chat'],
  [
    'feedback',
    'ideas-and-feedback',
    'Share what is working and what could feel better. The team is listening.',
    'chat',
  ],
  ['help', 'ask-the-community', 'A little stuck? Ask your people.', 'chat'],
  [
    'london',
    'london',
    'Coffee, creative work and familiar faces. Next meetup: 24 September.',
    'chat',
  ],
  ['berlin', 'berlin', 'The Berlin chapter. Come for a coffee, stay for the conversation.', 'chat'],
  [
    'studio',
    'The studio',
    'Making things together. Drop in for some company. Demo participants; no audio media.',
    'audio',
  ],
  [
    'quiet',
    'Quiet company',
    'A shared working session. Demo participants; no audio media.',
    'audio',
  ],
  [
    'screening',
    'Show & tell',
    'A room for sharing what you have made. Demo participants; no video media.',
    'video',
  ],
];
orbitSpaces.push(
  ...extraSpaces.map(
    ([id, name, topic, type], i): Space => ({
      id: `sp-orbit-${id}`,
      serverId: ORBIT_SERVER_ID,
      name,
      topic,
      type,
      permissionOverrides: [],
      unread: { hasUnread: i < 7, mentions: i === 0 ? 2 : 0, count: i < 7 ? 3 + i : 0 },
    }),
  ),
);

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
      'events.checkIn',
      'events.manageHosts',
      'message.send',
      'message.attach',
      'message.pin',
      'message.react',
      'knowledge.promote',
      'knowledge.edit',
      'solution.markAny',
      'live.connect',
      'live.speak',
      'live.video',
      'live.openRoom',
      'live.moderate',
      'repo.link',
      'repo.comment',
      'repo.viewPrivate',
      'reputation.award',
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

// Six generated fictional portraits anchor the people who recur in the story.
for (const member of orbitMembers) {
  const person = conceptPeople.find((p) => p.name === member.displayName);
  if (person) {
    member.avatarUrl = `/concept/portraits/${person.photo}.webp`;
    member.statusText = person.status;
  }
}
for (const person of conceptPeople.slice(3))
  orbitMembers.push({
    id: `m-orbit-${person.photo}`,
    handle: person.photo,
    displayName: person.name,
    avatarColor: '#6b7daf',
    avatarUrl: `/concept/portraits/${person.photo}.webp`,
    initials: person.initials,
    bio: person.role,
    location: person.photo === 'leo' ? 'Barcelona' : 'London',
    presence: 'online',
    statusText: person.status,
    joinedSaibi: '2024-04-12',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    showcaseStampIds: [],
    visibleServerIds: [ORBIT_SERVER_ID],
  });
const regulars = [
  'Nora Bennett',
  'Theo Laurent',
  'Sofia Rossi',
  'Jun Park',
  'Aisha Hassan',
  'Oliver Grant',
  'Freya Lind',
  'Sam Rivera',
  'Ines Costa',
  'Ben Okeke',
  'Clara Weber',
  'Ravi Mehta',
  'Noah Brooks',
  'Zoe Laurent',
  'Alex Kim',
  'Dina Farouk',
  'Felix Braun',
  'Lena Novak',
  'Kai Williams',
  'Rosa Silva',
  'Max Turner',
  'Tessa Reed',
  'Arun Patel',
  'Nina Berg',
];
regulars.forEach((name, i) =>
  orbitMembers.push({
    id: `m-orbit-regular-${i}`,
    handle: name.toLowerCase().replace(' ', '.'),
    displayName: name,
    initials: name
      .split(' ')
      .map((n) => n[0])
      .join(''),
    avatarColor: ['#758aaa', '#ad877e', '#83a695', '#a291b0'][i % 4],
    avatarUrl: `/concept/portraits/regular-${i}.svg`,
    bio: [
      'Here for the people and the little creative rituals.',
      'Making room for ideas since 2024.',
      'Orbit became part of my everyday.',
      'A familiar face at the studio sessions.',
    ][i % 4],
    location: ['London', 'Berlin', 'Bristol', 'Amsterdam', 'Lisbon', 'Copenhagen'][i % 6],
    presence: i < 16 ? 'online' : i < 20 ? 'idle' : 'offline',
    statusText: [
      'Working on a side project',
      'Coffee, then ideas',
      'Around for a chat',
      'Back after lunch',
    ][i % 4],
    joinedSaibi: `2024-${String((i % 12) + 1).padStart(2, '0')}-12`,
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    showcaseStampIds: [],
    visibleServerIds: [ORBIT_SERVER_ID],
  }),
);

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

fixtureMemberships.push(
  ...orbitMembers
    .slice(3)
    .map(
      (member, i): ServerMembership => ({
        memberId: member.id,
        serverId: ORBIT_SERVER_ID,
        roleIds: ['role-orbit-member'],
        reputation: 80 + ((i * 83) % 900),
        joinedOn: member.joinedSaibi,
      }),
    ),
);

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
  {
    id: 'msg-orbit-review',
    spaceId: 'sp-orbit-feedback',
    authorId: 'm-orbit-maya',
    sentAt: '2026-09-08T08:12:00Z',
    body: 'Could use another pair of eyes on the reconnect path before we ship this. I left the optimistic item in place so the collection never jumps.',
    code: {
      filename: 'useCollectionSync.ts',
      language: 'typescript',
      startLine: 18,
      repositoryId: orbitRepository.id,
      path: 'src/collections/useCollectionSync.ts',
      code: orbitRepository.files[0]?.code ?? '',
    },
    reactions: [{ emoji: '👀', memberIds: ['m-orbit-jonah', 'm-orbit-amara'] }],
  },
];

const personId = (index: number) => `m-orbit-${conceptPeople[index].photo}`;
orbitMessages.push(
  ...conversation.map(
    (m, i): Message => ({
      id: `msg-orbit-lounge-${i}`,
      spaceId: 'sp-orbit-general',
      authorId: personId(m.person),
      sentAt: `2026-09-${i < 4 ? '03' : '04'}T${i < 4 ? '16' : '09'}:${String(10 + i * 3).padStart(2, '0')}:00Z`,
      body: m.text,
      reactions: m.reactions
        ? [{ emoji: '❤️', memberIds: orbitMembers.slice(0, 3 + (i % 6)).map((p) => p.id) }]
        : [],
    }),
  ),
);
const channelStories: Record<string, string[]> = {
  introductions: [
    'Hello! I’m Nora, a designer in London. Finally joining after watching the last three studio sessions.',
    'Welcome Nora! Those sessions are what brought me here too.',
    'I found Orbit through a friend and stayed for the very good book recommendations.',
    'New from Berlin. Is there a local group here?',
    'There is! The Berlin space has our next coffee morning.',
    'Love seeing this place grow. A lot of very familiar names now.',
  ],
  showcase: [
    'A small thing I made this weekend: a weekly creative journal, finally out of my drafts.',
    'The best part of seeing everyone’s projects is how different they all are.',
    'Sharing the messy middle this time. An illustrated Barcelona guide is taking shape.',
    'The studio session convinced me to stop waiting for it to be perfect.',
    'I made a little reading collection in Orbit. Happy to share the structure if useful.',
    'Field Notes is getting another page today. Your comments last week gave me the push.',
  ],
  'little-wins': [
    'I opened the project. That is the entire win today.',
    'That counts. Honestly, sometimes that is the hard part.',
    'Sent the first version to a friend instead of polishing it for another week.',
    'Had my first conversation at a meetup where I knew nobody.',
    'Three weeks of keeping a small creative habit. Feeling pretty good.',
    'Thanks for making this a place where small things are worth celebrating.',
  ],
  feedback: [
    'It would be lovely to invite someone into an idea before it looks finished.',
    'Yes! I keep taking screenshots when I really want to share the context.',
    'The team has been talking about exactly this. We have an early look coming soon.',
    'I appreciate hearing why something changed as much as seeing the changelog.',
    'The quieter project view is a small change that made a big difference for me.',
    'We collected the themes from this conversation for Friday’s demo. Thanks for being so thoughtful.',
  ],
  help: [
    'Does anyone have a nice way of organising a collection that keeps growing?',
    'I keep a small favourites section and archive the rest at the end of each month.',
    'That sounds much more manageable than my current seventeen categories.',
    'You can also search by the words you remember from a note. That’s usually how I find things.',
    'Tried this and it helped. Thank you!',
    'Glad it worked. Bring the collection to a studio session sometime.',
  ],
  london: [
    'Good seeing everyone last night. Same time next month?',
    'Absolutely. I came for the coffee and left with three ideas.',
    'Shoreditch on the 24th. I’ll post the final details here nearer the time.',
    'Is it okay to bring a friend who hasn’t tried Orbit?',
    'Of course. Curiosity is enough.',
    'Already looking forward to seeing the familiar faces again.',
  ],
  berlin: [
    'Berlin people, who’s around for a coffee next Saturday?',
    'I’m in. Somewhere we can bring notebooks?',
    'The place by the canal has a good big table.',
    'Perfect. The last one turned into a very nice afternoon.',
    'First time joining. Looking forward to meeting you all.',
    'We’ll save you a seat. No need to bring a polished project.',
  ],
};
Object.entries(channelStories).forEach(([channel, lines], c) =>
  lines.forEach((body, i) =>
    orbitMessages.push({
      id: `msg-orbit-${channel}-${i}`,
      spaceId: `sp-orbit-${channel}`,
      authorId: i === 2 ? 'm-orbit-jonah' : orbitMembers[(c * 3 + i) % orbitMembers.length].id,
      sentAt: `2026-09-0${1 + (i % 4)}T${String(9 + i).padStart(2, '0')}:24:00Z`,
      body,
      reactions:
        i % 2 === 0
          ? [{ emoji: '🙌', memberIds: orbitMembers.slice(1, 4 + i).map((m) => m.id) }]
          : [],
    }),
  ),
);
const orbitRooms: Record<ID, LiveRoom> = Object.fromEntries(
  [
    ['studio', [2, 3, 5]],
    ['quiet', [0, 4, 6, 8, 10, 12]],
    ['screening', [1, 7, 9, 11]],
  ].map(([key, indices]) => {
    const room = key as string;
    return [
      `sp-orbit-${room}`,
      {
        id: `room-orbit-${room}`,
        state: 'open',
        openedById: 'm-orbit-jonah',
        openedAt: '2026-09-04T08:00:00Z',
        medium: room === 'screening' ? 'video' : 'audio',
        capacity: 20,
        participants: (indices as number[]).map((i, n) => ({
          memberId: orbitMembers[i].id,
          muted: room === 'quiet',
          videoOn: room === 'screening',
          speaking: n === 0 && room !== 'quiet',
          screenSharing: room === 'screening' && n === 0,
          joinedAt: '2026-09-04T08:30:00Z',
        })),
      } as LiveRoom,
    ];
  }),
);
const orbitChapters: Chapter[] = [
  {
    id: 'chapter-orbit-london',
    serverId: ORBIT_SERVER_ID,
    name: 'Orbit London',
    city: 'London',
    country: 'UK',
    memberCount: 214,
    ambassadorIds: ['m-orbit-amara'],
    spaceId: 'sp-orbit-london',
    foundedOn: '2024-04-18',
  },
  {
    id: 'chapter-orbit-berlin',
    serverId: ORBIT_SERVER_ID,
    name: 'Orbit Berlin',
    city: 'Berlin',
    country: 'Germany',
    memberCount: 96,
    ambassadorIds: ['m-orbit-eli'],
    spaceId: 'sp-orbit-berlin',
    foundedOn: '2024-10-12',
  },
];
const orbitEvents: CommunityEvent[] = [
  ['preview', 'A first look, together.', '2026-09-18T16:00:00Z', 'Online · Orbit Sessions'],
  ['london', 'Orbit, offline. London edition.', '2026-09-24T17:30:00Z', 'Shoreditch, London'],
  ['studio-aug', 'August studio session', '2026-08-28T16:00:00Z', 'Online · Orbit Sessions'],
  ['london-aug', 'A summer evening with Orbit', '2026-08-20T17:30:00Z', 'Shoreditch, London'],
].map(([id, title, startsAt, venue], i) => ({
  id: `event-orbit-${id}`,
  serverId: ORBIT_SERVER_ID,
  chapterId: id.includes('london') ? 'chapter-orbit-london' : undefined,
  title,
  summary: [
    'An early demo and an honest conversation with the people building Orbit.',
    'Bring something you are making, or just come for the conversation.',
    'Maya shared Field Notes. Twenty-six people made a little time for each other.',
    'Coffee, creative projects and a few new friends.',
  ][i],
  blueprint: i % 2 ? 'coworking' : 'talk',
  hostId: i % 2 ? 'm-orbit-amara' : 'm-orbit-jonah',
  ambassadorIds: ['m-orbit-amara'],
  startsAt,
  durationMinutes: 60,
  venue,
  address: i % 2 ? 'Shoreditch, London' : 'Digital community gathering',
  capacity: 60,
  attendeeIds: orbitMembers.slice(0, i < 2 ? 18 : 26).map((m) => m.id),
  waitlistIds: [],
  attendedIds: i < 2 ? [] : orbitMembers.slice(0, 26).map((m) => m.id),
  proposalStatus: 'approved',
  proposedById: 'm-orbit-amara',
  approvedById: 'm-orbit-jonah',
  recurrence: { rule: 'Monthly', occurrences: 18 },
  coverGradient: i % 2 ? ['#624055', '#b67d88'] : ['#233467', '#506fc0'],
}));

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
    roleIds: ['role-orbit-founder'],
    reputation: 2400,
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
            showcaseStampIds: Array.from(
              new Set([...orbitStamps.slice(0, 3).map((stamp) => stamp.id), ...member.showcaseStampIds]),
            ).slice(0, 5),
          }
        : member,
    ),
    ...orbitMembers.filter((member) => !knownIds.has(member.id)),
  ];

  const memberCount = orbitServer.memberCount; // Full illustrative community; the member list is a representative slice.

  return {
    ...snapshot,
    members,
    servers: [
      ...snapshot.servers,
      {
        ...orbitServer,
        ownerId: snapshot.currentMemberId,
        memberCount,
        onlineCount: Math.min(memberCount, orbitServer.onlineCount),
      },
    ],
    spaces: [...snapshot.spaces, ...orbitSpaces,...(['home','chat','updates','knowledge'] as const).map((type,index)=>({
      id:`sp-orbit-team-${type}`,serverId:ORBIT_SERVER_ID,type,audience:'team' as const,name:['overview','team-chat','releases','team-notes'][index],topic:'Private to the Orbit team.',permissionOverrides:[],unread:{hasUnread:false,mentions:0,count:0},
    }))],
    memberships: [...snapshot.memberships, ...fixtureMemberships, you],
    roles: [...snapshot.roles, ...orbitRoles],
    messages: [...snapshot.messages, ...orbitMessages,
      {id:'msg-orbit-team-welcome',spaceId:'sp-orbit-team-chat',authorId:'m-orbit-maya',body:'The onboarding changes are ready. Let’s pick the changes that matter to members, write a short update and invite everyone to Friday’s demo.',sentAt:new Date().toISOString(),reactions:[]},
    ],
    rooms: { ...snapshot.rooms, ...orbitRooms },
    events: [...snapshot.events, ...orbitEvents],
    chapters: [...snapshot.chapters, ...orbitChapters],
    questions: [...snapshot.questions, ...orbitQuestions],
    articles: [...(snapshot.articles ?? []), ...orbitArticles],
    projects: [...snapshot.projects, ...orbitProjects],
    repositories: [...snapshot.repositories, orbitRepository],
    stamps: [...snapshot.stamps, ...orbitStamps],
    passport: {
      ...snapshot.passport,
      [snapshot.currentMemberId]: [
        ...(snapshot.passport[snapshot.currentMemberId] ?? []),
        ...orbitPassportFor(snapshot.currentMemberId),
      ],
      'm-orbit-maya': orbitPassportFor('m-orbit-maya'),
      'm-orbit-amara': orbitPassportFor('m-orbit-amara').slice(0, 2),
    },
    showcaseStampIds: Array.from(
      new Set([...orbitStamps.slice(0, 3).map((stamp) => stamp.id), ...snapshot.showcaseStampIds]),
    ).slice(0, 5),
    activeServerId: snapshot.activeServerId || ORBIT_SERVER_ID,
    activeSpaceIdByServer: {
      ...snapshot.activeSpaceIdByServer,
      [ORBIT_SERVER_ID]: 'sp-orbit-home',
    },
    activeThemeByServer: {
      ...snapshot.activeThemeByServer,
      [ORBIT_SERVER_ID]: 'theme-midnight',
    },
    unread: { ...snapshot.unread, ...orbitUnread() },
  };
}
