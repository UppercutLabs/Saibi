import type { User } from '@supabase/supabase-js';

import { supabase } from '../lib/supabase';
import type { ID, Message } from '../types/domain';
import {
  defaultSpaceId,
  mapMember,
  mapMembership,
  mapMessage,
  mapServer,
  mapSpace,
  unreadFromSpaces,
  type CategoryRow,
  type CommunitySnapshot,
  type MembershipRow,
  type MessageRow,
  type ProfileRow,
  type ServerRow,
  type SpaceRow,
} from './communityMap';

export type { CommunitySnapshot } from './communityMap';

export const isLiveCommunity = Boolean(import.meta.env.VITE_SUPABASE_URL);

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
    reputation: {},
  };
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

  const spaceIds = spaceRows.map((row) => row.id);
  const messagesRes = spaceIds.length
    ? await supabase.from('messages').select('*').in('space_id', spaceIds).order('sent_at')
    : { data: [] as MessageRow[], error: null };
  if (messagesRes.error) throw messagesRes.error;

  const spaces = spaceRows.map(mapSpace);
  const memberships = membershipRows.map(mapMembership);
  const members = ((profiles ?? []) as ProfileRow[]).map((row) =>
    mapMember(
      row,
      memberships.filter((membership) => membership.memberId === row.id).map((membership) => membership.serverId),
    ),
  );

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

  return {
    currentMemberId: user.id,
    members,
    servers,
    spaces,
    memberships,
    messages: ((messagesRes.data ?? []) as MessageRow[]).map(mapMessage),
    activeServerId: servers[0]?.id ?? '',
    activeSpaceIdByServer,
    activeThemeByServer,
    unread: unreadFromSpaces(spaces),
    reputation,
  };
}

export async function sendLiveMessage(input: {
  spaceId: ID;
  authorId: ID;
  body: string;
  replyToId?: ID;
}): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    .insert({
      space_id: input.spaceId,
      author_id: input.authorId,
      body: input.body,
      reply_to_id: input.replyToId ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapMessage(data as MessageRow);
}

export function subscribeMessages(onMessage: (message: Message) => void): () => void {
  const channel = supabase
    .channel('saibi-messages')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages' },
      (payload) => {
        onMessage(mapMessage(payload.new as MessageRow));
      },
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
