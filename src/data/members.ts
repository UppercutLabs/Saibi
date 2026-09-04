import type { Member } from '../types/domain';

/**
 * The people of the prototype. Identity is global: one record per person,
 * reused across every server they appear in. Reputation is deliberately not
 * here (see `memberships` in ./roles.ts) because it never leaves a server.
 */
export const members: Member[] = [
  {
    id: 'm-marguerite',
    handle: 'marguerite',
    displayName: 'Marguerite Okonjo-Reyes',
    pronouns: 'she/her',
    avatarColor: '#ef143e',
    initials: 'MO',
    bio: 'Started Hermes after burning a year of my life on prompt spaghetti. Now I mostly read other people\'s traces.',
    location: 'Lisbon',
    presence: 'online',
    statusText: 'Reviewing the 0.9 migration notes',
    joinedSaibi: '2024-02-11',
    githubHandle: 'okonjoreyes',
    pinnedRepositoryIds: ['repo-hermes-core', 'repo-hermes-eval'],
    cosmetics: { frameId: 'cos-frame-founder', bannerId: 'cos-banner-ember', badgeIds: ['cos-badge-founder'] },
    achievements: [
      {
        id: 'a-1',
        label: 'Founded Hermes Labs',
        description: 'Opened the server on 11 February 2024.',
        serverId: 'srv-hermes',
        awardedOn: '2024-02-11',
        icon: 'founder',
      },
      {
        id: 'a-2',
        label: 'Fifty run club mornings',
        description: 'Attended fifty Hermes Run Club sessions.',
        serverId: 'srv-hermes',
        awardedOn: '2026-06-20',
        icon: 'event',
      },
    ],
    visibleServerIds: ['srv-hermes', 'srv-tessel'],
  },
  {
    id: 'm-priya',
    handle: 'priya',
    displayName: 'Priya Raghunathan',
    pronouns: 'she/her',
    avatarColor: '#4f5fef',
    initials: 'PR',
    bio: 'Runtime and scheduler work on Hermes. I answer questions in the mornings and break things in the afternoons.',
    location: 'Bengaluru',
    presence: 'online',
    statusText: 'Deep in the retry semantics RFC',
    joinedSaibi: '2024-03-04',
    githubHandle: 'praghunathan',
    pinnedRepositoryIds: ['repo-hermes-core', 'repo-halyard'],
    cosmetics: { frameId: 'cos-frame-orbit', bannerId: 'cos-banner-dusk', badgeIds: ['cos-badge-helper', 'cos-badge-chapter'] },
    achievements: [
      {
        id: 'a-3',
        label: 'Hundred accepted answers',
        description: 'Hundred answers accepted as fixes across Hermes Labs.',
        serverId: 'srv-hermes',
        awardedOn: '2026-04-02',
        icon: 'solution',
      },
      {
        id: 'a-4',
        label: 'Halyard 1.0 contributor',
        description: 'Shipped code in the Halyard 1.0 release.',
        serverId: 'srv-halyard',
        awardedOn: '2025-11-18',
        icon: 'repo',
      },
    ],
    visibleServerIds: ['srv-hermes', 'srv-halyard', 'srv-bramble'],
  },
  {
    id: 'm-ilya',
    handle: 'ilyav',
    displayName: 'Ilya Vasilenko',
    pronouns: 'he/him',
    avatarColor: '#12b886',
    initials: 'IV',
    bio: 'Python bindings, mostly. Ask me about the GIL and I will talk for an hour.',
    location: 'Tbilisi',
    presence: 'idle',
    statusText: 'Away from keyboard',
    joinedSaibi: '2024-05-22',
    githubHandle: 'ivasilenko',
    pinnedRepositoryIds: ['repo-hermes-py'],
    cosmetics: { frameId: 'cos-frame-ring', bannerId: null, badgeIds: ['cos-badge-helper'] },
    achievements: [
      {
        id: 'a-5',
        label: 'Wrote the Python bindings',
        description: 'Authored hermes-py from the first commit.',
        serverId: 'srv-hermes',
        awardedOn: '2025-01-30',
        icon: 'repo',
      },
    ],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-tobias',
    handle: 'tobias',
    displayName: 'Tobias Lindqvist',
    pronouns: 'he/him',
    avatarColor: '#f0a202',
    initials: 'TL',
    bio: 'Tracing, observability, and an unreasonable number of opinions about span naming.',
    location: 'Malmö',
    presence: 'online',
    joinedSaibi: '2024-06-09',
    githubHandle: 'tlindqvist',
    pinnedRepositoryIds: ['repo-hermes-core'],
    cosmetics: { frameId: 'cos-frame-notch', bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-nnamdi',
    handle: 'nnamdi',
    displayName: 'Nnamdi Achebe',
    pronouns: 'he/him',
    avatarColor: '#8b5cf6',
    initials: 'NA',
    bio: 'I run the London chapter. If you are new here and in London, come to a breakfast.',
    location: 'London',
    presence: 'online',
    statusText: 'Booking the October venue',
    joinedSaibi: '2024-09-15',
    githubHandle: 'nachebe',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: 'cos-frame-crest', bannerId: 'cos-banner-london', badgeIds: ['cos-badge-chapter'] },
    achievements: [
      {
        id: 'a-6',
        label: 'London chapter founder',
        description: 'Opened the London chapter in March 2025.',
        serverId: 'srv-hermes',
        awardedOn: '2025-03-08',
        icon: 'chapter',
      },
    ],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-sena',
    handle: 'sena',
    displayName: 'Sena Yılmaz',
    pronouns: 'she/her',
    avatarColor: '#ec4899',
    initials: 'SY',
    bio: 'Berlin chapter ambassador. Build nights, mostly. I bring the extension cables.',
    location: 'Berlin',
    presence: 'busy',
    statusText: 'In a workshop until 18:00',
    joinedSaibi: '2024-11-02',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: 'cos-frame-crest', bannerId: null, badgeIds: ['cos-badge-chapter'] },
    achievements: [
      {
        id: 'a-7',
        label: 'Twelve build nights hosted',
        description: 'Hosted twelve AI Builder Nights in Berlin.',
        serverId: 'srv-hermes',
        awardedOn: '2026-07-14',
        icon: 'event',
      },
    ],
    visibleServerIds: ['srv-hermes', 'srv-tessel'],
  },
  {
    id: 'm-hana',
    handle: 'hanak',
    displayName: 'Hana Kobayashi',
    pronouns: 'she/her',
    avatarColor: '#0ea5e9',
    initials: 'HK',
    bio: 'I mostly live in the help forum. Streaming, backpressure, and websockets.',
    location: 'Osaka',
    presence: 'online',
    joinedSaibi: '2025-01-19',
    githubHandle: 'hkobayashi',
    pinnedRepositoryIds: ['repo-hermes-core'],
    cosmetics: { frameId: 'cos-frame-dual', bannerId: 'cos-banner-dusk', badgeIds: ['cos-badge-helper'] },
    achievements: [
      {
        id: 'a-8',
        label: 'Corrected the support agent ten times',
        description: 'Ten agent suggestions improved by a better human answer.',
        serverId: 'srv-hermes',
        awardedOn: '2026-08-01',
        icon: 'solution',
      },
    ],
    visibleServerIds: ['srv-hermes', 'srv-bramble'],
  },
  {
    id: 'm-rafael',
    handle: 'rafa',
    displayName: 'Rafael Duarte-Mendes',
    pronouns: 'he/him',
    avatarColor: '#2bc48a',
    initials: 'RD',
    bio: 'Contract work by day. I answer deployment questions because nobody else wants to.',
    location: 'São Paulo',
    presence: 'online',
    joinedSaibi: '2025-02-26',
    githubHandle: 'rduartem',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: 'cos-frame-ring', bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-aoife',
    handle: 'aoife',
    displayName: 'Aoife Ní Bhraonáin',
    pronouns: 'she/her',
    avatarColor: '#f2536b',
    initials: 'AN',
    bio: 'Docs, examples, and the occasional bug report that turns into a three-day thread.',
    location: 'Galway',
    presence: 'idle',
    joinedSaibi: '2025-04-07',
    githubHandle: 'aoifenb',
    pinnedRepositoryIds: ['repo-hermes-eval'],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes', 'srv-tessel'],
  },
  {
    id: 'm-wojciech',
    handle: 'wojtek',
    displayName: 'Wojciech Baranowski',
    pronouns: 'he/him',
    avatarColor: '#4fd1e0',
    initials: 'WB',
    bio: 'Benchmarks and flame graphs. I will find your allocation.',
    location: 'Kraków',
    presence: 'offline',
    joinedSaibi: '2025-05-30',
    githubHandle: 'wbaranowski',
    pinnedRepositoryIds: ['repo-halyard'],
    cosmetics: { frameId: 'cos-frame-notch', bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes', 'srv-halyard'],
  },
  {
    id: 'm-camille',
    handle: 'camille',
    displayName: 'Camille Deschamps',
    pronouns: 'they/them',
    avatarColor: '#9d8cff',
    initials: 'CD',
    bio: 'Evaluation harnesses. Currently trying to make flaky graders reproducible.',
    location: 'Montréal',
    presence: 'online',
    statusText: 'Chasing a non-deterministic grader',
    joinedSaibi: '2025-06-14',
    githubHandle: 'cdeschamps',
    pinnedRepositoryIds: ['repo-hermes-eval'],
    cosmetics: { frameId: 'cos-frame-orbit', bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-zainab',
    handle: 'zainab',
    displayName: 'Zainab Al-Harthi',
    pronouns: 'she/her',
    avatarColor: '#f0a75e',
    initials: 'ZA',
    bio: 'Building an internal support bot at work. Learning Hermes the hard way.',
    location: 'Muscat',
    presence: 'online',
    joinedSaibi: '2026-07-28',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-kwame',
    handle: 'kwame',
    displayName: 'Kwame Boateng',
    pronouns: 'he/him',
    avatarColor: '#35c98f',
    initials: 'KB',
    bio: 'Backend engineer. Here for the run club, staying for the tracing threads.',
    location: 'Accra',
    presence: 'online',
    joinedSaibi: '2025-08-21',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: 'cos-frame-ring', bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-mira',
    handle: 'mira',
    displayName: 'Mira Steinbach',
    pronouns: 'she/her',
    avatarColor: '#ff8095',
    initials: 'MS',
    bio: 'Product engineer. I write the integration tests nobody asked for.',
    location: 'Vienna',
    presence: 'offline',
    joinedSaibi: '2025-10-03',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-joonho',
    handle: 'joonho',
    displayName: 'Joon-ho Park',
    pronouns: 'he/him',
    avatarColor: '#63a9ff',
    initials: 'JP',
    bio: 'Infra. Kubernetes operator for Hermes workers, currently held together with tape.',
    location: 'Seoul',
    presence: 'idle',
    joinedSaibi: '2025-11-11',
    githubHandle: 'jhpark',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-lucia',
    handle: 'lucia',
    displayName: 'Lucía Ferrari-Blanc',
    pronouns: 'she/her',
    avatarColor: '#ec4899',
    initials: 'LF',
    bio: 'Front-end. I turn Hermes traces into things designers will actually look at.',
    location: 'Buenos Aires',
    presence: 'online',
    joinedSaibi: '2026-01-16',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: 'cos-frame-dual', bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes', 'srv-tessel'],
  },
  {
    id: 'm-elias',
    handle: 'elias',
    displayName: 'Elias Thorsen',
    pronouns: 'he/him',
    avatarColor: '#10736e',
    initials: 'ET',
    bio: 'Halyard maintainer. Rust, HTTP, and arguing about middleware ordering.',
    location: 'Oslo',
    presence: 'online',
    joinedSaibi: '2024-04-18',
    githubHandle: 'ethorsen',
    pinnedRepositoryIds: ['repo-halyard'],
    cosmetics: { frameId: 'cos-frame-crest', bannerId: null, badgeIds: [] },
    achievements: [
      {
        id: 'a-9',
        label: 'Founded Halyard',
        description: 'Opened the Halyard server in April 2024.',
        serverId: 'srv-halyard',
        awardedOn: '2024-04-18',
        icon: 'founder',
      },
    ],
    visibleServerIds: ['srv-halyard', 'srv-hermes'],
  },
  {
    id: 'm-dilnoza',
    handle: 'dilnoza',
    displayName: 'Dilnoza Rakhimova',
    pronouns: 'she/her',
    avatarColor: '#4fc99a',
    initials: 'DR',
    bio: 'Data engineer. Mostly lurking, occasionally very specific questions.',
    location: 'Tashkent',
    presence: 'offline',
    joinedSaibi: '2026-03-22',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-theo',
    handle: 'theo',
    displayName: 'Theo Okafor-Lange',
    pronouns: 'he/him',
    avatarColor: '#f0a202',
    initials: 'TO',
    bio: 'Solo founder. Hermes runs the whole support side of my product.',
    location: 'Manchester',
    presence: 'online',
    joinedSaibi: '2026-05-09',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes'],
  },
  {
    id: 'm-bea',
    handle: 'bea',
    displayName: 'Bea Nakamura-Ruiz',
    pronouns: 'she/her',
    avatarColor: '#8b5cf6',
    initials: 'BN',
    bio: 'Designer who codes enough to be dangerous. Cosmetic templates are my fault.',
    location: 'Barcelona',
    presence: 'online',
    joinedSaibi: '2025-07-01',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: 'cos-frame-orbit', bannerId: 'cos-banner-tessel', badgeIds: [] },
    achievements: [],
    visibleServerIds: ['srv-hermes', 'srv-tessel'],
  },
];

