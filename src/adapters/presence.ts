/**
 * Reactions, read state and presence.
 *
 * All three were fabricated before: reactions lived in the reducer and vanished
 * on reload, `unread` was hardcoded to false, and every member was reported as
 * online because `mapMember` said so.
 */

import { supabase } from '../lib/supabase';
import type { ID, MessageReaction, PresenceState, UnreadState } from '../types/domain';

/* ------------------------------------------------------------- reactions */

export interface ReactionRow {
  message_id: string;
  user_id: string;
  emoji: string;
  /** null for a reaction on a message in a private conversation */
  server_id: string | null;
}

export function groupReactions(rows: ReactionRow[]): Map<ID, MessageReaction[]> {
  const byMessage = new Map<ID, Map<string, ID[]>>();
  for (const row of rows) {
    const forMessage = byMessage.get(row.message_id) ?? new Map<string, ID[]>();
    forMessage.set(row.emoji, [...(forMessage.get(row.emoji) ?? []), row.user_id]);
    byMessage.set(row.message_id, forMessage);
  }

  const out = new Map<ID, MessageReaction[]>();
  for (const [messageId, byEmoji] of byMessage) {
    out.set(
      messageId,
      [...byEmoji.entries()].map(([stored, memberIds]) =>
        stored.startsWith('saibi:')
          ? { emoji: '', customEmojiId: stored.slice(6), memberIds }
          : { emoji: stored, memberIds },
      ),
    );
  }
  return out;
}

export async function loadReactions(messageIds: ID[]): Promise<Map<ID, MessageReaction[]>> {
  if (messageIds.length === 0) return new Map();
  const out = new Map<ID, MessageReaction[]>();

  // PostgREST puts the filter in the URL, so a busy server would overflow it as
  // one `in` list. Chunking keeps every request inside the limit.
  for (let index = 0; index < messageIds.length; index += 200) {
    const chunk = messageIds.slice(index, index + 200);
    const { data, error } = await supabase
      .from('message_reactions')
      .select('*')
      .in('message_id', chunk);
    if (error) throw error;
    for (const [key, value] of groupReactions((data ?? []) as ReactionRow[])) {
      out.set(key, value);
    }
  }
  return out;
}

export async function toggleReaction(input: {
  messageId: ID;
  serverId: ID | null;
  memberId: ID;
  emoji: string;
  on: boolean;
}): Promise<void> {
  if (input.on) {
    const { error } = await supabase.from('message_reactions').insert({
      message_id: input.messageId,
      user_id: input.memberId,
      emoji: input.emoji,
      server_id: input.serverId,
    });
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from('message_reactions')
    .delete()
    .eq('message_id', input.messageId)
    .eq('user_id', input.memberId)
    .eq('emoji', input.emoji);
  if (error) throw error;
}

/* ------------------------------------------------------------ read state */

export interface ReadRow {
  space_id: string;
  last_read_at: string;
}

export async function loadReads(memberId: ID): Promise<Record<ID, string>> {
  const { data, error } = await supabase
    .from('space_reads')
    .select('space_id,last_read_at')
    .eq('user_id', memberId);
  if (error) throw error;
  return Object.fromEntries(
    ((data ?? []) as ReadRow[]).map((row) => [row.space_id, row.last_read_at]),
  );
}

export async function markRead(memberId: ID, spaceId: ID, at: Date | string = new Date()): Promise<void> {
  const { error } = await supabase
    .from('space_reads')
    .upsert(
      { user_id: memberId, space_id: spaceId, last_read_at: typeof at === 'string' ? at : at.toISOString() },
      { onConflict: 'user_id,space_id' },
    );
  if (error) throw error;
}

/**
 * Unread is derived, never stored: a space is unread when it holds a message
 * newer than the member's last read, and a mention is a message that names
 * them. Computing it on read means a message arriving over Realtime updates the
 * badge without a second round trip.
 */
export function deriveUnread(input: {
  spaceIds: ID[];
  messages: { spaceId: ID; authorId: ID; sentAt: string; body: string }[];
  reads: Record<ID, string>;
  memberId: ID;
  handle: string;
}): Record<ID, UnreadState> {
  const out: Record<ID, UnreadState> = {};
  const mention = new RegExp(`@${input.handle}\\b`, 'i');

  for (const spaceId of input.spaceIds) {
    out[spaceId] = { hasUnread: false, mentions: 0, count: 0 };
  }

  for (const message of input.messages) {
    const state = out[message.spaceId];
    if (!state) continue;
    // Your own message is never unread to you.
    if (message.authorId === input.memberId) continue;

    const since = input.reads[message.spaceId];
    if (since && message.sentAt <= since) continue;

    state.hasUnread = true;
    state.count += 1;
    if (mention.test(message.body)) state.mentions += 1;
  }

  return out;
}

/* --------------------------------------------------------------- presence */

/**
 * Presence rides Supabase Realtime rather than a table: it is ephemeral by
 * nature, and a row per member per tab would need cleaning up on every
 * disconnect. One channel per server, keyed by member id.
 */
export function subscribePresence(
  serverId: ID,
  memberId: ID,
  onChange: (online: Record<ID, PresenceState>) => void,
): () => void {
  const channel = supabase.channel(`presence:${serverId}`, {
    config: { presence: { key: memberId } },
  });

  const publish = () => {
    const state = channel.presenceState<{ status?: PresenceState }>();
    const online: Record<ID, PresenceState> = {};
    for (const [id, entries] of Object.entries(state)) {
      online[id] = entries[0]?.status ?? 'online';
    }
    onChange(online);
  };

  channel
    .on('presence', { event: 'sync' }, publish)
    .on('presence', { event: 'join' }, publish)
    .on('presence', { event: 'leave' }, publish)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void channel.track({ status: 'online', at: new Date().toISOString() });
      }
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function markServerHistoryRead(serverId: ID):Promise<string> {
  const {data,error}=await supabase.rpc('mark_server_history_read',{p_server:serverId});
  if(error)throw error;return data;
}
