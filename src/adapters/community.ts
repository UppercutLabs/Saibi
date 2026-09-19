import type { User } from '@supabase/supabase-js';

import { supabase } from '../lib/supabase';
import type {
  ID,
  CodeAttachment,
  Message,
  PermissionKey,
  ReputationEvent,
  Role,
  RoleStyleId,
  SupportQuestion,
  ThemeTokens,
} from '../types/domain';
import { themes as themeFixtures } from '../data/themes';
import { loadObjects, type ObjectsSnapshot } from './community-objects';
import { loadPassport } from './passport';
import { loadReads } from './presence';
import { loadUnreadSummary } from './message-history';
import { loadSupport } from './support';
import { loadMemberAffiliations } from './affiliations';
import {
  defaultSpaceId,
  mapMember,
  mapMembership,
  mapMessage,
  mapRole,
  mapServer,
  mapSpace,
  type CategoryRow,
  type CommunitySnapshot,
  type MemberRoleRow,
  type MembershipRow,
  type MessageRow,
  type ProfileRow,
  type RoleRow,
  type ServerRow,
  type SpaceRow,
} from './communityMap';

export type { CommunitySnapshot } from './communityMap';

export const isLiveCommunity = Boolean(import.meta.env.VITE_SUPABASE_URL);

/**
 * A live theme only has to supply the tokens it wants to change; the rest fall
 * back to the built-in theme, so a partial theme can never leave the interface
 * with an undefined colour.
 */
function defaultThemeTokens(): ThemeTokens {
  return themeFixtures[0].tokens;
}

