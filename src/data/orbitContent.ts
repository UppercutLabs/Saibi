import type { GitHubProductChange } from '../adapters/github-app';
import type {
  CommunityUpdate,
  KnowledgeArticle,
  PassportEntry,
  Project,
  Repository,
  Stamp,
  SupportQuestion,
} from '../types/domain';

export const ORBIT_ID = 'srv-orbit';

export const orbitRepository: Repository = {
  id: 'repo-orbit-app',
  githubId: 7_100_042,
  name: 'orbit',
  owner: 'orbit-labs',
  description: 'A calm shared workspace for collecting ideas, projects and the people around them.',
  language: 'TypeScript',
  languageColor: '#3178c6',
  stars: 3241,
  forks: 184,
  openIssues: 12,
  openPullRequests: 4,
  defaultBranch: 'main',
  htmlUrl: 'https://github.com/orbit-labs/orbit',
  visibility: 'private',
  license: 'Commercial',
  watchers: 167,
  pushedAt: '2026-09-07T15:42:00Z',
  syncedAt: '2026-09-07T15:43:00Z',
  lastCommit: {
    message: 'release: make shared collections feel instant',
    authorId: 'm-orbit-jonah',
    authorLogin: 'jonah-orbit',
    sha: '9ac71df',
    at: '2026-09-07T15:42:00Z',
  },
  topics: ['collaboration', 'community', 'collections', 'typescript'],
  contributors: [
    { memberId: 'm-orbit-jonah', commits: 486, additions: 28410, deletions: 9320 },
    { memberId: 'm-orbit-maya', commits: 121, additions: 6130, deletions: 1880 },
    { memberId: 'm-orbit-amara', commits: 48, additions: 2104, deletions: 733 },
  ],
  readmeExcerpt:
    'Orbit is a shared home for the ideas, references and small projects that usually disappear into tabs. Collections stay calm, searchable and easy to make together.',
  issues: [
    { id: 'orbit-issue-1', number: 418, title: 'Collection activity can arrive out of order after reconnecting', state: 'open', authorId: 'm-orbit-maya', labels: [{ name: 'realtime', color: '#4f5fef' }, { name: 'bug', color: '#ef476f' }], comments: 8, openedAt: '2026-09-06T10:12:00Z' },
    { id: 'orbit-issue-2', number: 413, title: 'Add keyboard navigation to the collection switcher', state: 'open', authorId: 'm-orbit-amara', labels: [{ name: 'accessibility', color: '#12b886' }], comments: 5, openedAt: '2026-09-03T13:20:00Z' },
  ],
  pullRequests: [
    { id: 'orbit-pr-1', number: 422, title: 'realtime: preserve optimistic items during reconnect', state: 'open', authorId: 'm-orbit-maya', additions: 146, deletions: 38, filesChanged: 7, reviewers: ['m-orbit-jonah'], openedAt: '2026-09-07T09:10:00Z' },
    { id: 'orbit-pr-2', number: 417, title: 'collections: add command-menu navigation', state: 'merged', authorId: 'm-orbit-jonah', additions: 204, deletions: 61, filesChanged: 11, reviewers: ['m-orbit-maya', 'm-orbit-amara'], openedAt: '2026-09-04T14:35:00Z' },
  ],
  files: [
    {
      filename: 'useCollectionSync.ts',
      path: 'src/collections/useCollectionSync.ts',
      repositoryId: 'repo-orbit-app',
      language: 'typescript',
      startLine: 18,
      code: `export function useCollectionSync(collectionId: string) {
  const cache = useCollectionCache(collectionId);

  useEffect(() => {
    const channel = realtime.channel(\`collection:\${collectionId}\`);

    channel.on("item.created", (item) => {
      cache.insert(item, { preserveOptimistic: true });
    });

    channel.on("item.updated", (item) => {
      cache.replace(item.id, item);
    });

    channel.subscribe();
    return () => void channel.unsubscribe();
  }, [cache, collectionId]);

  return cache.items;
}`,
    },
    {
      filename: 'CollectionSwitcher.tsx',
      path: 'src/collections/CollectionSwitcher.tsx',
      repositoryId: 'repo-orbit-app',
      language: 'tsx',
      startLine: 31,
      code: `export function CollectionSwitcher({ collections }: Props) {
  const navigate = useCollectionNavigation(collections);

  return (
    <CommandMenu label="Open a collection" onKeyDown={navigate}>
      {collections.map((collection) => (
        <CollectionOption key={collection.id} collection={collection} />
      ))}
    </CommandMenu>
  );
}`,
    },
  ],
};