/** The signed-in member. Every permission check in the app resolves from here. */
export let CURRENT_MEMBER_ID = 'm-priya';

export function replaceMembers(next: Member[], currentId: string) {
  members.splice(0, members.length, ...next);
  CURRENT_MEMBER_ID = currentId;
}

/**
 * Adds members the community hydrate did not already know about — the other
 * side of a private conversation, who need not share a server with you any
 * more. Existing rows win, because they came from the fuller server load.
 */
export function mergeMembers(next: Member[]) {
  for (const member of next) {
    if (!members.some((known) => known.id === member.id)) members.push(member);
  }
}

export function patchMember(id: string, patch: Partial<Member>) {
  const index = members.findIndex((member) => member.id === id);
  if (index === -1) return;
  members[index] = { ...members[index], ...patch };
}

function unknownMember(id: string): Member {
  return {
    id,
    handle: 'member',
    displayName: 'Unknown member',
    avatarColor: '#5a6178',
    initials: '?',
    bio: '',
    presence: 'offline',
    joinedSaibi: '',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: [],
  };
}

export const memberById = (id: string | null | undefined): Member =>
  (id ? members.find((m) => m.id === id) : undefined) ?? unknownMember(id ?? 'unknown');

/**
 * The server's agent, shaped as a member so every surface that renders a
 * message can render one of its messages without a second code path. It is not
 * a real member and is never in `members`: nothing can mention it by id, add it
 * to a role, or award it reputation, and `Message.agent` is what tells the row
 * to label it as not a person.
 */
export function agentAsMember(agent: {
  serverId: string;
  name: string;
  handle: string;
  avatarUrl?: string;
}): Member {
  return {
    id: `agent:${agent.serverId}`,
    handle: agent.handle,
    displayName: agent.name,
    avatarColor: '#8b5cf6',
    avatarUrl: agent.avatarUrl,
    initials: initialsOf(agent.name),
    bio: '',
    presence: 'online',
    joinedSaibi: '',
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    visibleServerIds: [agent.serverId],
  };
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
