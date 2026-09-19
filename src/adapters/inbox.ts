import { supabase } from '../lib/supabase';
import type { ID } from '../types/domain';
export interface InboxItem {
  id: ID;
  server_id: ID | null;
  space_id: ID | null;
  conversation_id: ID | null;
  kind:
    | 'mention'
    | 'reply'
    | 'review'
    | 'answer'
    | 'event'
    | 'feedback'
    | 'update';
  source_id: ID;
  message_id: ID | null;
  question_id: ID | null;
  event_id: ID | null;
  title: string;
  created_at: string;
  read_at: string | null;
}
export async function loadInbox(before?: InboxItem) {
  let query = supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(51);
  if (before)
    query = query.or(
      `created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`,
    );
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as InboxItem[];
  return { items: rows.slice(0, 50), hasMore: rows.length > 50 };
}
export interface InboxAttention {
  server_id: ID | null;
  space_id: ID | null;
  audience: 'team' | 'community';
  unread_count: number;
}
export async function inboxAttention(): Promise<InboxAttention[]> {
  const { data, error } = await supabase.rpc('inbox_attention');
  if (error) throw error;
  return data ?? [];
}
export async function markNotificationRead(id?: ID) {
  let query = supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
  if (id) query = query.eq('id', id);
  const { error } = await query;
  if (error) throw error;
}
export type NotificationMode = 'all' | 'mentions' | 'muted';
export async function notificationMode(
  serverId: ID,
): Promise<NotificationMode> {
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('mode')
    .eq('server_id', serverId)
    .maybeSingle();
  if (error) throw error;
  return data?.mode ?? 'mentions';
}
export async function setNotificationMode(
  userId: ID,
  serverId: ID,
  mode: NotificationMode,
) {
  const { error } = await supabase
    .from('notification_preferences')
    .upsert({ user_id: userId, server_id: serverId, mode });
  if (error) throw error;
}