export const orbitProductChanges: GitHubProductChange[] = [
  { id: 'release-24', repository: 'orbit-labs/orbit', kind: 'release', title: 'Orbit 1.4: shared collections', url: 'https://github.com/orbit-labs/orbit/releases/tag/v1.4.0', private: true, at: '2026-09-07T16:00:00Z' },
  { id: 'pr-417', repository: 'orbit-labs/orbit', kind: 'pull request', title: 'Add command-menu navigation to collections', url: 'https://github.com/orbit-labs/orbit/pull/417', private: true, at: '2026-09-06T12:30:00Z' },
  { id: 'commit-9ac71df', repository: 'orbit-labs/orbit', kind: 'commit', title: 'Make shared collections feel instant', url: 'https://github.com/orbit-labs/orbit/commit/9ac71df2f8c49', private: true, at: '2026-09-07T15:42:00Z' },
];

const initialUpdates: CommunityUpdate[] = [
  {
    id: 'update-orbit-collections', serverId: ORBIT_ID, authorId: 'm-orbit-jonah',
    title: 'Shared collections are here',
    body: 'Today we are opening shared collections to everyone. They are faster, work beautifully from the keyboard, and make it much easier to build an idea with somebody else.\n\nThis release started with feedback in #ideas-and-feedback. Maya and eleven other members tested the early version with us. Join Friday’s first-look session if you want to see how it came together.',
    status: 'published', audience: 'everyone',
    githubChanges: [orbitProductChanges[0], orbitProductChanges[1]],
    eventId: 'event-orbit-preview', publishedAt: '2026-09-07T16:10:00Z', createdAt: '2026-09-07T15:55:00Z', updatedAt: '2026-09-07T16:10:00Z',
  },
  {
    id: 'update-orbit-accessibility', serverId: ORBIT_ID, authorId: 'm-orbit-maya',
    title: 'What we learned from keyboard-only week',
    body: 'We spent a week using Orbit without a mouse. The result is a simpler collection switcher and a list of smaller fixes we will ship next. Thank you to everyone who documented the awkward moments instead of working around them.',
    status: 'published', audience: 'everyone', githubChanges: [orbitProductChanges[1]],
    publishedAt: '2026-09-05T10:00:00Z', createdAt: '2026-09-05T09:40:00Z', updatedAt: '2026-09-05T10:00:00Z',
  },
  {
    id: 'update-orbit-draft', serverId: ORBIT_ID, authorId: 'm-orbit-jonah',
    title: 'A quieter way to start a collection', body: 'Draft founder note for the next release.',
    status: 'draft', audience: 'team', createdAt: '2026-09-08T08:30:00Z', updatedAt: '2026-09-08T08:30:00Z',
  },
];
let orbitUpdates = [...initialUpdates];
export const loadOrbitUpdates = () => [...orbitUpdates];
export const addOrbitUpdate = (update: CommunityUpdate) => { orbitUpdates = [update, ...orbitUpdates.filter(item=>item.id!==update.id)]; return update; };
export const publishOrbitUpdate = (id: string) => {
  const now = new Date().toISOString();
  orbitUpdates = orbitUpdates.map((item) => item.id === id ? { ...item, status: 'published', publishedAt: now, updatedAt: now } : item);
  return orbitUpdates.find((item) => item.id === id);
};

export const orbitQuestions: SupportQuestion[] = [
  {
    id: 'q-orbit-sync', spaceId: 'sp-orbit-support', authorId: 'm-orbit-regular-3',
    title: 'My collection briefly duplicates items after reconnecting',
    body: 'If I close my laptop while a collection is syncing, the newest item appears twice for a second when I come back. Nothing is lost, but it is confusing.',
    tags: ['sync', 'realtime'], createdAt: '2026-09-06T09:20:00Z', status: 'solved', reputationPool: 40, views: 286,
    answers: [{ id: 'a-orbit-sync', questionId: 'q-orbit-sync', authorId: 'm-orbit-maya', body: 'We found this. The optimistic item and server item were being inserted separately after reconnect. The fix now keeps the optimistic id until the server confirms it.', createdAt: '2026-09-06T10:05:00Z', helpfulMemberIds: ['m-orbit-regular-3', 'm-orbit-jonah'], markedAsSolution: true, awardedReputation: 40 }],
    promotedArticleId: 'kb-orbit-offline',
  },
  {
    id: 'q-orbit-import', spaceId: 'sp-orbit-support', authorId: 'm-orbit-regular-7',
    title: 'Can I import a folder of Markdown notes?', body: 'I have about 300 notes with frontmatter and nested folders. Is there a recommended import shape?',
    tags: ['import', 'markdown'], createdAt: '2026-09-07T18:10:00Z', status: 'answered', reputationPool: 30, views: 94,
    answers: [{ id: 'a-orbit-import', questionId: 'q-orbit-import', authorId: 'm-orbit-regular-2', body: 'Export the folder as a zip and keep the relative paths. Orbit uses the first heading as the title and preserves frontmatter as collection properties.', createdAt: '2026-09-07T18:44:00Z', helpfulMemberIds: ['m-orbit-regular-7'], markedAsSolution: false, awardedReputation: 0 }],
  },
  {
    id: 'q-orbit-mobile', spaceId: 'sp-orbit-support', authorId: 'm-orbit-regular-11',
    title: 'Quick capture from the mobile share sheet', body: 'Would love to save a link straight from the iOS share sheet without opening the full app.', tags: ['mobile', 'feature-request'], createdAt: '2026-09-08T07:30:00Z', status: 'open', reputationPool: 20, views: 31, answers: [],
  },
];