function emptySnapshot(user: User): CommunitySnapshot {
  const handle =
    (user.user_metadata?.user_name as string | undefined) ??
    user.email?.split('@')[0] ??
    'member';
  const displayName =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.user_name as string | undefined) ??
    user.email ??
    'Member';

  return {
    currentMemberId: user.id,
    members: [
      mapMember(
        {
          id: user.id,
          handle,
          display_name: displayName,
          avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
          bio: null,
          pronouns: null,
          location: null,
          created_at: user.created_at,
        },
        [],
      ),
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

export async function loadDemoCommunity():Promise<CommunitySnapshot> {
  const {attachOrbitDemo}=await import('../data/orbit');
  return attachOrbitDemo(emptySnapshot({ id:'demo-viewer',created_at:'2026-01-01T00:00:00Z',user_metadata:{user_name:'you',full_name:'You'},app_metadata:{},aud:'authenticated' } as User));
}

/**
 * PostgREST answers PGRST205 when a table is not in the schema cache, which is
 * what a deployment sees between shipping the client and applying the matching
 * migration. Roles are new enough that it is worth degrading to "this server has
 * no roles yet" rather than failing the whole hydrate.
 */
function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01';
}

export async function loadCommunity(user: User): Promise<CommunitySnapshot> {
  const { data: myMemberships, error: myErr } = await supabase
    .from('memberships')
    .select('*')
    .eq('user_id', user.id);
  if (myErr) throw myErr;

  const mine = (myMemberships ?? []) as MembershipRow[];
  const serverIds = [...new Set(mine.map((row) => row.server_id))];
  if (serverIds.length === 0) return emptySnapshot(user);

  const [serversRes, catsRes, spacesRes, allMemRes] = await Promise.all([
    supabase.from('servers').select('*').in('id', serverIds),
    supabase.from('server_categories').select('*').in('server_id', serverIds).order('position'),
    supabase.from('spaces').select('*').in('server_id', serverIds).order('position'),
    supabase.from('memberships').select('*').in('server_id', serverIds),
  ]);

  for (const result of [serversRes, catsRes, spacesRes, allMemRes]) {
    if (result.error) throw result.error;
  }

  const serverRows = (serversRes.data ?? []) as ServerRow[];
  const categoryRows = (catsRes.data ?? []) as CategoryRow[];
  const spaceRows = (spacesRes.data ?? []) as SpaceRow[];
  const membershipRows = (allMemRes.data ?? []) as MembershipRow[];
  const memberIds = [...new Set(membershipRows.map((row) => row.user_id))];

  const { data: profiles, error: profErr } = await supabase.from('profiles').select('*').in('id', memberIds);
  if (profErr) throw profErr;

  const articlesRes = await supabase.from('knowledge_articles').select('*').in('server_id', serverIds).order('created_at', { ascending: false });
  if (articlesRes.error) throw articlesRes.error;

  const [rolesRes, memberRolesRes] = await Promise.all([
    supabase.from('roles').select('*').in('server_id', serverIds).order('rank'),
    supabase.from('member_roles').select('*').in('server_id', serverIds),
  ]);
  if (rolesRes.error && !isMissingTable(rolesRes.error)) throw rolesRes.error;
  if (memberRolesRes.error && !isMissingTable(memberRolesRes.error)) throw memberRolesRes.error;

  const roles = ((rolesRes.data ?? []) as RoleRow[]).map(mapRole);
  const roleIdsByMember = new Map<string, ID[]>();
  for (const row of (memberRolesRes.data ?? []) as MemberRoleRow[]) {
    const key = `${row.server_id}:${row.user_id}`;
    roleIdsByMember.set(key, [...(roleIdsByMember.get(key) ?? []), row.role_id]);
  }

  const spaces = spaceRows.map(mapSpace);
  const memberships = membershipRows.map((row) =>
    mapMembership(row, roleIdsByMember.get(`${row.server_id}:${row.user_id}`) ?? []),
  );
  let members = ((profiles ?? []) as ProfileRow[]).map((row) =>
    mapMember(
      row,
      memberships.filter((membership) => membership.memberId === row.id).map((membership) => membership.serverId),
    ),
  );
  const affiliations = await loadMemberAffiliations(memberIds);
  members = members.map((member) => ({ ...member, affiliation: affiliations.get(member.id) }));

  const servers = serverRows.map((row) =>
    mapServer(
      row,
      categoryRows.filter((category) => category.server_id === row.id),
      spaceRows.filter((space) => space.server_id === row.id),
      memberships.filter((membership) => membership.serverId === row.id).length,
    ),
  );

  const activeSpaceIdByServer: Record<ID, ID> = {};
  const activeThemeByServer: Record<ID, ID> = {};
  for (const server of servers) {
    const spaceId = defaultSpaceId(spaces.filter((space) => space.serverId === server.id));
    if (spaceId) activeSpaceIdByServer[server.id] = spaceId;
    activeThemeByServer[server.id] = server.activeThemeId;
  }

  const reputation: Record<ID, Record<ID, number>> = {};
  for (const membership of memberships) {
    reputation[membership.serverId] ??= {};
    reputation[membership.serverId][membership.memberId] = membership.reputation;
  }

  const messages: Message[] = [];

  // Reactions, read state, the support loop and the community objects. Each is
  // tolerated as missing so the client keeps working between a deploy and the
  // migration that backs it.
  const [unread, reads, questions, objects] = await Promise.all([
    loadUnreadSummary(),
    loadReads(user.id).catch(tolerate<Record<ID, string>>({})),
    loadSupport(serverIds).catch(tolerate<SupportQuestion[]>([])),
    loadObjects(serverIds, user.id, defaultThemeTokens()).catch(
      tolerate<ObjectsSnapshot>({
        chapters: [],
        events: [],
        projects: [],
        repositories: [],
        cosmetics: [],
        themes: [],
        rooms: {},
        rsvps: {},
        agents: {},
      }),
    ),
  ]);

  // Stamps ride the same hydrate as everything else, but they are the one set
  // that reaches outside the member's own servers: a passport shows what was
  // earned anywhere.
  const passport = await loadPassport(serverIds, memberIds);

  // A ledger the profile can actually explain a score with.
  const ledgerRes = await supabase
    .from('reputation_ledger')
    .select('*')
    .in('server_id', serverIds)
    .order('created_at', { ascending: false })
    .limit(200);
  const ledger = ledgerRes.error
    ? []
    : ((ledgerRes.data ?? []) as LedgerRow[]).map(mapLedgerEntry);

  return {
    currentMemberId: user.id,
    members,
    servers,
    spaces,
    memberships,
    messages,
    activeServerId: servers[0]?.id ?? '',
    activeSpaceIdByServer,
    activeThemeByServer,
    unread,
    reads,
    reputation,
    roles,
    ledger,
    questions,
    articles: ((articlesRes.data ?? []) as ArticleRow[]).map(mapArticle),
    chapters: objects.chapters,
    events: objects.events,
    projects: objects.projects,
    repositories: objects.repositories,
    cosmetics: objects.cosmetics,
    themes: objects.themes,
    rooms: objects.rooms,
    rsvps: objects.rsvps,
    agents: objects.agents,
    stamps: passport.stamps,
    passport: passport.passport,
    showcaseStampIds: (me2(profiles, user.id)?.showcase_stamp_ids as ID[] | null) ?? [],
    equipped: {
      frameId: (me2(profiles, user.id)?.equipped_frame_id as ID | null) ?? null,
      bannerId: (me2(profiles, user.id)?.equipped_banner_id as ID | null) ?? null,
      badgeIds: (me2(profiles, user.id)?.equipped_badge_ids as ID[] | null) ?? [],
    },
  };
}

/** The signed-in member's raw profile row, for the columns `mapMember` drops. */
function me2(profiles: unknown, id: ID) {
  return ((profiles ?? []) as Record<string, unknown>[]).find((row) => row.id === id);
}

/**
 * A surface that has not been migrated yet should not take the whole app down
 * with it. Anything else is rethrown, so a real failure is still loud.
 */
function tolerate<T>(fallback: T) {
  return (error: unknown): T => {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'PGRST205' || code === '42P01' || code === '42703') return fallback;
    throw error;
  };
}

