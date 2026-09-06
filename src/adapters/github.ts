/**
 * GitHub.
 *
 * The prototype used to say repository data needed "a server-side token
 * exchange the browser deliberately does not have". Half of that is true and
 * half was an excuse: writing to GitHub needs a server, but reading a public
 * repository needs nothing at all, and reading a private one needs only the
 * token the member's own OAuth session already produced.
 *
 * So this module reads. It never writes, and it never stores a token anywhere
 * that outlives the tab — see `github-token.ts`. Everything it returns is
 * mapped into the domain types the interface already renders, which is why a
 * GitHub issue opened by somebody with no Saibi account still has a name and a
 * face beside it: `authorLogin` carries the GitHub identity when `authorId`
 * cannot.
 */

import type { CodeAttachment, RepoIssue, RepoPullRequest, Repository } from '../types/domain';
import { githubToken } from './github-token';

const API = 'https://api.github.com';

/**
 * GitHub does not return a language's colour over the API — it lives in
 * linguist. These are the ones a developer community is most likely to link;
 * anything else falls back to the neutral accent rather than guessing.
 */
const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  Rust: '#dea584',
  Go: '#00ADD8',
  Java: '#b07219',
  Kotlin: '#A97BFF',
  Swift: '#F05138',
  Ruby: '#701516',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  PHP: '#4F5D95',
  Elixir: '#6e4a7e',
  Haskell: '#5e5086',
  Zig: '#ec915c',
  Lua: '#000080',
  Shell: '#89e051',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Svelte: '#ff3e00',
  Vue: '#41b883',
  Dart: '#00B4AB',
  Scala: '#c22d40',
  Clojure: '#db5855',
  OCaml: '#ef7a08',
  SQL: '#e38c00',
};

export function languageColor(language: string | null | undefined): string {
  if (!language) return '#8b5cf6';
  return LANGUAGE_COLORS[language] ?? '#8b5cf6';
}

/* ------------------------------------------------------------------ errors */

export class GitHubError extends Error {
  status: number;
  /** true when connecting GitHub, or connecting it again, would fix it */
  needsAuth: boolean;

