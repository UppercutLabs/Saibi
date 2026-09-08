import { base64url, safeGitHubPath } from './core.ts';
export class GitHubFailure extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function api(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.github.com${safeGitHubPath(path)}`, {
    ...init, signal: AbortSignal.timeout(20000), redirect: 'error',
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new GitHubFailure(response.status,
    response.status === 404 ? 'GitHub cannot access this repository or resource. Check the installation’s selected repositories.' :
    response.status === 401 ? 'GitHub rejected the app credentials. Ask the Saibi team to check the integration.' :
    response.status === 403 ? 'GitHub denied access or its rate limit was reached. Check app permissions and try again.' : `GitHub returned ${response.status}. Please try again.`);
  return response.json();
}
export async function appJWT() {
  const pem = Deno.env.get('GITHUB_APP_PRIVATE_KEY')?.replace(/\\n/g, '\n');
  const appId = Deno.env.get('GITHUB_APP_ID');
  if (!pem || !appId) throw new Error('The Saibi GitHub App has not been configured yet.');
  const raw = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', raw, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));
  const body = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iat: now - 60, exp: now + 540, iss: appId })}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body));
  return `${body}.${base64url(new Uint8Array(signature))}`;
}
// Tokens are obtained per request and restricted to one authorised repository.
// Nothing sensitive is persisted or returned to the browser.
export async function installationToken(installationId: number, repositoryId?: number): Promise<string> {
  const result = await api(`/app/installations/${installationId}/access_tokens`, await appJWT(), {
    method: 'POST', body: JSON.stringify(repositoryId ? { repository_ids: [repositoryId] } : {}),
  });
  return result.token;
}
export async function allUserRepos(installationId: number, token: string) {
  const rows = [];
  for (let page = 1; page <= 100; page++) {
    const result = await api(`/user/installations/${installationId}/repositories?per_page=100&page=${page}`, token);
    rows.push(...result.repositories);
    if (result.repositories.length < 100) return rows;
  }
  throw new Error('Too many repositories. Restrict this installation to the repositories you want to connect.');
}
