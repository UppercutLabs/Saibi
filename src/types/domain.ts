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
  /** servers this member has chosen to show publicly */
  visibleServerIds: ID[];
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
 * Discord-style roles: owner-defined, ordered, permission-bearing. Only the
 * highest-ranked role a member holds is shown beside their name.
 */
export interface Role {
  id: ID;
  serverId: ID;
  name: string;
  /** null renders the default username treatment */
  color: string | null;
  /** lower `rank` sorts higher in the hierarchy; rank 0 is the top role */
  rank: number;
  permissions: PermissionKey[];
  /** roles granted automatically once server reputation crosses this score */
  reputationThreshold?: number;
  /** shown in the roles panel so members understand how to earn it */
  earnedBy?: string;
  hoisted: boolean;
}

export type PermissionKey =
  | 'manage.server'
  | 'manage.spaces'
  | 'manage.roles'
  | 'manage.theme'
  | 'manage.cosmetics'
  | 'moderate.messages'
  | 'moderate.members'
  | 'knowledge.promote'
  | 'solution.markAny'
  | 'events.approve'
  | 'events.propose'
  | 'live.openRoom'
  | 'message.send'
  | 'message.pin';

export const ALL_PERMISSIONS: PermissionKey[] = [
  'manage.server',
  'manage.spaces',
  'manage.roles',
  'manage.theme',
  'manage.cosmetics',
  'moderate.messages',
  'moderate.members',
  'knowledge.promote',
  'solution.markAny',
  'events.approve',
  'events.propose',
  'live.openRoom',
  'message.send',
  'message.pin',
];

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  'manage.server': 'Manage server',
  'manage.spaces': 'Manage spaces',
  'manage.roles': 'Manage roles',
  'manage.theme': 'Manage theme',
  'manage.cosmetics': 'Create cosmetics',
  'moderate.messages': 'Moderate messages',
  'moderate.members': 'Moderate members',
  'knowledge.promote': 'Promote to knowledge base',
  'solution.markAny': "Mark solutions on others' questions",
  'events.approve': 'Approve proposed events',
  'events.propose': 'Propose events',
  'live.openRoom': 'Open and close live rooms',
  'message.send': 'Send messages',
  'message.pin': 'Pin messages',
};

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
  | 'chat'
  | 'forum'
  | 'knowledge'
  | 'repository'
  | 'project'
  | 'event'
  | 'chapter'
  | 'audio'
  | 'video';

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

export interface Space {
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

export interface Message {
  id: ID;
  spaceId: ID;
  authorId: ID;
  body: string;
  sentAt: string;
  editedAt?: string;
  /** message this one replies to, rendered as a compact quote line */
  replyToId?: ID;
  code?: CodeAttachment;
  reactions: MessageReaction[];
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

/* --------------------------------------------------------- support & forum */

export type QuestionStatus = 'open' | 'answered' | 'solved';

export interface SupportQuestion {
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
  lastCommit: {
    message: string;
    authorId: ID;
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
  authorId: ID;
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
  additions: number;
  deletions: number;
  filesChanged: number;
  reviewers: ID[];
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
