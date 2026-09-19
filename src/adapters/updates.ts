import { publishedGitHubChanges } from '../lib/publishedGitHubChange';
import { supabase } from '../lib/supabase';
import { isOrbitServer } from '../data/orbitIdentity';
import type {
  CommunityUpdate,
  CommunityUpdateAudience,
  CommunityUpdateStatus,
  ID,
  PublishedGitHubChange,
} from '../types/domain';

interface CommunityUpdateRow {
  id: string;
  server_id: string;
  space_id?: string | null;
  discussion_space_id?: string | null;
  discussion_message_id?: string | null;
  author_id: string | null;
  title: string;
  body: string;
  status: CommunityUpdateStatus;
  audience: CommunityUpdateAudience;
  github_url: string | null;
  github_changes?: PublishedGitHubChange[];
  event_id: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export const mapUpdate = (row: CommunityUpdateRow): CommunityUpdate => ({
  id: row.id,
  serverId: row.server_id,
  spaceId: row.space_id ?? undefined,
  discussionSpaceId: row.discussion_space_id ?? undefined,
  discussionMessageId: row.discussion_message_id ?? undefined,
  authorId: row.author_id ?? undefined,
  title: row.title,
  body: row.body,
  status: row.status,
  audience: row.audience,
  githubUrl: row.github_url ?? undefined,
  githubChanges: publishedGitHubChanges(row.github_changes),
  eventId: row.event_id ?? undefined,
  publishedAt: row.published_at ?? undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export async function loadCommunityUpdates(serverId: ID): Promise<CommunityUpdate[]> {
  if (isOrbitServer(serverId)) return (await import('../data/orbitContent')).loadOrbitUpdates();

  const { data, error } = await supabase
    .from('community_updates')
    .select('*')
    .eq('server_id', serverId)
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as CommunityUpdateRow[]).map(mapUpdate);
}

export async function createCommunityUpdate(input: {
  id?: ID;
  reviewed?: boolean;
  discussionSpaceId?: ID;
  serverId: ID;
  authorId: ID;
  title: string;
  body: string;
  audience: CommunityUpdateAudience;
  status: Extract<CommunityUpdateStatus, 'draft' | 'published'>;
  githubUrl?: string;
  githubChanges?: PublishedGitHubChange[];
  eventId?: ID;
}): Promise<CommunityUpdate> {
  const now = new Date().toISOString();
  if (isOrbitServer(input.serverId)) {
    return (await import('../data/orbitContent')).addOrbitUpdate({
      id: input.id ?? `update-orbit-${crypto.randomUUID()}`,
      serverId: input.serverId,
      authorId: input.authorId,
      title: input.title.trim(),
      body: input.body.trim(),
      audience: input.audience,
      status: input.status,
      githubUrl: input.githubUrl?.trim() || undefined,
      githubChanges: publishedGitHubChanges(input.githubChanges),
      eventId: input.eventId || undefined,
      publishedAt: input.status === 'published' ? now : undefined,
      createdAt: now,
      updatedAt: now,
    });
  }

  const { data, error } = await supabase.rpc('save_community_update', {
    p_id: input.id ?? null, p_server: input.serverId,
    p_document: { title: input.title.trim(), body:input.body.trim(),audience:input.audience,
      githubUrl:input.githubUrl?.trim() || null, githubChanges:publishedGitHubChanges(input.githubChanges),
      eventId:input.eventId || null,discussionSpaceId:input.discussionSpaceId || null },
    p_publish:input.status==='published',p_reviewed:input.reviewed ?? false,
  });
  if (error) throw error;
  return mapUpdate(data as CommunityUpdateRow);
}

export async function publishCommunityUpdate(id: ID): Promise<CommunityUpdate> {
  if (id.startsWith('update-orbit-')) {
    const update = (await import('../data/orbitContent')).publishOrbitUpdate(id);
    if (!update) throw new Error('That Orbit update could not be found.');
    return update;
  }

  throw new Error('Open the draft and review its audience before publishing.');
}
