/**
 * Saibi domain model.
 *
 * Everything here is frontend-shaped: it describes what the interface needs to
 * render, not how a server would persist it. The canvas leaves several object
 * questions open (most notably whether a repository is a space or an attachable
 * object). Where that is true the type is written so either answer stays cheap
 * to adopt later; see `RepositoryLink` in particular.
 */

export type ID = string;

/* ------------------------------------------------------------------ people */

export type PresenceState = 'online' | 'idle' | 'busy' | 'offline';

/** Cosmetics are global to a member and mix freely across servers. */
export interface EquippedCosmetics {
  /** id of an `AvatarFrame` in the cosmetic catalogue */
  frameId: ID | null;
  /** id of a `ProfileBanner` in the cosmetic catalogue */
  bannerId: ID | null;
  /** ids of `Badge` cosmetics pinned to the global profile, in display order */
  badgeIds: ID[];
}

/**
 * Identity is global across Saibi. Reputation is deliberately absent from this
 * type: it lives on `ServerMembership` because it never transfers between
 * servers.
 */
export interface Member {
  id: ID;
  handle: string;
  displayName: string;
  pronouns?: string;
  avatarColor: string;
  /** uploaded or GitHub avatar; initials remain the fallback */
  avatarUrl?: string;
  /** two-letter monogram rendered inside the circular avatar */
  initials: string;
  bio: string;
  location?: string;
  presence: PresenceState;
  /** free-text status line, shown in the compact profile card */
  statusText?: string;
  joinedSaibi: string;
  /** links surfaced on the full profile; repos are first-class here */
  githubHandle?: string;
  pinnedRepositoryIds: ID[];
  cosmetics: EquippedCosmetics;
  /** achievements stay visible globally even though reputation does not */
  achievements: Achievement[];
  /**
   * The up-to-five stamps this member has chosen to show on their mini profile,
   * in the order they chose. The passport behind it is not on `Member`: it is
   * awarded data, held in state and keyed by member id.
   */
  showcaseStampIds: ID[];
  /** servers this member has chosen to show publicly */
  visibleServerIds: ID[];
  /** Optional paid founder mark, verified against a community the member owns. */
  affiliation?: CommunityAffiliation;
}

export interface CommunityAffiliation {
  serverId: ID;
  name: string;
  tag: string;
  iconColor: string;
  iconUrl?: string;
}

export interface Achievement {
  id: ID;
  label: string;
  description: string;
  /** the server that awarded it, for provenance on the global profile */
  serverId: ID;
  awardedOn: string;
  icon: AchievementIcon;
}

export type AchievementIcon = 'solution' | 'event' | 'repo' | 'chapter' | 'founder';

/* ------------------------------------------------------------------- roles */

/**
 * Role appearance. `flat` is a single colour. Everything from `gradient` down
 * paints the name with a moving or multi-stop fill, which is why the styles
 * carry a second colour and are listed separately in the editor.
 */
export type RoleStyleId =
  | 'flat'
  | 'gradient'
  | 'iridescent'
  | 'chrome'
  | 'foil'
  | 'prism'
  | 'holographic';

export interface RoleStyleDefinition {
  id: RoleStyleId;
  name: string;
  description: string;
  /** premium styles animate and use both colours; flat uses only the first */
  premium: boolean;
  /** whether the editor should offer the second colour picker */
  usesSecondColor: boolean;
}

export const ROLE_STYLES: RoleStyleDefinition[] = [
  {
    id: 'flat',
    name: 'Flat',
    description: 'One solid colour, the way Discord does it.',
    premium: false,
    usesSecondColor: false,
  },
  {
    id: 'gradient',
    name: 'Gradient',
    description: 'A static two-colour blend across the name.',
    premium: false,
    usesSecondColor: true,
  },
  {
    id: 'iridescent',
    name: 'Iridescent',
    description: 'A wide rainbow that drifts slowly across the letters.',
    premium: true,
    usesSecondColor: false,
  },
  {
    id: 'chrome',
    name: 'Chrome',
    description: 'Polished metal with a hard specular band.',
    premium: true,
    usesSecondColor: true,
  },
  {
    id: 'foil',
    name: 'Foil stamp',
    description: 'Metallic ink with a shine that sweeps across on a loop.',
    premium: true,
    usesSecondColor: true,
  },
  {
    id: 'prism',
    name: 'Prism',
    description: 'A conic spectrum that rotates behind the text.',
    premium: true,
    usesSecondColor: false,
  },
  {
    id: 'holographic',
    name: 'Holographic',
    description: 'Foil plus a fine diffraction grating, brightest on hover.',
    premium: true,
    usesSecondColor: true,
  },
];

