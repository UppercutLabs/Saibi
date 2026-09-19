import { supabase } from '../lib/supabase';
import type { ID, Message, UnreadState } from '../types/domain';
import { mapMessage, type MessageRow } from './communityMap';
import { loadReactions } from './presence';

export interface MessageDestination {
  spaceId?: ID;
  conversationId?: ID;
}
export interface MessageCursor {
  sentAt: string;
  id: ID;
}
export const MESSAGE_PAGE_SIZE = 50;

export async function loadMessagePage(
  destination: MessageDestination,
  before?: MessageCursor,
) {
  const { data, error } = await supabase.rpc('message_history', {
    p_space: destination.spaceId ?? null,
    p_conversation: destination.conversationId ?? null,
    p_before_at: before?.sentAt ?? null,
    p_before_id: before?.id ?? null,
    p_limit: MESSAGE_PAGE_SIZE,
  });
  if (error) throw error;
  const rows = (data ?? []) as MessageRow[];
  const page = rows.slice(0, MESSAGE_PAGE_SIZE).map(mapMessage);
  const messages = await hydrateMessageMetadata(page);
  return {
    messages: messages.reverse(),
    hasMore: rows.length > MESSAGE_PAGE_SIZE,
    cursor: page.at(-1),
  };
}

async function hydrateMessageMetadata(page: Message[]) {
  const ids = page.map((m) => m.id);
  const reactions = await loadReactions(ids);
  const reps = ids.length
    ? await supabase
        .from('message_reps')
        .select('message_id,from_user_id')
        .in('message_id', ids)
    : { data: [], error: null };
  if (reps.error) throw reps.error;
  const messages = page.map(
    (m): Message => ({
      ...m,
      reactions: reactions.get(m.id) ?? [],
      repFromIds: (reps.data ?? [])
        .filter((r) => r.message_id === m.id)
        .map((r) => r.from_user_id),
    }),
  );
  return messages;
}

/** Recheck every cached row through current RLS after reconnect, including deletions. */
export async function refreshMessageHistory(
  destination: MessageDestination,
  ids: ID[],
) {
  const latest = await loadMessagePage(destination);
  const found = new Map(latest.messages.map((m) => [m.id, m]));
  const missing = ids.filter(
    (id) => !found.has(id) && /^[0-9a-f-]{36}$/i.test(id),
  );
  for (let offset = 0; offset < missing.length; offset += 100) {
    let query = supabase
      .from('messages')
      .select('*')
      .in('id', missing.slice(offset, offset + 100));
    query = destination.spaceId
      ? query.eq('space_id', destination.spaceId)
      : query.eq('conversation_id', destination.conversationId!);
    const { data, error } = await query;
    if (error) throw error;
    for (const message of await hydrateMessageMetadata(
      (data ?? []).map(mapMessage),
    ))
      found.set(message.id, message);
  }
  return { ...latest, messages: [...found.values()] };
}

export async function loadPinnedMessages(spaceId: ID, before?: MessageCursor) {
  let query = supabase
    .from('messages')
    .select('*')
    .eq('space_id', spaceId)
    .eq('pinned', true)
    .order('sent_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(MESSAGE_PAGE_SIZE + 1);
  if (before)
    query = query.or(
      `sent_at.lt.${before.sentAt},and(sent_at.eq.${before.sentAt},id.lt.${before.id})`,
    );
  const { data, error } = await query;
  if (error) throw error;
  const messages = (data ?? []).slice(0, MESSAGE_PAGE_SIZE).map(mapMessage);
  return {
    messages,
    hasMore: (data ?? []).length > MESSAGE_PAGE_SIZE,
    cursor: messages.at(-1),
  };
}

export async function loadUnreadSummary(): Promise<Record<ID, UnreadState>> {
  const { data, error } = await supabase.rpc('space_unread_summary');
  if (error) throw error;
  return Object.fromEntries(
    (data ?? []).map(
      (r: { space_id: ID; unread_count: number; mention_count: number }) => [
        r.space_id,
        {
          hasUnread: Number(r.unread_count) > 0,
          count: Number(r.unread_count),
          mentions: Number(r.mention_count),
        },
      ],
    ),
  );
}
