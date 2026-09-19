/**
 * Chapters, events, projects, repositories, cosmetics, themes and live rooms.
 *
 * Every one of these was a fixture keyed to a server that does not exist live,
 * which is why those spaces rendered empty on the real Saibi server.
 */

import { supabase } from '../lib/supabase';
import { loadServerAgents } from './agent';
import type {
  Chapter,
  CommunityEvent,
  Cosmetic,
  CosmeticKind,
  CosmeticSource,
  ID,
  LiveRoom,
  Project,
  Repository,
  RsvpState,
  ServerAgent,
  ServerTheme,
  ThemeTokens,
} from '../types/domain';
import { THEME_TOKEN_KEYS } from '../types/domain';

/* -------------------------------------------------------------- chapters */

interface ChapterRow {
  audience?: 'team' | 'community';
  id: string;
  server_id: string;
  name: string;
  city: string;
  country: string;
  space_id: string | null;
  founded_on: string;
}

export function mapChapter(row: ChapterRow, ambassadorIds: ID[], memberCount: number): Chapter {
  return {
    audience: row.audience ?? 'community',
    id: row.id,
    serverId: row.server_id,
    name: row.name,
    city: row.city,
    country: row.country,
    memberCount,
    ambassadorIds,
    spaceId: row.space_id ?? '',
    foundedOn: row.founded_on,
  };
}

/* ---------------------------------------------------------------- events */

interface EventRow {
  timezone?:string;
  join_url?:string|null;
  recap?:string;
  recap_published_at?:string|null;
  series_id?:string|null;
  audience?: 'team' | 'community';
  space_id?: string | null;
  id: string;
  server_id: string;
  chapter_id: string | null;
  title: string;
  summary: string;
  blueprint: string;
  host_id: string | null;
  starts_at: string;
  duration_minutes: number;
  venue: string;
  address: string;
  capacity: number;
  proposal_status: string;
  proposed_by: string | null;
  approved_by: string | null;
  recurrence_rule: string | null;
  occurrences: number;
  cover_from: string;
  cover_to: string;
  linked_repository_id: string | null;
  linked_project_id: string | null;
}

interface AttendeeRow {
  event_id: string;
  user_id: string;
  state: string;
  /** null until somebody registers them at the door; absent before the passport migration */
  attended_at?: string | null;
}

const BLUEPRINTS: CommunityEvent['blueprint'][] = [
  'run-club',
  'build-night',
  'breakfast',
  'coworking',
  'talk',
];

export function mapEvent(row: EventRow, attendees: AttendeeRow[]): CommunityEvent {
  const forEvent = attendees.filter((a) => a.event_id === row.id);
  return {
    audience: row.audience ?? 'community',
    spaceId: row.space_id ?? undefined,
    id: row.id,
    serverId: row.server_id,
    chapterId: row.chapter_id ?? undefined,
    timezone:row.timezone,
    joinUrl:row.join_url??undefined,
    recap:row.recap,
    recapPublishedAt:row.recap_published_at??undefined,
    seriesId:row.series_id??undefined,
    title: row.title,
    summary: row.summary,
    blueprint: (BLUEPRINTS.includes(row.blueprint as CommunityEvent['blueprint'])
      ? row.blueprint
      : 'talk') as CommunityEvent['blueprint'],
    hostId: row.host_id ?? '',
    ambassadorIds: [],
    startsAt: row.starts_at,
    durationMinutes: row.duration_minutes,
    venue: row.venue,
    address: row.address,
    capacity: row.capacity,
    attendeeIds: forEvent.filter((a) => a.state === 'going').map((a) => a.user_id),
    waitlistIds: forEvent.filter((a) => a.state === 'waitlisted').map((a) => a.user_id),
    attendedIds: forEvent.filter((a) => a.attended_at).map((a) => a.user_id),
    proposalStatus: row.proposal_status as CommunityEvent['proposalStatus'],
    proposedById: row.proposed_by ?? '',
    approvedById: row.approved_by ?? undefined,
    recurrence: row.recurrence_rule
      ? { rule: row.recurrence_rule, occurrences: row.occurrences }
      : undefined,
    linkedRepositoryId: row.linked_repository_id ?? undefined,
    linkedProjectId: row.linked_project_id ?? undefined,
    coverGradient: [row.cover_from, row.cover_to],
  };
}