export const ROLE_STYLE_BY_ID: Record<RoleStyleId, RoleStyleDefinition> = Object.fromEntries(
  ROLE_STYLES.map((style) => [style.id, style]),
) as Record<RoleStyleId, RoleStyleDefinition>;

/**
 * Discord-style roles: owner-defined, ordered, permission-bearing. Only the
 * highest-ranked role a member holds is shown beside their name.
 */
export interface Role {
  /** Explicitly granted staff access; never earned through reputation. */
  isStaff?: boolean;
  id: ID;
  serverId: ID;
  name: string;
  /** null renders the default username treatment */
  color: string | null;
  /** second stop, used only by the styles that declare `usesSecondColor` */
  colorSecondary?: string | null;
  /** how the name is painted; `flat` when the owner has not chosen one */
  style?: RoleStyleId;
  /** lower `rank` sorts higher in the hierarchy; rank 0 is the top role */
  rank: number;
  permissions: PermissionKey[];
  /** roles granted automatically once server reputation crosses this score */
  reputationThreshold?: number;
  /** shown in the roles panel so members understand how to earn it */
  earnedBy?: string;
  hoisted: boolean;
  /** Lets members holding this role show this community beside their global name. */
  allowsAffiliation?: boolean;
  /**
   * The role every member holds on joining. Exactly one per server, it cannot
   * be deleted, and it is what stops a fresh server from being owner-only.
   */
  isDefault?: boolean;
}

export type PermissionKey =
  /* server */
  | 'manage.server'
  | 'manage.branding'
  | 'manage.spaces'
  | 'manage.categories'
  | 'manage.roles'
  | 'manage.theme'
  | 'manage.invites'
  | 'manage.cosmetics'
  | 'manage.terminology'
  | 'manage.agent'
  /* moderation */
  | 'moderate.messages'
  | 'moderate.members'
  | 'moderate.nicknames'
  | 'moderate.kick'
  | 'moderate.ban'
  /* spaces */
  | 'space.view'
  /* messaging */
  | 'message.send'
  | 'message.attach'
  | 'message.embed'
  | 'message.react'
  | 'message.pin'
  | 'message.mentionEveryone'
  /* knowledge and support */
  | 'knowledge.promote'
  | 'knowledge.edit'
  | 'solution.markAny'
  | 'agent.ask'
  /* events */
  | 'events.propose'
  | 'events.approve'
  | 'events.manageHosts'
  | 'events.checkIn'
  /* live rooms */
  | 'live.connect'
  | 'live.speak'
  | 'live.video'
  | 'live.openRoom'
  | 'live.moderate'
  /* repositories */
  | 'repo.link'
  | 'repo.comment'
  | 'repo.viewPrivate'
  /* reputation */
  | 'reputation.award';

export interface PermissionGroup {
  id: string;
  label: string;
  description: string;
  permissions: PermissionKey[];
}

/**
 * Permissions grouped for the editor. The groups are presentation only; nothing
 * in the resolver knows about them, so a permission can move between groups
 * without changing who holds it.
 */
export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: 'server',
    label: 'Server',
    description: 'Changing what the server is and how it is arranged.',
    permissions: [
      'manage.server',
      'manage.branding',
      'manage.theme',
      'manage.terminology',
      'manage.spaces',
      'manage.categories',
      'manage.roles',
      'manage.invites',
      'manage.cosmetics',
      'manage.agent',
    ],
  },
  {
    id: 'moderation',
    label: 'Moderation',
    description: 'Acting on other people and what they posted.',
    permissions: [
      'moderate.messages',
      'moderate.members',
      'moderate.nicknames',
      'moderate.kick',
      'moderate.ban',
    ],
  },
  {
    id: 'messaging',
    label: 'Messaging',
    description: 'What a member may do inside a conversation.',
    permissions: [
      'space.view',
      'message.send',
      'message.attach',
      'message.embed',
      'message.react',
      'message.pin',
      'message.mentionEveryone',
    ],
  },
  {
    id: 'support',
    label: 'Support and knowledge',
    description: 'The question, solution and knowledge-base loop.',
    permissions: [
      'solution.markAny',
      'knowledge.promote',
      'knowledge.edit',
      'agent.ask',
      'reputation.award',
    ],
  },
  {
    id: 'events',
    label: 'Events and chapters',
    description: 'Proposing, approving and staffing what happens in person.',
    permissions: ['events.propose', 'events.approve', 'events.manageHosts', 'events.checkIn'],
  },
  {
    id: 'live',
    label: 'Audio and video',
    description: 'Being in a room and controlling it.',
    permissions: ['live.connect', 'live.speak', 'live.video', 'live.openRoom', 'live.moderate'],
  },
  {
    id: 'repositories',
    label: 'Repositories',
    description: 'Code attached to the community.',
    permissions: ['repo.link', 'repo.comment', 'repo.viewPrivate'],
  },
];

