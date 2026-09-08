import type { PublishedGitHubChange } from '../types/domain';
import { parseGitHubChangeUrl } from './githubChange';

/** Persist only the exact fields shown in the publication preview. */
export function publishedGitHubChanges(value: unknown): PublishedGitHubChange[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 10).flatMap((row) => {
    if (!row || typeof row !== 'object' || typeof row.url !== 'string' || typeof row.title !== 'string') return [];
    const ref = parseGitHubChangeUrl(row.url);
    if (!ref || !['commit', 'pull request', 'release'].includes(row.kind) || row.url.length > 2000 || !row.title.trim()) return [];
    return [{ url: row.url, title: row.title.trim().slice(0, 240), kind: row.kind, private: row.private === true }];
  });
}