/* -------------------------------------------------------------- projects */

interface ProjectRow {
  id: string;
  server_id: string;
  space_id: string | null;
  name: string;
  summary: string;
  status: string;
  milestones: { label: string; done: boolean }[];
  open_roles: string[];
  updated_at: string;
}

interface ProjectMemberRow {
  project_id: string;
  user_id: string;
  role: string;
}

export function mapProject(row: ProjectRow, members: ProjectMemberRow[]): Project {
  const forProject = members.filter((m) => m.project_id === row.id);
  return {
    id: row.id,
    spaceId: row.space_id ?? '',
    name: row.name,
    summary: row.summary,
    status: row.status as Project['status'],
    leadIds: forProject.filter((m) => m.role === 'lead').map((m) => m.user_id),
    contributorIds: forProject.filter((m) => m.role === 'contributor').map((m) => m.user_id),
    repositoryIds: [],
    milestones: Array.isArray(row.milestones) ? row.milestones : [],
    openRoles: row.open_roles ?? [],
    updatedAt: row.updated_at,
  };
}

/* ---------------------------------------------------------- repositories */

interface RepositoryRow {
  id: string;
  server_id: string;
  owner: string;
  name: string;
  description: string;
  language: string;
  language_color: string;
  default_branch: string;
  topics: string[];
  readme_excerpt: string;
  stars: number;
  forks: number;
  open_issues: number;
  open_pull_requests: number;
  github_id?: number | null;
  html_url?: string | null;
  homepage?: string | null;
  visibility?: string | null;
  license?: string | null;
  watchers?: number | null;
  pushed_at?: string | null;
  synced_at?: string | null;
}

/**
 * Issues, pull requests and file contents come from GitHub, which needs a
 * server-side token exchange this client deliberately does not have. The row
 * carries the metadata a community needs to talk about a repo; the live lists
 * arrive empty until that sync exists.
 */
export function mapRepository(row: RepositoryRow): Repository {
  return {
    id: row.id,
    name: row.name,
    owner: row.owner,
    description: row.description,
    language: row.language,
    languageColor: row.language_color,
    stars: row.stars,
    forks: row.forks,
    openIssues: row.open_issues,
    openPullRequests: row.open_pull_requests,
    defaultBranch: row.default_branch,
    githubId: row.github_id ?? undefined,
    htmlUrl: row.html_url || `https://github.com/${row.owner}/${row.name}`,
    homepage: row.homepage || undefined,
    visibility: (row.visibility as Repository['visibility']) ?? 'public',
    license: row.license || undefined,
    watchers: row.watchers ?? undefined,
    pushedAt: row.pushed_at ?? undefined,
    syncedAt: row.synced_at ?? undefined,
    lastCommit: { message: '', authorId: '', sha: '', at: new Date().toISOString() },
    topics: row.topics ?? [],
    contributors: [],
    issues: [],
    pullRequests: [],
    readmeExcerpt: row.readme_excerpt,
    files: [],
  };
}

/* ------------------------------------------------------------- cosmetics */

interface CosmeticRow {
  id: string;
  kind: string;
  name: string;
  server_id: string | null;
  source_kind: string;
  source_detail: string;
  price: number;
  template: string;
  color_primary: string;
  color_secondary: string | null;
  accent: string;
  glyph: string | null;
}

function mapSource(row: CosmeticRow): CosmeticSource {
  switch (row.source_kind) {
    case 'achievement':
      return { kind: 'achievement', requirement: row.source_detail };
    case 'event':
      return { kind: 'event', eventName: row.source_detail };
    case 'role':
      return { kind: 'role', roleName: row.source_detail };
    default:
      return { kind: 'purchase', price: row.price };
  }
}

export function mapCosmetic(row: CosmeticRow, owned: boolean): Cosmetic {
  const colors: [string] | [string, string] = row.color_secondary
    ? [row.color_primary, row.color_secondary]
    : [row.color_primary];

  return {
    id: row.id,
    kind: row.kind as CosmeticKind,
    name: row.name,
    serverId: row.server_id,
    source: mapSource(row),
    owned,
    style: {
      template: row.template as Cosmetic['style']['template'],
      colors,
      accent: row.accent as Cosmetic['style']['accent'],
    },
    glyph: row.glyph ?? undefined,
  };
}