export const ALL_PERMISSIONS: PermissionKey[] = PERMISSION_GROUPS.flatMap(
  (group) => group.permissions,
);

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  'manage.server': 'Manage server',
  'manage.branding': 'Manage icon and banner',
  'manage.spaces': 'Manage spaces',
  'manage.categories': 'Manage categories',
  'manage.roles': 'Manage roles',
  'manage.theme': 'Manage theme',
  'manage.invites': 'Manage invites',
  'manage.cosmetics': 'Create cosmetics',
  'manage.terminology': 'Rename platform terms',
  'manage.agent': 'Configure Sib',
  'moderate.messages': 'Delete and moderate messages',
  'moderate.members': 'Time members out',
  'moderate.nicknames': 'Change nicknames',
  'moderate.kick': 'Remove members',
  'moderate.ban': 'Ban members',
  'space.view': 'See the space',
  'message.send': 'Send messages',
  'message.attach': 'Attach files and code',
  'message.embed': 'Embed links',
  'message.react': 'Add reactions',
  'message.pin': 'Pin messages',
  'message.mentionEveryone': 'Mention everyone',
  'knowledge.promote': 'Promote to knowledge base',
  'knowledge.edit': 'Edit knowledge articles',
  'solution.markAny': "Mark solutions on others' questions",
  'agent.ask': 'Ask the support agent',
  'events.approve': 'Approve proposed events',
  'events.propose': 'Propose events',
  'events.manageHosts': 'Verify hosts and ambassadors',
  'events.checkIn': 'Run the door and award stamps',
  'live.connect': 'Join live rooms',
  'live.speak': 'Speak in live rooms',
  'live.video': 'Share camera and screen',
  'live.openRoom': 'Open and close live rooms',
  'live.moderate': 'Mute and move others in a room',
  'repo.link': 'Link repositories',
  'repo.comment': 'Comment on code',
  'repo.viewPrivate': 'Read private repository content',
  'reputation.award': 'Award reputation directly',
};

/** Permissions only the owner may hand out, because they can be used to take the server. */
export const ESCALATING_PERMISSIONS: PermissionKey[] = [
  'manage.server',
  'manage.roles',
  'moderate.ban',
];

/* -------------------------------------------------------------- membership */

export interface ServerMembership {
  memberId: ID;
  serverId: ID;
  roleIds: ID[];
  /** one score per server; never transfers */
  reputation: number;
  joinedOn: string;
  /** server-scoped nickname, falls back to `Member.displayName` */
  nickname?: string;
}

/* ----------------------------------------------------------------- servers */

export interface Server {
  id: ID;
  name: string;
  /** short label rendered in the server rail */
  tag: string;
  description: string;
  iconColor: string;
  /** optional uploaded rail image; tag + colour remain the fallback */
  iconUrl?: string;
  bannerGradient: [string, string];
  /** optional uploaded sidebar header image */
  bannerUrl?: string;
  /** owner-chosen theme id, applied across the entire application */
  activeThemeId: ID;
  /** themes this server has installed and can switch between */
  themeIds: ID[];
  ownerId: ID;
  memberCount: number;
  onlineCount: number;
  /** the single configurable action pinned to the server header */
  primaryAction: PrimaryAction;
  /** owner-defined terminology overrides, per the canvas' custom-terminology note */
  terminology: {
    space: string;
    spacePlural: string;
    member: string;
    memberPlural: string;
    reputation: string;
  };
  categories: SpaceCategory[];
  /** repositories associated at server level */
  repositoryIds: ID[];
}

export interface PrimaryAction {
  label: string;
  kind: 'space' | 'event' | 'repo' | 'external';
  /** id of the target space, event or repository */
  targetId?: ID;
  icon: 'rocket' | 'calendar' | 'lifebuoy' | 'code' | 'sparkle';
}

export interface SpaceCategory {
  id: ID;
  name: string;
  spaceIds: ID[];
  /** collapsed state is UI state and lives in the store, not here */
}

/* ------------------------------------------------------------------ spaces */

export type SpaceType =
  | 'home'
  | 'updates'
  | 'chat'
  | 'forum'
  | 'knowledge'
  | 'repository'
  | 'project'
  | 'event'
  | 'chapter'
  | 'admin'
  | 'audio'
  | 'video'
  | 'custom';

export type CustomSpaceLayout = 'cards' | 'table' | 'feed';
export type CustomSpaceFieldType = 'text' | 'textarea' | 'number' | 'boolean' | 'date' | 'url';

export interface CustomSpaceField {
  name: string;
  label?: string;
  type: CustomSpaceFieldType;
  required?: boolean;
}

