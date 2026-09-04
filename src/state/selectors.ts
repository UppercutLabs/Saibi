import { unreadCount } from '../adapters/direct';
import type { MentionCandidate } from '../components/chat/mentions';
import { memberById, members } from '../data/members';
import { memberships, roles } from '../data/roles';
import { spaces as spaceFixtures } from '../data/servers';
import { serverById } from '../data/servers';
import { displayRole, effectiveRoleIds, resolvePermissions } from './permissions';
import type { Conversation, ID, PassportEntry, PresenceState, Space, Stamp } from '../types/domain';
import type { AppState } from './appState';

/** Derived reads over app state. Kept apart from the reducer so both stay small. */
export const activeSpaceId = (state: AppState): ID =>
  state.activeSpaceIdByServer[state.activeServerId];

export const spacesForServer = (serverId: ID): Space[] =>
  spaceFixtures.filter((s) => s.serverId === serverId);

/**
 * Whether the signed-in member may see a space at all.
 *
 * Resolved rather than read off a flag, because visibility is just the
 * `space.view` permission after the space's overrides have been applied — and
 * the database refuses the same rows, so this is the interface agreeing with
 * the policy rather than deciding anything on its own.
 */
export function canViewSpace(state: AppState, space: Space): boolean {
  const server = serverById(space.serverId);
  const membership = membershipOf(state.currentMemberId, space.serverId);
  const previewing = state.viewAsRoleId !== null;

  const result = resolvePermissions({
    memberId: previewing ? '__preview__' : state.currentMemberId,
    server,
    space,
    roles: rolesForServer(space.serverId),
    membership: previewing
      ? membership && { ...membership, roleIds: [state.viewAsRoleId as ID] }
      : membership,
    reputation: previewing ? 0 : reputationOf(state, state.currentMemberId, space.serverId),
  });

  return result.granted.has('space.view');
}

/** The spaces of a server this member may actually see. */
export const visibleSpaces = (state: AppState, serverId: ID): Space[] =>
  spacesForServer(serverId).filter((space) => canViewSpace(state, space));

export const projectForSpace = (state: AppState, spaceId: ID) =>
  state.projects.find((project) => project.spaceId === spaceId);

/**
 * Presence comes off the Realtime channel, not the profile row. Anybody the
 * channel has not reported is offline — which is the honest answer, and the
 * reason the member list used to show every single person as online.
 */
export const presenceOf = (state: AppState, memberId: ID): PresenceState =>
  state.presence[memberId] ?? 'offline';

export const reputationOf = (state: AppState, memberId: ID, serverId = state.activeServerId): number =>
  state.reputation[serverId]?.[memberId] ?? 0;

/* ------------------------------------------------------------- passport */

export const stampById = (state: AppState, id: ID | undefined): Stamp | undefined =>
  id ? state.stamps.find((stamp) => stamp.id === id) : undefined;

export const stampForEvent = (state: AppState, eventId: ID): Stamp | undefined =>
  state.stamps.find((stamp) => stamp.eventId === eventId);

/** Somebody's collected stamps, newest first. */
export const passportOf = (state: AppState, memberId: ID): PassportEntry[] =>
  state.passport[memberId] ?? [];

/**
 * The stamps a member has put on show.
 *
 * The signed-in member's choice lives in state so an edit is immediate;
 * everybody else's rides on their profile. Entries are filtered against what
 * they actually hold, so a stamp that was revoked stops being displayed rather
 * than rendering as a hole.
 */
export function showcaseOf(state: AppState, memberId: ID): Stamp[] {
  const chosen =
    memberId === state.currentMemberId
      ? state.showcase
      : (memberById(memberId).showcaseStampIds ?? []);
  const held = new Set(passportOf(state, memberId).map((entry) => entry.stampId));
  return chosen
    .filter((id) => held.has(id))
    .map((id) => stampById(state, id))
    .filter((stamp): stamp is Stamp => Boolean(stamp));
}

export const membershipOf = (memberId: ID, serverId: ID) =>
  memberships.find((m) => m.memberId === memberId && m.serverId === serverId);

export const rolesForServer = (serverId: ID) => roles.filter((r) => r.serverId === serverId);

/* --------------------------------------------------- private conversations */

/**
 * What a conversation is called.
 *
 * A group carries its own title. A direct conversation does not have one and
 * should not: it is named by whoever else is in it, so renaming a person's name
 * is the only way it ever changes.
 */
export const conversationTitle = (conversation: Conversation, selfId: ID): string => {
  if (conversation.title) return conversation.title;
  const others = conversation.memberIds.filter((id) => id !== selfId);
  if (others.length === 0) return 'Just you';
  const names = others.map((id) => memberById(id).displayName);
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
};

export const conversationById = (state: AppState, id: ID | null): Conversation | undefined =>
  id ? state.conversations.find((conversation) => conversation.id === id) : undefined;

export const activeConversation = (state: AppState): Conversation | undefined =>
  conversationById(state, state.activeConversationId);

/** Newest first, which is the only order an inbox reads well in. */
export const sortedConversations = (state: AppState): Conversation[] =>
  [...state.conversations].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));

export const messagesInConversation = (state: AppState, conversationId: ID) =>
  state.messages
    .filter((message) => message.conversationId === conversationId)
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt));

/** Unread messages across every conversation, for the badge on the rail. */
export const directUnreadTotal = (state: AppState): number =>
  state.conversations.reduce(
    (total, conversation) => total + unreadCount(conversation, state.messages, state.currentMemberId),
    0,
  );

/* ------------------------------------------------------------- mentions */

/**
 * Who "@" can reach in a space: everybody in the server, plus the server's
 * agent when it is on.
 *
 * The agent is offered alongside people rather than in a separate list, because
 * from the member's side addressing it is the same gesture — and it is marked
 * as an agent in the row so nobody types the handle thinking it is a person.
 */
export function spaceMentionCandidates(state: AppState, serverId: ID): MentionCandidate[] {
  const serverRoles = rolesForServer(serverId);

  const people: MentionCandidate[] = memberships
    .filter((membership) => membership.serverId === serverId)
    .map((membership) => {
      const member = memberById(membership.memberId);
      const held = effectiveRoleIds(membership, serverRoles, membership.reputation);
      return {
        id: member.id,
        handle: member.handle,
        displayName: membership.nickname ?? member.displayName,
        kind: 'member' as const,
        avatarUrl: member.avatarUrl,
        detail: displayRole(held, serverRoles)?.name,
      };
    });

  const agent = state.agents[serverId];
  if (!agent?.enabled) return people;

  return [
    ...people,
    {
      id: `agent:${serverId}`,
      handle: agent.handle,
      displayName: agent.name,
      kind: 'agent',
      avatarUrl: agent.avatarUrl,
      detail: 'Agent',
    },
  ];
}

/** In a conversation there are only the people in it — no server, so no agent. */
export function conversationMentionCandidates(conversation: Conversation): MentionCandidate[] {
  return conversation.memberIds.map((id) => {
    const member = memberById(id);
    return {
      id: member.id,
      handle: member.handle,
      displayName: member.displayName,
      kind: 'member' as const,
      avatarUrl: member.avatarUrl,
    };
  });
}

/** Everybody Saibi knows, for surfaces with no server behind them. */
export const allMentionCandidates = (): MentionCandidate[] =>
  members.map((member) => ({
    id: member.id,
    handle: member.handle,
    displayName: member.displayName,
    kind: 'member' as const,
    avatarUrl: member.avatarUrl,
  }));