/* ---------------------------------------------------------------- themes */

interface ThemeRow {
  id: string;
  name: string;
  author: string;
  server_id: string | null;
  appearance: string;
  tokens: Record<string, string>;
  preview: string[];
}

/**
 * A theme is a fixed set of colour tokens. Unknown keys are dropped here rather
 * than passed through, so nothing a theme author submits can reach the document
 * beyond the token list — no selector, no size, no URL.
 */
export function mapTheme(row: ThemeRow, fallback: ThemeTokens): ServerTheme {
  const tokens = { ...fallback };
  for (const key of THEME_TOKEN_KEYS) {
    const value = row.tokens?.[key];
    if (typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value.trim())) {
      tokens[key] = value.trim();
    }
  }
  const preview = (row.preview ?? []).slice(0, 3);
  return {
    id: row.id,
    name: row.name,
    author: row.author,
    serverId: row.server_id,
    appearance: row.appearance === 'light' ? 'light' : 'dark',
    tokens,
    preview: [
      preview[0] ?? tokens['surface-rail'],
      preview[1] ?? tokens['surface-content'],
      preview[2] ?? tokens.accent,
    ],
  };
}

/* ------------------------------------------------------------ live rooms */

interface RoomRow {
  space_id: string;
  server_id: string;
  state: string;
  medium: string;
  topic: string | null;
  capacity: number;
  opened_by: string | null;
  opened_at: string | null;
}

interface ParticipantRow {
  space_id: string;
  user_id: string;
  muted: boolean;
  video_on: boolean;
  screen_sharing: boolean;
  joined_at: string;
}

export function mapRoom(row: RoomRow, participants: ParticipantRow[]): LiveRoom {
  return {
    id: row.space_id,
    state: row.state === 'open' ? 'open' : 'closed',
    openedById: row.opened_by,
    openedAt: row.opened_at ?? undefined,
    topic: row.topic ?? undefined,
    capacity: row.capacity,
    medium: row.medium === 'video' ? 'video' : 'audio',
    participants: participants
      .filter((p) => p.space_id === row.space_id)
      .map((p) => ({
        memberId: p.user_id,
        muted: p.muted,
        videoOn: p.video_on,
        // Speaking needs a live audio track, which no media service supplies yet.
        speaking: false,
        screenSharing: p.screen_sharing,
        joinedAt: p.joined_at,
      })),
  };
}

/* ------------------------------------------------------------------ load */

export interface ObjectsSnapshot {
  chapters: Chapter[];
  events: CommunityEvent[];
  projects: Project[];
  repositories: Repository[];
  cosmetics: Cosmetic[];
  themes: ServerTheme[];
  rooms: Record<ID, LiveRoom>;
  rsvps: Record<ID, RsvpState>;
  /** one agent per server, keyed by server id */
  agents: Record<ID, ServerAgent>;
}