export interface CustomSpaceRecordType {
  name: string;
  label: string;
  fields: CustomSpaceField[];
}

export type CustomSpaceCapability =
  | 'records.read'
  | 'records.write'
  | 'server.spaces.read';

export type CustomSpaceAppPermission =
  | 'records.read'
  | 'records.write.own'
  | 'viewer.read'
  | 'toast.show';

/** The original first-party record renderer, retained as a safe fallback. */
export interface CustomSpaceManifestV1 {
  schemaVersion: 1;
  display: {
    layout: CustomSpaceLayout;
    titleField: string;
    summaryField?: string;
    statusField?: string;
  };
  recordTypes: CustomSpaceRecordType[];
  capabilities: CustomSpaceCapability[];
}

/**
 * A complete custom app. Its document runs in an opaque-origin iframe and can
 * reach Saibi only through the reviewed, typed bridge permissions below.
 */
export interface CustomSpaceManifestV2 {
  schemaVersion: 2;
  app: {
    kind: 'sandboxed-app';
    bridgeVersion: 1;
    document: string;
    permissions: CustomSpaceAppPermission[];
  };
  recordTypes: CustomSpaceRecordType[];
  capabilities: CustomSpaceCapability[];
}

export type CustomSpaceManifest = CustomSpaceManifestV1 | CustomSpaceManifestV2;

