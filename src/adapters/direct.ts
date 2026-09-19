/**
 * Private conversations.
 *
 * The one surface in Saibi that is not attached to a server. Everything here
 * goes through RLS keyed on conversation membership, so a server owner reading
 * their members' direct messages is not a policy decision the client is trusted
 * to make — the database simply will not return the rows.
 */

import { supabase } from '../lib/supabase';
import type { CodeAttachment, Conversation, ID, Member, Message } from '../types/domain';
import { mapMember, mapMessage, type MessageRow, type ProfileRow } from './communityMap';
import { loadMemberAffiliations } from './affiliations';

interface ConversationRow {
  id: string;
  kind: string;
  title: string | null;
  created_by: string;
  created_at: string;
  last_message_at: string;
}

interface ConversationMemberRow {
  conversation_id: string;
  user_id: string;
  joined_at: string;
  last_read_at: string;
}

export interface DirectSnapshot {
  conversations: Conversation[];
  messages: Message[];
  /**
   * Everybody in one of these conversations. Usually a subset of the members
   * the community hydrate already loaded, but not always: somebody can leave
   * the server you met in and still be in a conversation with you.
   */
  participants: Member[];
}

export const EMPTY_DIRECT: DirectSnapshot = {
  conversations: [],
  messages: [],
  participants: [],
};

/**
 * Conversation summaries and participants; message history loads on demand.
 *
 */
export async function loadDirect(memberId: ID): Promise<DirectSnapshot> {
  const { data: mine, error: mineError } = await supabase
    .from('conversation_members')
    .select('*')
    .eq('user_id', memberId);
  if (mineError) throw mineError;

  const ids = (mine ?? []).map((row) => (row as ConversationMemberRow).conversation_id);
  if (ids.length === 0) return EMPTY_DIRECT;

  const [conversationsRes, membersRes, unreadRes] = await Promise.all([
    supabase.from('conversations').select('*').in('id', ids).order('last_message_at', { ascending: false }),
    supabase.from('conversation_members').select('*').in('conversation_id', ids),
    supabase.rpc('conversation_unread_summary'),
  ]);

  for (const result of [conversationsRes, membersRes, unreadRes]) {
    if (result.error) throw result.error;
  }

  const memberRows = (membersRes.data ?? []) as ConversationMemberRow[];
  const byConversation = new Map<string, ConversationMemberRow[]>();
  for (const row of memberRows) {
    byConversation.set(row.conversation_id, [
      ...(byConversation.get(row.conversation_id) ?? []),
      row,
    ]);
  }

  const conversations = ((conversationsRes.data ?? []) as ConversationRow[]).map((row) =>
    ({ ...mapConversation(row, byConversation.get(row.id) ?? [], memberId), unreadCount: Number((unreadRes.data ?? []).find((u: { conversation_id: string }) => u.conversation_id === row.id)?.unread_count ?? 0) }),
  );

  const participantIds = [...new Set(memberRows.map((row) => row.user_id))];
  const { data: profiles } = await supabase.from('profiles').select('*').in('id', participantIds);
  const affiliations = await loadMemberAffiliations(participantIds);

  return {
    conversations,
    messages: [],
    // No servers: a conversation partner's visible servers are not this
    // module's business, and the profile card reads them from elsewhere.
    participants: ((profiles ?? []) as ProfileRow[]).map((row) => {
      const member = mapMember(row, []);
      return { ...member, affiliation: affiliations.get(member.id) };
    }),
  };
}

export function mapConversation(
  row: ConversationRow,
  members: ConversationMemberRow[],
  memberId: ID,
): Conversation {
  return {
    id: row.id,
    kind: row.kind === 'group' ? 'group' : 'direct',
    title: row.title ?? undefined,
    memberIds: members.map((member) => member.user_id),
    createdBy: row.created_by,
    createdAt: row.created_at,
    lastMessageAt: row.last_message_at,
    lastReadAt:
      members.find((member) => member.user_id === memberId)?.last_read_at ?? row.created_at,
  };
}

/**
 * Opening a direct conversation is idempotent: messaging the same person twice
 * reopens the same thread rather than starting a second one. The dedupe happens
 * in the database, because two tabs can ask at once.
 */
export async function openDirectConversation(otherMemberId: ID): Promise<ID> {
  const { data, error } = await supabase.rpc('open_direct_conversation', {
    p_other: otherMemberId,
  });
  if (error) throw error;
  return data as ID;
}

/** Groups are never deduplicated; the same people can share several. */
export async function createGroupConversation(title: string, memberIds: ID[]): Promise<ID> {
  const { data, error } = await supabase.rpc('create_group_conversation', {
    p_title: title,
    p_members: memberIds,
  });
  if (error) throw error;
  return data as ID;
}

export async function sendConversationMessage(input: {
  conversationId: ID;
  authorId: ID;
  body: string;
  replyToId?: ID;
  code?: CodeAttachment;
}): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: input.conversationId,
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

export async function markConversationRead(
  conversationId: ID,
  memberId: ID,
  at: Date | string = new Date(),
): Promise<void> {
  const { error } = await supabase
    .from('conversation_members')
    .update({ last_read_at: typeof at === 'string' ? at : at.toISOString() })
    .eq('conversation_id', conversationId)
    .eq('user_id', memberId);
  if (error) throw error;
}

export async function renameConversation(conversationId: ID, title: string): Promise<void> {
  const { error } = await supabase
    .from('conversations')
    .update({ title: title.trim() || null })
    .eq('id', conversationId);
  if (error) throw error;
}

/** Leaving deletes only your own membership; the thread lives on for the rest. */
export async function leaveConversation(conversationId: ID, memberId: ID): Promise<void> {
  const { error } = await supabase
    .from('conversation_members')
    .delete()
    .eq('conversation_id', conversationId)
    .eq('user_id', memberId);
  if (error) throw error;
}

/**
 * A conversation is unread when somebody else's message is newer than your own
 * read receipt. Derived rather than stored, exactly as it is for spaces.
 */
export function unreadCount(
  conversation: Conversation,
  messages: Message[],
  memberId: ID,
): number {
  if (conversation.unreadCount !== undefined) return conversation.unreadCount;
  return messages.filter(
    (message) =>
      message.conversationId === conversation.id &&
      message.authorId !== memberId &&
      message.sentAt > conversation.lastReadAt,
  ).length;
}

/**
 * Being added to a conversation is something that happens to you, not something
 * you did, so the client has to hear about it without a refresh. One channel per
 * member, filtered to their own membership rows.
 */
export function subscribeConversations(memberId: ID, onChange: () => void): () => void {
  const channel = supabase
    .channel(`conversations:${memberId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'conversation_members',
        filter: `user_id=eq.${memberId}`,
      },
      () => onChange(),
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