export async function loadObjects(
  serverIds: ID[],
  memberId: ID,
  fallbackTokens: ThemeTokens,
): Promise<ObjectsSnapshot> {
  const empty: ObjectsSnapshot = {
    chapters: [],
    events: [],
    projects: [],
    repositories: [],
    cosmetics: [],
    themes: [],
    rooms: {},
    rsvps: {},
    agents: {},
  };
  if (serverIds.length === 0) return empty;

  const [
    chaptersRes,
    ambassadorsRes,
    eventsRes,
    projectsRes,
    reposRes,
    cosmeticsRes,
    ownedRes,
    themesRes,
    roomsRes,
  ] = await Promise.all([
    supabase.from('chapters').select('*').in('server_id', serverIds),
    supabase.from('chapter_ambassadors').select('*'),
    supabase.from('events').select('*').in('server_id', serverIds).order('starts_at'),
    supabase.from('projects').select('*').in('server_id', serverIds),
    supabase.from('repositories').select('*').in('server_id', serverIds),
    supabase.from('cosmetics').select('*'),
    supabase.from('member_cosmetics').select('*').eq('user_id', memberId),
    supabase.from('themes').select('*'),
    supabase.from('live_rooms').select('*').in('server_id', serverIds),
  ]);

  for (const result of [
    chaptersRes,
    ambassadorsRes,
    eventsRes,
    projectsRes,
    reposRes,
    cosmeticsRes,
    ownedRes,
    themesRes,
    roomsRes,
  ]) {
    if (result.error) throw result.error;
  }

  const eventRows = (eventsRes.data ?? []) as EventRow[];
  const projectRows = (projectsRes.data ?? []) as ProjectRow[];
  const roomRows = (roomsRes.data ?? []) as RoomRow[];

  const [attendeesRes, projectMembersRes, participantsRes] = await Promise.all([
    eventRows.length
      ? supabase.from('event_attendees').select('*').in('event_id', eventRows.map((e) => e.id))
      : Promise.resolve({ data: [] as AttendeeRow[], error: null }),
    projectRows.length
      ? supabase.from('project_members').select('*').in('project_id', projectRows.map((p) => p.id))
      : Promise.resolve({ data: [] as ProjectMemberRow[], error: null }),
    roomRows.length
      ? supabase.from('live_participants').select('*').in('space_id', roomRows.map((r) => r.space_id))
      : Promise.resolve({ data: [] as ParticipantRow[], error: null }),
  ]);

  for (const result of [attendeesRes, projectMembersRes, participantsRes]) {
    if (result.error) throw result.error;
  }

  const attendees = (attendeesRes.data ?? []) as AttendeeRow[];
  const participants = (participantsRes.data ?? []) as ParticipantRow[];
  const ownedIds = new Set(
    ((ownedRes.data ?? []) as { cosmetic_id: string }[]).map((row) => row.cosmetic_id),
  );
  const ambassadors = (ambassadorsRes.data ?? []) as { chapter_id: string; user_id: string }[];

  const rsvps: Record<ID, RsvpState> = {};
  for (const row of attendees) {
    if (row.user_id === memberId) rsvps[row.event_id] = row.state as RsvpState;
  }

  // Tolerated separately, but only for the one case worth tolerating: a deploy
  // that lands before the agent migration. Anything else — an RLS refusal, a
  // network failure — is a real problem and showing "no agent" would hide it.
  const agents = await loadServerAgents(serverIds).catch((error: unknown) => {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'PGRST205' || code === '42P01' || code === '42703') {
      return {} as Record<ID, ServerAgent>;
    }
    throw error;
  });

  return {
    chapters: ((chaptersRes.data ?? []) as ChapterRow[]).map((row) =>
      mapChapter(
        row,
        ambassadors.filter((a) => a.chapter_id === row.id).map((a) => a.user_id),
        0,
      ),
    ),
    events: eventRows.map((row) => mapEvent(row, attendees)),
    projects: projectRows.map((row) =>
      mapProject(row, (projectMembersRes.data ?? []) as ProjectMemberRow[]),
    ),
    repositories: ((reposRes.data ?? []) as RepositoryRow[]).map(mapRepository),
    cosmetics: ((cosmeticsRes.data ?? []) as CosmeticRow[]).map((row) =>
      mapCosmetic(row, ownedIds.has(row.id)),
    ),
    themes: ((themesRes.data ?? []) as ThemeRow[]).map((row) => mapTheme(row, fallbackTokens)),
    rooms: Object.fromEntries(roomRows.map((row) => [row.space_id, mapRoom(row, participants)])),
    rsvps,
    agents,
  };
}

/* ---------------------------------------------------------------- writes */

export async function createEvent(input: {
  id?:ID;
  timezone?:string;
  joinUrl?:string;
  repeat?:'once'|'weekly'|'monthly';
  repeatCount?:number;
  spaceId?: ID;
  audience?: 'team' | 'community';
  serverId: ID;
  chapterId: ID | null;
  title: string;
  summary: string;
  blueprint: CommunityEvent['blueprint'];
  startsAt: string;
  durationMinutes: number;
  venue: string;
  address: string;
  capacity: number;
  proposedBy: ID;
  /** somebody with events.approve may skip the queue */
  autoApprove: boolean;
}): Promise<CommunityEvent> {
  const { data, error } = await supabase.rpc('save_gathering',{
    p_id:input.id??null,p_server:input.serverId,p_document:{...input},
  });
  if (error) throw error;
  return mapEvent(data as EventRow, []);
}

