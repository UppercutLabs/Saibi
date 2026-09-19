import {
  ALL_PERMISSIONS,
  ROLE_STYLE_BY_ID,
  type CodeAttachment,
  type ID,
  type Member,
  type Message,
  type PermissionKey,
  type PermissionOverride,
  type Role,
  type RoleStyleId,
  type Server,
  type ServerMembership,
  type Space,
  type SpaceType,
  type UnreadState,
} from '../types/domain';

export interface ProfileRow {
  id: string;
  handle: string | null;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  pronouns?: string | null;
  location?: string | null;
  /** absent until the passport migration lands, so it is optional here */
  showcase_stamp_ids?: string[] | null;
  created_at: string;
}

export interface ServerRow {
  id: string;
  name: string;
  tag: string;
  description: string;
  icon_color: string;
  icon_url?: string | null;
  banner_url?: string | null;
  banner_from?: string | null;
  banner_to?: string | null;
  owner_id: string;
  active_theme_id: string;
  terminology: Server['terminology'];
}

export interface CategoryRow {
  id: string;
  server_id: string;
  name: string;
  position: number;
}

export interface SpaceRow {
  audience?: 'team' | 'community';
  id: string;
  server_id: string;
  category_id: string | null;
  type: string;
  name: string;
  topic: string;
  position: number;
  permission_overrides: PermissionOverride[];
  repository_id?: string | null;
  chapter_id?: string | null;
  archived?: boolean | null;
}

export interface MembershipRow {
  server_id: string;
  user_id: string;
  reputation: number;
  joined_at: string;
}

export interface RoleRow {
  is_staff?: boolean;
  id: string;
  server_id: string;
  name: string;
  color: string | null;
  color_secondary: string | null;
  style: string;
  rank: number;
  permissions: string[];
  reputation_threshold: number | null;
  earned_by: string | null;
  hoisted: boolean;
  allow_affiliation?: boolean;
  is_default: boolean;
}

export interface MemberRoleRow {
  role_id: string;
  user_id: string;
  server_id: string;
}

export interface MessageRow {
  id: string;
  /** null for a message in a private conversation */
  space_id: string | null;
  conversation_id?: string | null;
  author_id: string;
  body: string;
  reply_to_id: string | null;
  sent_at: string;
  edited_at: string | null;
  pinned?: boolean;
  /** set when the row is the server's agent talking; author_id is null then */
  is_agent?: boolean | null;
  agent_confidence?: string | null;
  source_article_ids?: string[] | null;
  code?: unknown | null;
}

const SPACE_TYPES: SpaceType[] = [
  'home',
  'updates',
  'chat',
  'forum',
  'knowledge',
  'repository',
  'project',
  'event',
  'chapter',
  'admin',
  'audio',
  'video',
  'custom',
];

