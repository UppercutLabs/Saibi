import { supabase } from '../lib/supabase';
import type { PublishedGitHubChange, Repository } from '../types/domain';
import { isOrbitServer } from '../data/orbitIdentity';
import { orbitProductChanges, orbitRepository } from '../data/orbitContent';

export interface GitHubConnectionStatus {
  configured: boolean;
  owner: boolean;
  connection: { account: string; status: 'connected' | 'suspended' | 'removed'; syncedAt: string | null; connectedAt: string } | null;
}
export interface ConnectedGitHubRepository {
  server_id: string; github_id: number; full_name: string; private: boolean;
}
export interface GitHubProductChange extends PublishedGitHubChange { id: string; repository: string; at: string }
export async function githubApp<T>(input: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('github', { body: input });
  if (error) {
    let detail: string | undefined;
    try { const payload = await error.context?.json(); detail = payload?.error; } catch { /* Non-JSON gateway response. */ }
    throw new Error(detail || 'The server GitHub connection could not be reached. Please try again.');
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
export const githubConnection = (serverId: string) => isOrbitServer(serverId)
  ? Promise.resolve<GitHubConnectionStatus>({ configured: true, owner: true, connection: { account: 'orbit-labs', status: 'connected', syncedAt: orbitRepository.syncedAt ?? null, connectedAt: '2026-01-14T10:00:00Z' } })
  : githubApp<GitHubConnectionStatus>({ action: 'status', serverId });
export const connectedRepositories = (serverId: string) => isOrbitServer(serverId)
  ? Promise.resolve({ repositories: [{ server_id: serverId, github_id: orbitRepository.githubId!, full_name: `${orbitRepository.owner}/${orbitRepository.name}`, private: true }] })
  : githubApp<{ repositories: ConnectedGitHubRepository[] }>({ action: 'repositories', serverId });
export const productChanges = (serverId: string, githubId: number, kind: 'releases' | 'pulls' | 'commits') => {
  if (isOrbitServer(serverId) && githubId === orbitRepository.githubId) {
    const expected = kind === 'releases' ? 'release' : kind === 'pulls' ? 'pull request' : 'commit';
    return Promise.resolve({ changes: orbitProductChanges.filter((change) => change.kind === expected) });
  }
  return githubApp<{ changes: GitHubProductChange[] }>({ action: 'changes', serverId, githubId, kind });
};

export async function connectedRepositoryContent(serverId: string, spaceId: string, githubId: number) {
  if (isOrbitServer(serverId) && githubId === orbitRepository.githubId) {
    return {
      files: orbitRepository.files,
      readme: orbitRepository.readmeExcerpt ?? '',
      lastCommit: orbitRepository.lastCommit ?? null,
      issues: orbitRepository.issues ?? [],
      pulls: orbitRepository.pullRequests ?? [],
    };
  }

  const result = await githubApp<{
    repo: { default_branch: string }; issues: any[]; pulls: any[]; commits: any[];
    files: Repository['files']; readme: string;
  }>({ action: 'repository', serverId, spaceId, githubId });
  const head = result.commits[0];
  return {
    files: result.files, readme: result.readme,
    lastCommit: head ? { message: head.commit.message.split('\n')[0], authorId: '', authorLogin: head.author?.login ?? head.commit.author?.name, authorAvatarUrl: head.author?.avatar_url, url: head.html_url, sha: head.sha.slice(0, 7), at: head.commit.author?.date ?? '' } : null,
    issues: result.issues.filter((row) => !row.pull_request).map((row) => ({ id: String(row.id), number: row.number, title: row.title, state: row.state === 'closed' ? 'closed' as const : 'open' as const, authorId: '', authorLogin: row.user?.login, authorAvatarUrl: row.user?.avatar_url, url: row.html_url, labels: row.labels.map((label: { name: string; color: string }) => ({ name: label.name, color: `#${label.color}` })), comments: row.comments, openedAt: row.created_at })),
    pulls: result.pulls.map((row) => ({ id: String(row.id), number: row.number, title: row.title, state: row.merged_at ? 'merged' as const : row.draft ? 'draft' as const : 'open' as const, authorId: '', authorLogin: row.user?.login, authorAvatarUrl: row.user?.avatar_url, url: row.html_url, additions: row.additions ?? 0, deletions: row.deletions ?? 0, filesChanged: row.changed_files ?? 0, reviewers: [], openedAt: row.created_at })),
  };
}
