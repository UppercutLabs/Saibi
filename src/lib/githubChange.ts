export interface GitHubChangeRef {
  owner: string;
  repository: string;
  kind: 'commit' | 'pull request' | 'release' | 'issue' | 'compare' | 'GitHub';
  ref?: string;
}

export function parseGitHubChangeUrl(input: string): GitHubChangeRef | null {
  try {
    const url = new URL(input);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    if (!['github.com', 'www.github.com'].includes(url.hostname.toLowerCase())) return null;
    const [owner, repository, section, ref, detail] = url.pathname.split('/').filter(Boolean);
    if (!owner || !repository) return null;
    if (section === 'commit' && ref) return { owner, repository, kind: 'commit', ref: ref.slice(0, 7) };
    if (section === 'pull' && ref) return { owner, repository, kind: 'pull request', ref: `#${ref}` };
    if (section === 'issues' && ref) return { owner, repository, kind: 'issue', ref: `#${ref}` };
    if (section === 'releases' && ref === 'tag' && detail) return { owner, repository, kind: 'release', ref: detail };
    if (section === 'compare' && ref) return { owner, repository, kind: 'compare', ref };
    return { owner, repository, kind: 'GitHub' };
  } catch {
    return null;
  }
}