export async function setEventStatus(
  eventId: ID,
  status: CommunityEvent['proposalStatus'],
  approvedBy: ID | null,
): Promise<void> {
  const { error } = await supabase
    .from('events')
    .update({ proposal_status: status, approved_by: approvedBy })
    .eq('id', eventId);
  if (error) throw error;
}

export async function deleteEvent(eventId: ID): Promise<void> {
  const { error } = await supabase.from('events').delete().eq('id', eventId);
  if (error) throw error;
}

/** Capacity is enforced server-side, so the state that comes back may be a waitlist. */
export async function setRsvp(eventId: ID, state: RsvpState): Promise<RsvpState> {
  const { data, error } = await supabase.rpc('set_rsvp', {
    p_event: eventId,
    p_state: state,
  });
  if (error) throw error;
  return data as RsvpState;
}

export async function createChapter(input: {
  serverId: ID;
  name: string;
  city: string;
  country: string;
  spaceId: ID | null;
}): Promise<Chapter> {
  const { data, error } = await supabase
    .from('chapters')
    .insert({
      server_id: input.serverId,
      name: input.name,
      city: input.city,
      country: input.country,
      space_id: input.spaceId,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapChapter(data as ChapterRow, [], 0);
}

export async function createProject(input: {
  serverId: ID;
  spaceId: ID | null;
  name: string;
  summary: string;
  leadId: ID;
}): Promise<Project> {
  const { data: projectId, error: createError } = await supabase.rpc('create_project_with_lead', {
    p_server: input.serverId,
    p_space: input.spaceId,
    p_name: input.name,
    p_summary: input.summary,
  });
  if (createError) throw createError;
  const { data, error } = await supabase.from('projects').select('*').eq('id', projectId).single();
  if (error) throw error;

  const project = data as ProjectRow;
  return mapProject(project, [{ project_id: project.id, user_id: input.leadId, role: 'lead' }]);
}

export async function updateProject(
  projectId: ID,
  patch: {
    name?: string;
    summary?: string;
    status?: Project['status'];
    milestones?: { label: string; done: boolean }[];
    open_roles?: string[];
  },
): Promise<void> {
  const { error } = await supabase
    .from('projects')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', projectId);
  if (error) throw error;
}

export async function joinProject(projectId: ID, memberId: ID, leave = false): Promise<void> {
  if (leave) {
    const { error } = await supabase
      .from('project_members')
      .delete()
      .eq('project_id', projectId)
      .eq('user_id', memberId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from('project_members')
    .insert({ project_id: projectId, user_id: memberId, role: 'contributor' });
  if (error) throw error;
}

/**
 * Records a GitHub repository against a server.
 *
 * `fields` is whatever `repoToRow` produced from the GitHub API, so this stays
 * ignorant of GitHub's shape: the caller maps, this one writes. Linking the
 * same repository twice updates the row rather than adding a second card. The
 * database uses a full unique index here so Postgres can infer this conflict
 * target directly; null GitHub ids remain distinct under normal unique rules.
 */
export async function linkRepository(input: {
  serverId: ID;
  fields: Record<string, unknown>;
  readmeExcerpt?: string;
  linkedBy: ID;
}): Promise<Repository> {
  const row = {
    ...input.fields,
    server_id: input.serverId,
    linked_by: input.linkedBy,
    ...(input.readmeExcerpt !== undefined ? { readme_excerpt: input.readmeExcerpt } : {}),
  };

  const { data, error } = await supabase
    .from('repositories')
    .upsert(row, { onConflict: 'server_id,github_id' })
    .select('*')
    .single();
  if (error) throw error;
  return mapRepository(data as RepositoryRow);
}

/** Refreshes the cached counts and metadata from a fresh GitHub read. */
export async function syncRepository(
  repositoryId: ID,
  fields: Record<string, unknown>,
  readmeExcerpt?: string,
): Promise<Repository> {
  const { data, error } = await supabase
    .from('repositories')
    .update({
      ...fields,
      ...(readmeExcerpt !== undefined ? { readme_excerpt: readmeExcerpt } : {}),
    })
    .eq('id', repositoryId)
    .select('*')
    .single();
  if (error) throw error;
  return mapRepository(data as RepositoryRow);
}

/**
 * Points a repository space at a repository. Passing null detaches it, which
 * leaves the repository row alone — it may be linked elsewhere.
 */
export async function attachRepositoryToSpace(
  spaceId: ID,
  repositoryId: ID | null,
): Promise<void> {
  if (repositoryId) {
    const { error } = await supabase.rpc('attach_repository_to_space', {
      p_space: spaceId,
      p_repository: repositoryId,
    });
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from('spaces')
    .update({ repository_id: repositoryId })
    .eq('id', spaceId);
  if (error) throw error;
}

export async function unlinkRepository(repositoryId: ID): Promise<void> {
  const { error } = await supabase.from('repositories').delete().eq('id', repositoryId);
  if (error) throw error;
}

/* ------------------------------------------------------------- cosmetics */

export async function createCosmetic(input: {
  serverId: ID;
  kind: CosmeticKind;
  name: string;
  template: string;
  colors: string[];
  accent: string;
  glyph?: string;
  createdBy: ID;
}): Promise<Cosmetic> {
  const { data, error } = await supabase
    .from('cosmetics')
    .insert({
      server_id: input.serverId,
      kind: input.kind,
      name: input.name,
      template: input.template,
      color_primary: input.colors[0],
      color_secondary: input.colors[1] ?? null,
      accent: input.accent,
      glyph: input.glyph ?? null,
      created_by: input.createdBy,
      source_kind: 'purchase',
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapCosmetic(data as CosmeticRow, false);
}

export async function acquireCosmetic(memberId: ID, cosmeticId: ID): Promise<void> {
  void memberId; // The authenticated identity is checked by the operation.
  const { error } = await supabase.rpc('acquire_free_cosmetic', { p_cosmetic: cosmeticId });
  if (error) throw error;
}

export async function setEquipped(
  memberId: ID,
  patch: {
    equipped_frame_id?: ID | null;
    equipped_banner_id?: ID | null;
    equipped_badge_ids?: ID[];
  },
): Promise<void> {
  const { error } = await supabase.from('profiles').update(patch).eq('id', memberId);
  if (error) throw error;
}

/* ------------------------------------------------------------ live rooms */

export async function setRoomState(
  spaceId: ID,
  state: 'open' | 'closed',
  byMemberId: ID | null,
): Promise<void> {
  const { error } = await supabase
    .from('live_rooms')
    .update({
      state,
      opened_by: state === 'open' ? byMemberId : null,
      opened_at: state === 'open' ? new Date().toISOString() : null,
    })
    .eq('space_id', spaceId);
  if (error) throw error;

  if (state === 'closed') {
    // Closing a room empties it; nobody stays in a room that is shut.
    const { error: clearError } = await supabase
      .from('live_participants')
      .delete()
      .eq('space_id', spaceId);
    if (clearError) throw clearError;
  }
}

export async function joinRoom(spaceId: ID, memberId: ID): Promise<void> {
  const { error } = await supabase
    .from('live_participants')
    .upsert({ space_id: spaceId, user_id: memberId }, { onConflict: 'space_id,user_id' });
  if (error) throw error;
}

export async function leaveRoom(spaceId: ID, memberId: ID): Promise<void> {
  const { error } = await supabase
    .from('live_participants')
    .delete()
    .eq('space_id', spaceId)
    .eq('user_id', memberId);
  if (error) throw error;
}

export async function setParticipantState(
  spaceId: ID,
  memberId: ID,
  patch: { muted?: boolean; video_on?: boolean; screen_sharing?: boolean },
): Promise<void> {
  const { error } = await supabase
    .from('live_participants')
    .update(patch)
    .eq('space_id', spaceId)
    .eq('user_id', memberId);
  if (error) throw error;
}

/** Attaches an existing repository to a space, project, event or profile. */
export async function linkRepositoryTo(
  repositoryId: ID,
  targetType: 'server' | 'space' | 'profile' | 'project' | 'event',
  targetId: ID,
): Promise<void> {
  const { error } = await supabase
    .from('repository_links')
    .upsert(
      { repository_id: repositoryId, target_type: targetType, target_id: targetId },
      { onConflict: 'repository_id,target_type,target_id' },
    );
  if (error) throw error;
}