interface LedgerRow {
  id: string;
  server_id: string;
  user_id: string;
  delta: number;
  reason: string;
  detail: string | null;
  created_at: string;
}

function mapLedgerEntry(row: LedgerRow): ReputationEvent {
  return {
    id: row.id,
    serverId: row.server_id,
    memberId: row.user_id,
    amount: row.delta,
    reason: row.reason as ReputationEvent['reason'],
    detail: row.detail ?? '',
    at: row.created_at,
  };
}

export async function sendLiveMessage(input: {
  spaceId: ID;
  authorId: ID;
  body: string;
  replyToId?: ID;
  code?: CodeAttachment;
}): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    .insert({
      space_id: input.spaceId,
      author_id: input.authorId,
      body: input.body,
      reply_to_id: input.replyToId ?? null,
      code: input.code ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapMessage(data as MessageRow);
}

export function subscribeMessages(callbacks: {
  receive: (message: Message, inserted: boolean) => void;
  remove: (id: ID) => void;
  reactions: (id: ID | null) => void;
  reconnect: () => void;
}): () => void {
  let connected = false;
  const channel = supabase.channel('saibi-messages')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (payload) => {
      if (payload.eventType === 'DELETE') callbacks.remove(payload.old.id as ID);
      else callbacks.receive(mapMessage(payload.new as MessageRow), payload.eventType === 'INSERT');
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (payload) => {
      // DELETE under RLS may carry only a key; refetch visible reactions.
      callbacks.reactions(('message_id' in payload.new ? payload.new.message_id : 'message_id' in payload.old ? payload.old.message_id : null) as ID | null);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reps' }, () => callbacks.reconnect())
    .subscribe((status) => { if (status === 'SUBSCRIBED') { if (connected) callbacks.reconnect(); connected = true; } });
  return () => { void supabase.removeChannel(channel); };
}

/**
 * Notifies the store when the shape of a community changes in another client.
 *
 * These tables change rarely compared with messages, so Postgres Changes is a
 * good fit here: one private, RLS-filtered stream and a single background
 * reconciliation. If structure traffic ever becomes high-volume, this seam can
 * move to database Broadcast without changing the store or any component.
 */
export function subscribeCommunityStructure(memberId: ID, onChange: (accessChanged?:boolean) => void): () => void {
  const changed=()=>onChange(false);
  const channel = supabase
    .channel('saibi-community-structure')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'user_sync_state', filter: `user_id=eq.${memberId}` }, () => onChange(true))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'roles' }, changed)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'member_roles' }, changed)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'servers' }, changed)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'server_categories' },
      changed,
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'spaces' }, changed)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'memberships' }, changed)
    .on('postgres_changes',{event:'*',schema:'public',table:'events'},changed)
    .on('postgres_changes',{event:'*',schema:'public',table:'event_attendees'},changed)
    .on('postgres_changes',{event:'*',schema:'public',table:'support_questions'},changed)
    .on('postgres_changes',{event:'*',schema:'public',table:'support_answers'},changed)
    .on('postgres_changes',{event:'*',schema:'public',table:'knowledge_articles'},changed)
    .on('postgres_changes',{event:'*',schema:'public',table:'repositories'},changed)
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}