  constructor(message: string, status: number, needsAuth = false) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
    this.needsAuth = needsAuth;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = githubToken();
  const response = await fetch(path.startsWith('http') ? path : `${API}${path}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });

  if (response.ok) return (await response.json()) as T;

  // A 404 on a repository that exists is what GitHub returns for a private repo
  // you cannot see, so the two cases share a message rather than claiming the
  // repository is gone.
  if (response.status === 404) {
    throw new GitHubError(
      token
        ? 'That repository does not exist, or GitHub has not granted Saibi access to private repositories. Reconnect GitHub to grant access.'
        : 'That repository does not exist, or it is private. Connect GitHub to reach private repositories.',
      404,
      true,
    );
  }
  if (response.status === 401) {
    throw new GitHubError('Your GitHub authorisation has expired. Connect GitHub again.', 401, true);
  }
  if (response.status === 403) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    if (remaining === '0') {
      throw new GitHubError(
        token
          ? 'GitHub rate limit reached. It resets within the hour.'
          : 'GitHub rate limit reached for unauthenticated requests. Connect GitHub for a much higher limit.',
        403,
        !token,
      );
    }
    throw new GitHubError('GitHub refused that request.', 403, !token);
  }

  throw new GitHubError(`GitHub returned ${response.status}.`, response.status);
}

/* -------------------------------------------------------------- repositories */

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  visibility?: string;
  owner: { login: string; avatar_url: string };
  html_url: string;
  description: string | null;
  homepage: string | null;
  language: string | null;
  default_branch: string;
  topics?: string[];
  stargazers_count: number;
  watchers_count: number;
  forks_count: number;
  open_issues_count: number;
  pushed_at: string | null;
  license?: { spdx_id?: string | null; name?: string } | null;
}

/** Accepts `owner/name`, a full GitHub URL, or a `git@` remote. */
export function parseRepoRef(input: string): { owner: string; name: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const url = trimmed
    .replace(/^git@github\.com:/, '')
    .replace(/^https?:\/\/(www\.)?github\.com\//, '')
    .replace(/\.git$/, '')
    .replace(/^\/+/, '');

  const [owner, name] = url.split('/');
  if (!owner || !name) return null;
  // A GitHub login is alphanumeric and hyphens; a repository name also allows
  // dots and underscores. Both are checked because the pair is pasted straight
  // into an API path, and `..` in particular must never survive.
  if (!/^[A-Za-z0-9-]+$/.test(owner)) return null;
  if (!/^[\w.-]+$/.test(name) || /^\.+$/.test(name)) return null;
  return { owner, name };
}

export async function fetchRepository(owner: string, name: string): Promise<GitHubRepo> {
  return request<GitHubRepo>(`/repos/${owner}/${name}`);
}

/**
 * The repositories the signed-in GitHub account can see, newest activity first.
 * Requires a token; without one there is no "you" to ask about.
 */
export async function listMyRepositories(): Promise<GitHubRepo[]> {
  if (!githubToken()) {
    throw new GitHubError('Connect GitHub to list your repositories.', 401, true);
  }
  return request<GitHubRepo[]>('/user/repos?sort=pushed&per_page=100&affiliation=owner,collaborator,organization_member');
}

/** Public search, used when nothing is connected or the repo belongs to nobody you are. */
export async function searchRepositories(term: string): Promise<GitHubRepo[]> {
  const query = encodeURIComponent(term);
  const result = await request<{ items: GitHubRepo[] }>(
    `/search/repositories?q=${query}&sort=stars&per_page=20`,
  );
  return result.items;
}

/* ------------------------------------------------------------------ mapping */

/** The subset of a repository row the database stores, ready to upsert. */
export function repoToRow(repo: GitHubRepo) {
  return {
    github_id: repo.id,
    owner: repo.owner.login,
    name: repo.name,
    description: repo.description ?? '',
    language: repo.language ?? '',
    language_color: languageColor(repo.language),
    default_branch: repo.default_branch,
    topics: repo.topics ?? [],
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    watchers: repo.watchers_count,
    open_issues: repo.open_issues_count,
    html_url: repo.html_url,
    homepage: repo.homepage ?? '',
    visibility: repo.private ? 'private' : (repo.visibility ?? 'public'),
    license: repo.license?.spdx_id ?? '',
    pushed_at: repo.pushed_at,
    synced_at: new Date().toISOString(),
  };
}

/* ------------------------------------------------------- issues and pulls */

interface GitHubUser {
  login: string;
  avatar_url: string;
}

interface GitHubIssue {
  id: number;
  number: number;
  title: string;
  state: string;
  html_url: string;
  user: GitHubUser | null;
  labels: ({ name: string; color: string } | string)[];
  comments: number;
  created_at: string;
  pull_request?: unknown;
}

export async function fetchIssues(owner: string, name: string): Promise<RepoIssue[]> {
  const rows = await request<GitHubIssue[]>(
    `/repos/${owner}/${name}/issues?state=open&per_page=25&sort=updated`,
  );
  // GitHub's issues endpoint returns pull requests too; they have their own tab.
  return rows
    .filter((row) => !row.pull_request)
    .map((row) => ({
      id: String(row.id),
      number: row.number,
      title: row.title,
      state: row.state === 'closed' ? ('closed' as const) : ('open' as const),
      authorId: '',
      authorLogin: row.user?.login,
      authorAvatarUrl: row.user?.avatar_url,
      url: row.html_url,
      labels: row.labels.map((label) =>
        typeof label === 'string'
          ? { name: label, color: '#8b5cf6' }
          : { name: label.name, color: `#${label.color}` },
      ),
      comments: row.comments,
      openedAt: row.created_at,
    }));
}

interface GitHubPull {
  id: number;
  number: number;
  title: string;
  state: string;
  draft: boolean;
  merged_at: string | null;
  html_url: string;
  user: GitHubUser | null;
  requested_reviewers?: GitHubUser[];
  created_at: string;
  additions?: number;
  deletions?: number;
  changed_files?: number;
}

export async function fetchPullRequests(owner: string, name: string): Promise<RepoPullRequest[]> {
  const rows = await request<GitHubPull[]>(
    `/repos/${owner}/${name}/pulls?state=open&per_page=25&sort=updated&direction=desc`,
  );
  // The list endpoint omits diff sizes; fetching each pull to get them would be
  // one request per row, so the counts stay zero rather than being invented.
  return rows.map((row) => ({
    id: String(row.id),
    number: row.number,
    title: row.title,
    state: row.merged_at ? ('merged' as const) : row.draft ? ('draft' as const) : ('open' as const),
    authorId: '',
    authorLogin: row.user?.login,
    authorAvatarUrl: row.user?.avatar_url,
    url: row.html_url,
    additions: row.additions ?? 0,
    deletions: row.deletions ?? 0,
    filesChanged: row.changed_files ?? 0,
    reviewers: [],
    reviewerLogins: (row.requested_reviewers ?? []).map((user) => user.login),
    openedAt: row.created_at,
  }));
}