export function initialsFrom(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function mapMember(row: ProfileRow, serverIds: ID[]): Member {
  const handle = row.handle?.replace(/^@/, '') || 'member';
  return {
    id: row.id,
    handle,
    displayName: row.display_name,
    avatarColor: '#ef143e',
    avatarUrl: row.avatar_url ?? undefined,
    initials: initialsFrom(row.display_name),
    bio: row.bio ?? '',
    pronouns: row.pronouns ?? undefined,
    location: row.location ?? undefined,
    presence: 'online',
    joinedSaibi: row.created_at.slice(0, 10),
    githubHandle: handle,
    pinnedRepositoryIds: [],
    cosmetics: { frameId: null, bannerId: null, badgeIds: [] },
    achievements: [],
    showcaseStampIds: (row.showcase_stamp_ids ?? []) as ID[],
    visibleServerIds: serverIds,
  };
}

export function mapSpace(row: SpaceRow): Space {
  const type = SPACE_TYPES.includes(row.type as SpaceType) ? (row.type as SpaceType) : 'chat';
  return {
    audience: row.audience ?? 'community',
    id: row.id,
    serverId: row.server_id,
    type,
    name: row.name,
    topic: row.topic || undefined,
    permissionOverrides: Array.isArray(row.permission_overrides) ? row.permission_overrides : [],
    // The repository a repo-backed space points at. It was never read out of
    // the row, which is why a repository space could be created and then had no
    // way to ever show a repository.
    repositoryId: row.repository_id ?? undefined,
    chapterId: row.chapter_id ?? undefined,
    archived: row.archived ?? false,
    unread: { hasUnread: false, mentions: 0, count: 0 },
  };
}

export function mapServer(
  row: ServerRow,
  categories: CategoryRow[],
  spaces: SpaceRow[],
  memberCount: number,
): Server {
  const spaceByCat = new Map<string, ID[]>();
  for (const space of [...spaces].sort((a, b) => a.position - b.position)) {
    if (!space.category_id) continue;
    const list = spaceByCat.get(space.category_id) ?? [];
    list.push(space.id);
    spaceByCat.set(space.category_id, list);
  }

  const general = spaces.find((s) => s.name === 'general') ?? spaces[0];

  return {
    id: row.id,
    name: row.name,
    tag: row.tag,
    description: row.description,
    iconColor: row.icon_color,
    iconUrl: row.icon_url ?? undefined,
    bannerGradient: [row.banner_from || '#3a1620', row.banner_to || '#12070c'],
    bannerUrl: row.banner_url ?? undefined,
    activeThemeId: row.active_theme_id || 'theme-ember',
    themeIds: ['theme-ember', 'theme-midnight', 'theme-fieldnote'],
    ownerId: row.owner_id,
    memberCount,
    onlineCount: Math.min(memberCount, 1),
    primaryAction: general
      ? { label: 'Say hello', kind: 'space', targetId: general.id, icon: 'sparkle' }
      : { label: 'Browse', kind: 'space', icon: 'sparkle' },
    terminology: row.terminology ?? {
      space: 'space',
      spacePlural: 'spaces',
      member: 'member',
      memberPlural: 'members',
      reputation: 'reputation',
    },
    categories: [...categories]
      .filter((c) => c.server_id === row.id)
      .sort((a, b) => a.position - b.position)
      .map((c) => ({
        id: c.id,
        name: c.name,
        spaceIds: spaceByCat.get(c.id) ?? [],
      })),
    repositoryIds: [],
  };
}

export function mapMembership(row: MembershipRow, roleIds: ID[] = []): ServerMembership {
  return {
    memberId: row.user_id,
    serverId: row.server_id,
    roleIds,
    reputation: row.reputation,
    joinedOn: row.joined_at.slice(0, 10),
  };
}

/**
 * A role row from Postgres. `permissions` is a plain text[] there, so unknown
 * keys are filtered out here rather than trusted: a permission removed from the
 * product should stop granting anything even while old rows still name it.
 */
export function mapRole(row: RoleRow): Role {
  const known = new Set<string>(ALL_PERMISSIONS);
  const style = (row.style in ROLE_STYLE_BY_ID ? row.style : 'flat') as RoleStyleId;
  return {
    isStaff: row.is_staff ?? false,
    id: row.id,
    serverId: row.server_id,
    name: row.name,
    color: row.color,
    colorSecondary: row.color_secondary,
    style,
    rank: row.rank,
    permissions: (row.permissions ?? []).filter((p): p is PermissionKey => known.has(p)),
    reputationThreshold: row.reputation_threshold ?? undefined,
    earnedBy: row.earned_by ?? undefined,
    hoisted: row.hoisted,
    allowsAffiliation: row.allow_affiliation ?? false,
    isDefault: row.is_default,
  };
}

/**
 * `name` is the generic fallback for an agent message. The display name is the
 * server's live `server_agents.name`, resolved where the message is rendered,
 * so renaming the agent renames it on everything it has ever said.
 */
export function mapMessage(row: MessageRow): Message {
  const confidence = row.agent_confidence ?? 'medium';
  return {
    id: row.id,
    spaceId: row.space_id ?? null,
    conversationId: row.conversation_id ?? undefined,
    pinned: row.pinned ?? false,
    authorId: row.author_id,
    agent: row.is_agent
      ? {
          kind: 'support',
          name: 'Support agent',
          confidence: (['high', 'medium', 'low'].includes(confidence)
            ? confidence
            : 'medium') as NonNullable<Message['agent']>['confidence'],
          sourceArticleIds: row.source_article_ids ?? [],
        }
      : undefined,
    body: row.body,
    code: mapCodeAttachment(row.code),
    sentAt: row.sent_at,
    editedAt: row.edited_at ?? undefined,
    replyToId: row.reply_to_id ?? undefined,
    reactions: [],
    repFromIds: [],
  };
}

/** Postgres JSON is untrusted at this boundary; malformed historic rows render as ordinary messages. */
export function mapCodeAttachment(value: unknown): CodeAttachment | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const code = value as Record<string, unknown>;
  if (
    typeof code.filename !== 'string' || !code.filename.trim() ||
    typeof code.language !== 'string' || !code.language.trim() ||
    typeof code.code !== 'string' || !code.code.trim()
  ) return undefined;

  const startLine = typeof code.startLine === 'number' && Number.isFinite(code.startLine)
    ? Math.max(1, Math.floor(code.startLine))
    : 1;
  return {
    filename: code.filename,
    language: code.language,
    code: code.code,
    startLine,
    repositoryId: typeof code.repositoryId === 'string' ? code.repositoryId : undefined,
    path: typeof code.path === 'string' ? code.path : undefined,
  };
}