export async function updateServerBrand(
  serverId: ID,
  patch: {
    icon_color?: string;
    icon_url?: string | null;
    banner_from?: string;
    banner_to?: string;
    banner_url?: string | null;
  },
) {
  const { data, error } = await supabase.from('servers').update(patch).eq('id', serverId).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateProfile(
  userId: ID,
  patch: {
    display_name?: string;
    bio?: string | null;
    pronouns?: string | null;
    location?: string | null;
    avatar_url?: string | null;
  },
) {
  const { data, error } = await supabase.from('profiles').update(patch).eq('id', userId).select('*').single();
  if (error) throw error;
  return data;
}

export async function createKnowledgeArticle(input: {
  spaceId?: ID;
  audience?: 'team' | 'community';
  serverId: ID;
  title: string;
  body: string;
  summary: string;
  promotedBy: ID;
}): Promise<import('../types/domain').KnowledgeArticle> {
  const { data, error } = await supabase
    .from('knowledge_articles')
    .insert({
      server_id: input.serverId,
      space_id: input.spaceId ?? null,
      audience: input.audience ?? 'community',
      title: input.title,
      body: input.body,
      summary: input.summary,
      format: 'markdown',
      promoted_by: input.promotedBy,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapArticle(data as ArticleRow);
}

interface ArticleRow {
  audience?: 'team' | 'community';
  space_id?: string | null;
  tags?: string[];
  source_question_id?: string | null;
  id: string;
  server_id: string;
  title: string;
  body: string;
  summary: string | null;
  promoted_by: string | null;
  created_at: string;
}

export function mapArticle(row: ArticleRow): import('../types/domain').KnowledgeArticle {
  return {
    audience: row.audience ?? 'community',
    spaceId: row.space_id ?? undefined,
    sourceQuestionId: row.source_question_id ?? undefined,
    id: row.id,
    serverId: row.server_id,
    title: row.title,
    summary: row.summary || row.body.split('\n')[0].slice(0, 160),
    body: row.body,
    tags: row.tags ?? [],
    promotedById: row.promoted_by || row.server_id,
    promotedAt: row.created_at,
  };
}

/* ------------------------------------------------------------------- roles */

export interface RoleDraft {
  isStaff?: boolean;
  name: string;
  color: string | null;
  colorSecondary: string | null;
  style: RoleStyleId;
  rank: number;
  permissions: PermissionKey[];
  reputationThreshold: number | null;
  earnedBy: string | null;
  hoisted: boolean;
  allowsAffiliation: boolean;
}

function roleToRow(patch: Partial<RoleDraft>) {
  const row: Record<string, unknown> = {};
  if (patch.isStaff !== undefined) row.is_staff = patch.isStaff;
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.color !== undefined) row.color = patch.color;
  if (patch.colorSecondary !== undefined) row.color_secondary = patch.colorSecondary;
  if (patch.style !== undefined) row.style = patch.style;
  if (patch.rank !== undefined) row.rank = patch.rank;
  if (patch.permissions !== undefined) row.permissions = patch.permissions;
  if (patch.reputationThreshold !== undefined) row.reputation_threshold = patch.reputationThreshold;
  if (patch.earnedBy !== undefined) row.earned_by = patch.earnedBy;
  if (patch.hoisted !== undefined) row.hoisted = patch.hoisted;
  if (patch.allowsAffiliation !== undefined) row.allow_affiliation = patch.allowsAffiliation;
  return row;
}

export async function createRole(serverId: ID, draft: RoleDraft): Promise<Role> {
  const { data, error } = await supabase
    .from('roles')
    .insert({ server_id: serverId, ...roleToRow(draft) })
    .select('*')
    .single();
  if (error) throw error;
  return mapRole(data as RoleRow);
}

export async function updateRole(roleId: ID, patch: Partial<RoleDraft>): Promise<Role> {
  const { data, error } = await supabase
    .from('roles')
    .update(roleToRow(patch))
    .eq('id', roleId)
    .select('*')
    .single();
  if (error) throw error;
  return mapRole(data as RoleRow);
}

export async function deleteRole(roleId: ID): Promise<void> {
  const { error } = await supabase.from('roles').delete().eq('id', roleId);
  if (error) throw error;
}

/**
 * Ranks are rewritten as a dense 0..n-1 sequence on every reorder. Sparse ranks
 * would work for ordering but make the hierarchy checks in `can_manage_role`
 * harder to reason about, and a server never has enough roles for the extra
 * writes to matter.
 */
export async function reorderRoles(ordered: Role[]): Promise<Role[]> {
  const updates = ordered.map((role, index) => ({ role, rank: index }));
  const changed = updates.filter(({ role, rank }) => role.rank !== rank);
  if (changed.length === 0) return ordered;

  const { error } = await supabase.rpc('reorder_roles', {
    p_roles: changed.map(({ role }) => role.id),
    p_ranks: changed.map(({ rank }) => rank),
  });
  if (error) throw error;
  return ordered.map((role, index) => ({ ...role, rank: index }));
}

export async function grantRole(serverId: ID, memberId: ID, roleId: ID): Promise<void> {
  const { error } = await supabase
    .from('member_roles')
    .insert({ server_id: serverId, user_id: memberId, role_id: roleId });
  if (error) throw error;
}

export async function revokeRole(memberId: ID, roleId: ID): Promise<void> {
  const { error } = await supabase
    .from('member_roles')
    .delete()
    .eq('user_id', memberId)
    .eq('role_id', roleId);
  if (error) throw error;
}

/** The owner's theme choice applies to the whole app, so it has to persist. */
export async function updateServerTheme(serverId: ID, themeId: ID): Promise<void> {
  const { error } = await supabase
    .from('servers')
    .update({ active_theme_id: themeId })
    .eq('id', serverId);
  if (error) throw error;
}

export async function setMessageRep(input: {
  messageId: ID;
  fromUserId: ID;
  toUserId: ID;
  serverId: ID;
  given: boolean;
}): Promise<void> {
  if (input.given) {
    const { error } = await supabase.from('message_reps').insert({
      message_id: input.messageId,
      from_user_id: input.fromUserId,
      to_user_id: input.toUserId,
      server_id: input.serverId,
    });
    if (error && error.code !== '23505') throw error;
    return;
  }
  const { error } = await supabase
    .from('message_reps')
    .delete()
    .eq('message_id', input.messageId)
    .eq('from_user_id', input.fromUserId);
  if (error) throw error;
}

/* ---------------------------------------------------------------- messages */

export async function editMessage(messageId: ID, body: string): Promise<string> {
  const editedAt = new Date().toISOString();
  const { error } = await supabase
    .from('messages')
    .update({ body, edited_at: editedAt })
    .eq('id', messageId);
  if (error) throw error;
  return editedAt;
}

export async function deleteMessage(messageId: ID): Promise<void> {
  const { error } = await supabase.from('messages').delete().eq('id', messageId);
  if (error) throw error;
}

export async function setMessagePinned(messageId: ID, pinned: boolean): Promise<void> {
  const { error } = await supabase.rpc('pin_message', { p_message: messageId, p_pinned: pinned });
  if (error) throw error;
}
