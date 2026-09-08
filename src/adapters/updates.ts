import { publishedGitHubChanges } from '../lib/publishedGitHubChange';
import { supabase } from '../lib/supabase';
import { isOrbitServer } from '../data/orbit';
import { addOrbitUpdate, loadOrbitUpdates, publishOrbitUpdate } from '../data/orbitContent';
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

const mapUpdate = (row: CommunityUpdateRow): CommunityUpdate => ({
  id: row.id,
  serverId: row.server_id,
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
  if (isOrbitServer(serverId)) return loadOrbitUpdates();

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
    return addOrbitUpdate({
      id: `update-orbit-${crypto.randomUUID()}`,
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

  const { data, error } = await supabase
    .from('community_updates')
    .insert({
      server_id: input.serverId,
      author_id: input.authorId,
      title: input.title.trim(),
      body: input.body.trim(),
      audience: input.audience,
      status: input.status,
      github_url: input.githubUrl?.trim() || null,
      github_changes: publishedGitHubChanges(input.githubChanges),
      event_id: input.eventId || null,
      published_at: input.status === 'published' ? now : null,
      updated_at: now,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapUpdate(data as CommunityUpdateRow);
}

export async function publishCommunityUpdate(id: ID): Promise<CommunityUpdate> {
  if (id.startsWith('update-orbit-')) {
    const update = publishOrbitUpdate(id);
    if (!update) throw new Error('That Orbit update could not be found.');
    return update;
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('community_updates')
    .update({ status: 'published', published_at: now, updated_at: now })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return mapUpdate(data as CommunityUpdateRow);
}
