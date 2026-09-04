import { unreadCount } from '../adapters/direct';
import { memberById } from '../data/members';
import { memberships, roles } from '../data/roles';
import { spaces as spaceFixtures } from '../data/servers';
import type { Conversation, ID, PresenceState, Space } from '../types/domain';
import type { AppState } from './appState';

/** Derived reads over app state. Kept apart from the reducer so both stay small. */
export const activeSpaceId = (state: AppState): ID =>
  state.activeSpaceIdByServer[state.activeServerId];

export const spacesForServer = (serverId: ID): Space[] =>
  spaceFixtures.filter((s) => s.serverId === serverId);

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