export const orbitArticles: KnowledgeArticle[] = [
  { id: 'kb-orbit-offline', serverId: ORBIT_ID, title: 'How Orbit syncs after you reconnect', summary: 'What happens to local changes when a device returns online.', body: 'Orbit writes local changes to an optimistic queue and keeps their identifiers stable until the server confirms them. If two people change the same item, both versions remain in its activity history.\n\nYou can keep working offline. Reconnecting never silently discards a local edit.', tags: ['sync', 'offline'], sourceQuestionId: 'q-orbit-sync', promotedById: 'm-orbit-maya', promotedAt: '2026-09-06T12:00:00Z' },
  { id: 'kb-orbit-importing', serverId: ORBIT_ID, title: 'Importing Markdown collections', summary: 'Bring nested notes and frontmatter into a collection.', body: 'Upload a zip containing Markdown files. Folder paths become collection groups, the first heading becomes the item title, and YAML frontmatter becomes properties.', tags: ['import', 'markdown'], promotedById: 'm-orbit-jonah', promotedAt: '2026-09-07T19:00:00Z' },
];

export const orbitProjects: Project[] = [{
  id: 'project-orbit-mobile', spaceId: 'sp-orbit-roadmap', name: 'Mobile quick capture',
  summary: 'Make saving a thought or link from a phone take less than five seconds, then let the community shape the first release.', status: 'active',
  leadIds: ['m-orbit-maya'], contributorIds: ['m-orbit-amara', 'm-orbit-regular-7'], repositoryIds: ['repo-orbit-app'],
  milestones: [
    { label: 'Interview twenty mobile-heavy members', done: true },
    { label: 'Test the share-sheet prototype', done: true },
    { label: 'Ship the closed community beta', done: false },
    { label: 'Publish what we learned', done: false },
  ],
  openRoles: ['Three more iOS beta testers', 'One accessibility review'], updatedAt: '2026-09-08T07:45:00Z',
}];

export const orbitStamps: Stamp[] = [
  { id: 'stamp-orbit-early', serverId: ORBIT_ID, issuer: 'Orbit', name: 'Early Orbit', place: 'Online', glyph: 'OR', shape: 'round', mark: 'seal', ink: '#4f5fef', inkSoft: '#171c48', issuedOn: '2025-06-12' },
  { id: 'stamp-orbit-london', serverId: ORBIT_ID, issuer: 'Orbit', eventId: 'event-orbit-london-aug', name: 'Orbit London', place: 'Shoreditch, London', glyph: 'LDN', shape: 'oval', mark: 'coworking', ink: '#ef476f', inkSoft: '#44202d', issuedOn: '2026-08-20' },
  { id: 'stamp-orbit-studio', serverId: ORBIT_ID, issuer: 'Orbit', eventId: 'event-orbit-studio-aug', name: 'Studio Session', place: 'Orbit Sessions', glyph: '', shape: 'hex', mark: 'build-night', ink: '#12b886', inkSoft: '#0d3429', issuedOn: '2026-08-28' },
  { id: 'stamp-orbit-preview', serverId: ORBIT_ID, issuer: 'Orbit', eventId: 'event-orbit-preview', name: 'Shared Collections First Look', place: 'Orbit Sessions', glyph: '1.4', shape: 'shield', mark: 'talk', ink: '#4f5fef', inkSoft: '#1a2049', issuedOn: '2026-09-18' },
];

export const orbitPassportFor = (memberId: string): PassportEntry[] => [
  { stampId: 'stamp-orbit-early', memberId, awardedAt: '2025-06-12T18:00:00Z', awardedById: 'm-orbit-jonah' },
  { stampId: 'stamp-orbit-london', memberId, eventId: 'event-orbit-london-aug', awardedAt: '2026-08-20T20:00:00Z', awardedById: 'm-orbit-amara' },
  { stampId: 'stamp-orbit-studio', memberId, eventId: 'event-orbit-studio-aug', awardedAt: '2026-08-28T17:00:00Z', awardedById: 'm-orbit-maya' },
];