/* ---------------------------------------------------------------- commits */

interface GitHubCommit {
  sha: string;
  html_url: string;
  commit: { message: string; author: { name: string; date: string } | null };
  author: GitHubUser | null;
}

export async function fetchLastCommit(
  owner: string,
  name: string,
): Promise<Repository['lastCommit'] | null> {
  const rows = await request<GitHubCommit[]>(`/repos/${owner}/${name}/commits?per_page=1`);
  const head = rows[0];
  if (!head) return null;
  return {
    message: head.commit.message.split('\n')[0],
    authorId: '',
    authorLogin: head.author?.login ?? head.commit.author?.name,
    authorAvatarUrl: head.author?.avatar_url,
    url: head.html_url,
    sha: head.sha.slice(0, 7),
    at: head.commit.author?.date ?? new Date().toISOString(),
  };
}

/* ------------------------------------------------------------------ readme */

export async function fetchReadme(owner: string, name: string): Promise<string> {
  try {
    const readme = await request<{ content: string; encoding: string }>(
      `/repos/${owner}/${name}/readme`,
    );
    if (readme.encoding !== 'base64') return '';
    // atob gives bytes, not characters; decoding as UTF-8 keeps a readme with
    // an em dash or an emoji in it from turning into mojibake.
    const bytes = Uint8Array.from(atob(readme.content.replace(/\n/g, '')), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) return '';
    throw error;
  }
}

/* ------------------------------------------------------------------- files */

interface GitHubTreeEntry {
  path: string;
  type: string;
  size?: number;
}

const EXTENSION_LANGUAGE: Record<string, string> = {
  ts: 'ts',
  tsx: 'tsx',
  js: 'js',
  jsx: 'jsx',
  py: 'python',
  rs: 'rust',
  go: 'go',
  rb: 'ruby',
  java: 'java',
  kt: 'kotlin',
  swift: 'swift',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cs: 'csharp',
  php: 'php',
  ex: 'elixir',
  sh: 'bash',
  sql: 'sql',
  css: 'css',
  html: 'markup',
  json: 'json',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'toml',
  md: 'markdown',
};

/** Files big enough to be worth reading and small enough to be worth rendering. */
const MAX_FILE_BYTES = 60_000;

/**
 * Source files from the default branch, shallowest first.
 *
 * A repository can hold tens of thousands of files and every one of them is a
 * separate request to read, so this mirrors a handful rather than pretending to
 * be a file browser. The tab says as much when it runs out.
 */
export async function fetchFiles(
  owner: string,
  name: string,
  branch: string,
  limit = 8,
): Promise<CodeAttachment[]> {
  const tree = await request<{ tree: GitHubTreeEntry[]; truncated: boolean }>(
    `/repos/${owner}/${name}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
  );

  const candidates = tree.tree
    .filter((entry) => entry.type === 'blob')
    .filter((entry) => (entry.size ?? 0) > 0 && (entry.size ?? 0) < MAX_FILE_BYTES)
    .filter((entry) => {
      const extension = entry.path.split('.').pop()?.toLowerCase() ?? '';
      return extension in EXTENSION_LANGUAGE && !entry.path.includes('node_modules/');
    })
    .sort((a, b) => {
      const depth = a.path.split('/').length - b.path.split('/').length;
      return depth !== 0 ? depth : a.path.localeCompare(b.path);
    })
    .slice(0, limit);

  const files = await Promise.all(
    candidates.map(async (entry): Promise<CodeAttachment | null> => {
      try {
        const raw = await fetch(
          `https://raw.githubusercontent.com/${owner}/${name}/${branch}/${entry.path}`,
        );
        if (!raw.ok) return null;
        const code = await raw.text();
        const extension = entry.path.split('.').pop()?.toLowerCase() ?? '';
        return {
          filename: entry.path,
          language: EXTENSION_LANGUAGE[extension] ?? 'text',
          code,
          startLine: 1,
          path: entry.path,
        };
      } catch {
        return null;
      }
    }),
  );

  return files.filter((file): file is CodeAttachment => file !== null);
}