export function defaultSpaceId(spaces: Space[]): ID | undefined {
  return (
    spaces.find((s) => s.name === 'general')?.id ??
    spaces.find((s) => s.type === 'chat')?.id ??
    spaces[0]?.id
  );
}

export function unreadFromSpaces(spaces: Space[]): Record<ID, UnreadState> {
  return Object.fromEntries(spaces.map((s) => [s.id, s.unread]));
}

export interface CommunitySnapshot {
  currentMemberId: ID;
  members: Member[];
  servers: Server[];
  spaces: Space[];
  memberships: ServerMembership[];
  messages: Message[];
  activeServerId: ID;
  activeSpaceIdByServer: Record<ID, ID>;
  activeThemeByServer: Record<ID, ID>;
  unread: Record<ID, UnreadState>;
  /** last-read timestamp per space, so unread can be recomputed as messages land */
  reads: Record<ID, string>;
  reputation: Record<ID, Record<ID, number>>;
  roles: Role[];
  ledger: import('../types/domain').ReputationEvent[];
  questions: import('../types/domain').SupportQuestion[];
  articles?: import('../types/domain').KnowledgeArticle[];
  chapters: import('../types/domain').Chapter[];
  events: import('../types/domain').CommunityEvent[];
  projects: import('../types/domain').Project[];
  repositories: import('../types/domain').Repository[];
  cosmetics: import('../types/domain').Cosmetic[];
  themes: import('../types/domain').ServerTheme[];
  rooms: Record<ID, import('../types/domain').LiveRoom>;
  rsvps: Record<ID, import('../types/domain').RsvpState>;
  /** one support agent per server; independent of every other server's */
  agents: Record<ID, import('../types/domain').ServerAgent>;
  /** every stamp design in reach: issued by these servers, or held by these members */
  stamps: import('../types/domain').Stamp[];
  /** awarded stamps, keyed by member id */
  passport: Record<ID, import('../types/domain').PassportEntry[]>;
  /** the signed-in member's own showcase, which the mini profile renders */
  showcaseStampIds: ID[];
  equipped: import('../types/domain').EquippedCosmetics;
}