export interface CustomSpaceInstall {
  spaceId: ID;
  status: 'unpublished' | 'published';
  manifest: CustomSpaceManifest;
  publishedManifest?: CustomSpaceManifest;
  agentInstructions: string;
  publishedVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomSpaceRecord {
  id: ID;
  spaceId: ID;
  recordType: string;
  externalKey?: string;
  data: Record<string, unknown>;
  createdBy?: ID;
  createdAt: string;
  updatedAt: string;
}

export type CommunityUpdateStatus = 'draft' | 'published' | 'archived';
export type CommunityUpdateAudience = 'everyone' | 'members' | 'team';

/** A durable founder note: the canonical product story, separate from chat. */
export interface CommunityUpdate {
  spaceId?: ID;
  discussionSpaceId?: ID;
  discussionMessageId?: ID;
  id: ID;
  serverId: ID;
  authorId?: ID;
  title: string;
  body: string;
  status: CommunityUpdateStatus;
  audience: CommunityUpdateAudience;
  githubUrl?: string;
  githubChanges?: PublishedGitHubChange[];
  eventId?: ID;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Permissions inherit from the server by default. A space may override a
 * specific permission without detaching from the rest of the server's model,
 * which is why this is a sparse map rather than a full permission set.
 */
export interface PermissionOverride {
  permission: PermissionKey;
  /** role the override applies to; `null` means @everyone */
  roleId: ID | null;
  effect: 'allow' | 'deny';
}

export type Audience = 'team' | 'community';

export interface Space {
  audience?: Audience;
  id: ID;
  serverId: ID;
  type: SpaceType;
  name: string;
  topic?: string;
  /** null means "inherit everything from the server" */
  permissionOverrides: PermissionOverride[];
  unread: UnreadState;
  /** repository attached to this space, when the space is repo-backed */
  repositoryId?: ID;
  /** chapter this space belongs to, for event and chapter spaces */
  chapterId?: ID;
  /** live-room state, for audio and video spaces */
  room?: LiveRoom;
  /** whether the space is currently accepting new posts */
  archived?: boolean;
}

export interface UnreadState {
  hasUnread: boolean;
  /** count of messages directly addressed to the current member */
  mentions: number;
  /** approximate unread count, used for the sidebar weight only */
  count: number;
}

/* ---------------------------------------------------------------- messages */

export interface MessageReaction {
  emoji: string;
  /** custom server emoji render as an image chip rather than a glyph */
  customEmojiId?: ID;
  memberIds: ID[];
}

export interface CodeAttachment {
  filename: string;
  language: string;
  code: string;
  /** first line number, so excerpts from a real file keep their offsets */
  startLine: number;
  repositoryId?: ID;
  /** deep link target when the snippet comes out of a repository */
  path?: string;
}

export interface CodeComment {
  resolvedAt?: string;
  resolvedBy?: ID;
  id: ID;
  messageId: ID;
  authorId: ID;
  lineStart: number;
  lineEnd: number;
  body: string;
  /** replacement for the selected range; absent for an ordinary comment */
  suggestedCode?: string;
  createdAt: string;
}

export interface Message {
  id: ID;
  /**
   * A message belongs to exactly one home. `spaceId` is set for everything
   * posted in a server; `conversationId` is set for a private conversation,
   * which is not a space and has no server, roles or moderation behind it.
   */
  spaceId: ID | null;
  conversationId?: ID;
  /** null when the message is the server's agent talking */
  authorId: ID | null;
  body: string;
  sentAt: string;
  editedAt?: string;
  /** message this one replies to, rendered as a compact quote line */
  replyToId?: ID;
  code?: CodeAttachment;
  reactions: MessageReaction[];
  /** members who gave this message +rep */
  repFromIds?: ID[];
  pinned?: boolean;
  /** set when a message is authored by an agent rather than a member */
  agent?: AgentAuthor;
  /** repository card embedded in the message */
  repositoryId?: ID;
  /** event card embedded in the message */
  eventId?: ID;
}

export type AgentKind = 'support' | 'connector' | 'host' | 'insights';

export interface AgentAuthor {
  kind: AgentKind;
  name: string;
  /**
   * Agent output is always labelled and can never accept itself as a solution.
   * The canvas leaves response timing open; the prototype answers immediately
   * and marks confidence so a later timing policy can slot in unchanged.
   */
  confidence: 'high' | 'medium' | 'low';
  /** knowledge-base articles the answer drew on */
  sourceArticleIds: ID[];
}

/* --------------------------------------------------- private conversations */

export type ConversationKind = 'direct' | 'group';

/**
 * A private conversation.
 *
 * Deliberately not a space: it carries its own membership and read state, sits
 * under no server, and grants nobody — owner or moderator — a way in. A
 * `direct` conversation is exactly two people and is deduplicated when opened,
 * so messaging the same person twice reopens the same thread. A `group` is
 * named and can hold any number of members.
 */
export interface Conversation {
  id: ID;
  kind: ConversationKind;
  /** groups only; a direct conversation is named by whoever is in it */
  title?: string;
  memberIds: ID[];
  createdBy: ID;
  createdAt: string;
  /** newest message, denormalised so the list sorts without loading messages */
  lastMessageAt: string;
  /** the signed-in member's own read receipt, which is what drives unread */
  lastReadAt: string;
  unreadCount?: number;
}

/* --------------------------------------------------------- support & forum */

export type QuestionStatus = 'open' | 'answered' | 'solved';

export interface SupportQuestion {
  feedbackStatus?: 'received'|'planned'|'in-progress'|'shipped'|'not-planned';
  teamResponse?: string;
  shippedUpdateId?: ID;
  id: ID;
  spaceId: ID;
  authorId: ID;
  title: string;
  body: string;
  code?: CodeAttachment;
  tags: string[];
  createdAt: string;
  status: QuestionStatus;
  /** total reputation the author or a moderator may distribute */
  reputationPool: number;
  answers: SupportAnswer[];
  views: number;
  /** set once a moderator promotes a solved answer into the knowledge base */
  promotedArticleId?: ID;
}

export interface SupportAnswer {
  id: ID;
  questionId: ID;
  /** null when the answer comes from an agent */
  authorId: ID | null;
  agent?: AgentAuthor;
  body: string;
  code?: CodeAttachment;
  createdAt: string;
  /** helpful signals only; the canvas rules out public downvotes */
  helpfulMemberIds: ID[];
  /** marked by the asker or a moderator; several answers may share the fix */
  markedAsSolution: boolean;
  /** reputation actually awarded, once the split is confirmed */
  awardedReputation: number;
  /**
   * Set when the answer corrects an agent's suggestion. Correcting the agent is
   * itself reputable, so this drives a separate award reason.
   */
  correctsAnswerId?: ID;
}

export interface KnowledgeArticle {
  audience?: Audience;
  spaceId?: ID;
  id: ID;
  serverId: ID;
  title: string;
  summary: string;
  body: string;
  tags: string[];
  /** the question this was promoted from, when applicable */
  sourceQuestionId?: ID;
  /** promotion is never automatic; this records who approved it */
  promotedById: ID;
  promotedAt: string;
  code?: CodeAttachment;
}

/* ------------------------------------------------------------ repositories */

export interface Repository {
  id: ID;
  name: string;
  owner: string;
  description: string;
  language: string;
  languageColor: string;
  stars: number;
  forks: number;
  openIssues: number;
  openPullRequests: number;
  defaultBranch: string;
  /** GitHub's own id, so a rename or transfer still resolves to the same repo */
  githubId?: number;
  htmlUrl?: string;
  homepage?: string;
  /**
   * A private repository is linked by somebody who can see it. Everybody else
   * in the server gets the card and no code, so the interface has to know.
   */
  visibility?: 'public' | 'private' | 'internal';
  license?: string;
  watchers?: number;
  pushedAt?: string;
  /** when the row was last refreshed from GitHub; unset means never */
  syncedAt?: string;
  lastCommit: {
    message: string;
    authorId: ID;
    /** GitHub login, for a committer who is not a Saibi member */
    authorLogin?: string;
    authorAvatarUrl?: string;
    url?: string;
    sha: string;
    at: string;
  };
  topics: string[];
  contributors: RepoContributor[];
  issues: RepoIssue[];
  pullRequests: RepoPullRequest[];
  readmeExcerpt: string;
  files: CodeAttachment[];
}

export interface RepoContributor {
  memberId: ID;
  commits: number;
  additions: number;
  deletions: number;
}

export interface RepoIssue {
  id: ID;
  number: number;
  title: string;
  state: 'open' | 'closed';
  /** empty when the author is a GitHub account with no Saibi member behind it */
  authorId: ID;
  authorLogin?: string;
  authorAvatarUrl?: string;
  url?: string;
  labels: { name: string; color: string }[];
  comments: number;
  openedAt: string;
}

export interface RepoPullRequest {
  id: ID;
  number: number;
  title: string;
  state: 'open' | 'merged' | 'draft';
  authorId: ID;
  authorLogin?: string;
  authorAvatarUrl?: string;
  url?: string;
  additions: number;
  deletions: number;
  filesChanged: number;
  reviewers: ID[];
  /** GitHub logins for reviewers with no Saibi member behind them */
  reviewerLogins?: string[];
  openedAt: string;
}

/**
 * The canvas records "repository as space or attachable object" as an open
 * decision. The prototype keeps both doors open: a repository is its own
 * object, and `RepositoryLink` attaches it to anything. Repo-backed spaces
 * simply hold a `repositoryId`, so promoting or demoting a repository between
 * the two models is a data change, not a component rewrite.
 */
export interface RepositoryLink {
  repositoryId: ID;
  targetType: 'server' | 'space' | 'profile' | 'project' | 'event';
  targetId: ID;
}

/* ---------------------------------------------------------------- projects */

export interface Project {
  id: ID;
  spaceId: ID;
  name: string;
  summary: string;
  status: 'proposed' | 'active' | 'shipped';
  leadIds: ID[];
  contributorIds: ID[];
  repositoryIds: ID[];
  milestones: { label: string; done: boolean }[];
  openRoles: string[];
  updatedAt: string;
}

/* ------------------------------------------------------------------ events */

export type EventProposalStatus = 'draft' | 'awaiting-approval' | 'approved' | 'declined';

export interface Chapter {
  audience?: Audience;
  id: ID;
  serverId: ID;
  name: string;
  city: string;
  country: string;
  memberCount: number;
  ambassadorIds: ID[];
  spaceId: ID;
  foundedOn: string;
}

export interface CommunityEvent {
  timezone?:string;
  joinUrl?:string;
  recap?:string;
  recapPublishedAt?:string;
  seriesId?:ID;
  audience?: Audience;
  spaceId?: ID;
  id: ID;
  serverId: ID;
  chapterId?: ID;
  title: string;
  summary: string;
  /** what kind of ritual this is, drawn from the server's event blueprints */
  blueprint: 'run-club' | 'build-night' | 'breakfast' | 'coworking' | 'talk';
  hostId: ID;
  /** ambassadors co-running the event, distinct from the host */
  ambassadorIds: ID[];
  startsAt: string;
  durationMinutes: number;
  venue: string;
  address: string;
  capacity: number;
  attendeeIds: ID[];
  waitlistIds: ID[];
  /** who was registered at the door as actually turning up, and so stamped */
  attendedIds: ID[];
  /** members propose, the server team approves */
  proposalStatus: EventProposalStatus;
  proposedById: ID;
  approvedById?: ID;
  recurrence?: {
    rule: string;
    /** number of times the ritual has already run */
    occurrences: number;
  };
  linkedRepositoryId?: ID;
  linkedProjectId?: ID;
  coverGradient: [string, string];
}

export type RsvpState = 'going' | 'waitlisted' | 'not-going';

/* --------------------------------------------------------------- passport */

/**
 * Pass[port].
 *
 * A stamp is the design; a `PassportEntry` is somebody holding one. They are
 * separate because the design belongs to the event and is visible before
 * anybody has earned it — an event shows the stamp you would get for turning
 * up, which is most of the reason to turn up.
 *
 * Stamps travel the way identity does. Reputation stops at the edge of the
 * server that granted it; a stamp does not, because being somewhere happened
 * whoever is looking.
 */
export type StampShape = 'round' | 'oval' | 'shield' | 'hex' | 'diamond';

/** The device inked in the middle. Mirrors the event blueprints, plus a plain seal. */
export type StampMark = CommunityEvent['blueprint'] | 'seal';

export interface Stamp {
  id: ID;
  /** the community that issued it; empty once that community has closed */
  serverId: ID;
  /**
   * The issuing community's name, copied onto the stamp when it is cut. A
   * passport outlives the servers in it: closing a community must not reach
   * into other people's profiles and delete the evenings they turned up to.
   */
  issuer: string;
  /** the event this was issued for; absent for a stamp cut by hand */
  eventId?: ID;
  name: string;
  /** where it was earned, inked under the mark */
  place: string;
  /** optional short monogram, at most four characters */
  glyph: string;
  shape: StampShape;
  mark: StampMark;
  ink: string;
  inkSoft: string;
  issuedOn: string;
}

/** One stamp in one member's passport. */
export interface PassportEntry {
  stampId: ID;
  memberId: ID;
  eventId?: ID;
  awardedAt: string;
  /** who ran the door; a stamp is never self-awarded */
  awardedById?: ID;
}

/** The mini profile shows five. Everything else counts up to it. */
export const SHOWCASE_LIMIT = 5;

/* ------------------------------------------------------------------- live */

export interface LiveRoom {
  id: ID;
  /** closed rooms cannot be joined; only permitted roles may reopen them */
  state: 'open' | 'closed';
  /** null until a moderator opens the room */
  openedById: ID | null;
  openedAt?: string;
  topic?: string;
  participants: LiveParticipant[];
  capacity: number;
  /** video rooms render tiles, audio rooms render a speaker list */
  medium: 'audio' | 'video';
}

export interface LiveParticipant {
  memberId: ID;
  muted: boolean;
  videoOn: boolean;
  /** drives the speaking ring on the avatar */
  speaking: boolean;
  screenSharing: boolean;
  joinedAt: string;
}

/* -------------------------------------------------------------- cosmetics */

export type CosmeticKind = 'frame' | 'banner' | 'emoji' | 'sticker' | 'badge';

export type CosmeticSource =
  | { kind: 'purchase'; price: number }
  | { kind: 'achievement'; requirement: string }
  | { kind: 'event'; eventName: string }
  | { kind: 'role'; roleName: string };

export interface Cosmetic {
  id: ID;
  kind: CosmeticKind;
  name: string;
  /** the server that created and distributes it; null for Saibi-issued items */
  serverId: ID | null;
  source: CosmeticSource;
  owned: boolean;
  /**
   * Cosmetic styling is expressed as constrained tokens, never as free CSS.
   * The renderer only reads these fields, so nothing a creator submits can
   * reach the document beyond the shapes below.
   */
  style: CosmeticStyle;
  /** short glyph for emoji and sticker cosmetics */
  glyph?: string;
}

export interface CosmeticStyle {
  /** template chosen from a fixed catalogue */
  template: FrameTemplate | BannerTemplate;
  /** at most two colours, sampled from a fixed palette */
  colors: [string] | [string, string];
  /** controlled accent glyph, chosen from a whitelist */
  accent?: 'star' | 'spark' | 'orbit' | 'wave' | 'none';
}

export type FrameTemplate = 'ring' | 'dual-ring' | 'notch' | 'orbit' | 'crest';
export type BannerTemplate = 'linear' | 'split' | 'grid' | 'arc' | 'flat';

export const FRAME_TEMPLATES: FrameTemplate[] = ['ring', 'dual-ring', 'notch', 'orbit', 'crest'];
export const BANNER_TEMPLATES: BannerTemplate[] = ['linear', 'split', 'grid', 'arc', 'flat'];

/** The complete palette a cosmetic creator may draw from. Nothing else parses. */
export const COSMETIC_PALETTE = [
  '#EF143E',
  '#1D29FF',
  '#F0A202',
  '#12B886',
  '#8B5CF6',
  '#EC4899',
  '#0EA5E9',
  '#E4E7F2',
  '#5A6178',
] as const;

/* ------------------------------------------------------------------ themes */

/**
 * Server themes recolour the whole application. They are a fixed set of tokens,
 * not arbitrary CSS, so a theme can never hide moderation, safety or account
 * controls. `ThemeTokens` is the entire surface a theme author can touch.
 */
export interface ServerTheme {
  id: ID;
  name: string;
  author: string;
  /** null for themes Saibi ships itself */
  serverId: ID | null;
  appearance: 'dark' | 'light';
  tokens: ThemeTokens;
  /** small preview swatches for the theme library */
  preview: [string, string, string];
}

export interface ThemeTokens {
  'surface-base': string;
  'surface-rail': string;
  'surface-sidebar': string;
  'surface-content': string;
  'surface-panel': string;
  'surface-raised': string;
  'surface-input': string;
  'surface-hover': string;
  'surface-active': string;
  'border-subtle': string;
  'border-strong': string;
  'text-primary': string;
  'text-secondary': string;
  'text-muted': string;
  /** button and chip fill; pairs with `accent-contrast` for label text */
  'accent': string;
  'accent-hover': string;
  'accent-contrast': string;
  /** accent used as text on a surface, held to a higher contrast bar */
  'accent-text': string;
  'accent-soft': string;
  'positive': string;
  'warning': string;
  'danger': string;
  'code-bg': string;
  'code-gutter': string;
  'code-keyword': string;
  'code-string': string;
  'code-function': string;
  'code-comment': string;
  'code-number': string;
  'code-punctuation': string;
  'code-type': string;
}

export const THEME_TOKEN_KEYS = [
  'surface-base',
  'surface-rail',
  'surface-sidebar',
  'surface-content',
  'surface-panel',
  'surface-raised',
  'surface-input',
  'surface-hover',
  'surface-active',
  'border-subtle',
  'border-strong',
  'text-primary',
  'text-secondary',
  'text-muted',
  'accent',
  'accent-hover',
  'accent-contrast',
  'accent-text',
  'accent-soft',
  'positive',
  'warning',
  'danger',
  'code-bg',
  'code-gutter',
  'code-keyword',
  'code-string',
  'code-function',
  'code-comment',
  'code-number',
  'code-punctuation',
  'code-type',
] as const satisfies readonly (keyof ThemeTokens)[];

/* -------------------------------------------------------- space access */

/**
 * What a role may do in one space.
 *
 * Not stored as itself: it is the pair of `space.view` and `message.send`
 * resolved for that role in that space, which is why the per-space permission
 * editor and the per-role space matrix can disagree about nothing — they are
 * writing the same overrides.
 */
export type SpaceAccess = 'none' | 'read' | 'write';

export const SPACE_ACCESS_LABELS: Record<SpaceAccess, string> = {
  none: 'No access',
  read: 'Read only',
  write: 'Read and write',
};

export const SPACE_ACCESS_HINTS: Record<SpaceAccess, string> = {
  none: 'The space is not listed, and its messages cannot be read.',
  read: 'The space is visible and readable, but nothing can be posted.',
  write: 'Full access, the same as anywhere else in the server.',
};

/* ------------------------------------------------------------- the agent */

export type AgentConfidence = 'high' | 'medium' | 'low';

/**
 * A server's support agent.
 *
 * One per server and independent of every other: it reads that server's
 * approved knowledge base and nothing else, so a member of two communities gets
 * two agents that know nothing about each other. The isolation lives in the
 * database — `agent_corpus()` filters on the server id — rather than in
 * whatever prompt the client happens to assemble.
 */
export interface ServerAgent {
  serverId: ID;
  /** always `sib` — platform-owned; not owner-editable */
  handle: string;
  /** Sib's platform-owned profile picture */
  avatarUrl?: string;
  /** off until somebody turns it on; an empty knowledge base has nothing to say */
  enabled: boolean;
  /** always `Sib` — platform-owned; not owner-editable */
  name: string;
  /**
   * The owner's routing brief. Jev uses it as context for bounded decisions;
   * visible prose comes from Saibi templates and approved source excerpts.
   */
  systemPrompt: string;
  /** whether it answers when asked, or on every new question */
  answerMode: 'on-request' | 'automatic';
  /** below this the agent says it does not know rather than guessing */
  confidenceFloor: AgentConfidence;
  /** runs per hour across the whole server, because the API key is a shared cost */
  hourlyLimit: number;
  updatedAt: string;
}

/** What the agent did with one request, whether or not it produced an answer. */
export interface AgentOutcome {
  answered: boolean;
  confidence: AgentConfidence;
  /** the answer, when it answered */
  body?: string;
  /** why it did not, when it did not */
  reason?: string;
  articleIds: ID[];
}

/* ------------------------------------------------------- reputation ledger */

export type ReputationReason =
  | 'solution-accepted'
  | 'solution-split'
  | 'agent-corrected'
  | 'knowledge-promoted'
  | 'event-hosted'
  | 'review-completed';

export interface ReputationEvent {
  id: ID;
  serverId: ID;
  memberId: ID;
  amount: number;
  reason: ReputationReason;
  detail: string;
  at: string;
}

export const REPUTATION_REASON_LABELS: Record<ReputationReason, string> = {
  'solution-accepted': 'Answer accepted',
  'solution-split': 'Shared solution',
  'agent-corrected': 'Corrected the support agent',
  'knowledge-promoted': 'Answer added to knowledge base',
  'event-hosted': 'Hosted an event',
  'review-completed': 'Completed a review',
};

/** Only these publisher-reviewed fields are visible to the update audience. */
export interface PublishedGitHubChange {
  url: string;
  title: string;
  kind: 'release' | 'pull request' | 'commit';
  private: boolean;
}
