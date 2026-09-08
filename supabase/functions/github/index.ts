import { createClient } from 'npm:@supabase/supabase-js@2.115.0';
import { base64url, positiveId, repositoryPath, verifySignature } from './core.ts';
import { api, appJWT, installationToken, allUserRepos, GitHubFailure } from './github-api.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const env = (key: string) => Deno.env.get(key) ?? '';
const admin = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
const callbackURL = () => `${env('SUPABASE_URL')}/functions/v1/github/callback`;
const siteURL = () => env('SAIBI_SITE_URL') || 'https://saibi.pages.dev';
const configured = () => ['GITHUB_APP_ID', 'GITHUB_APP_PRIVATE_KEY', 'GITHUB_APP_CLIENT_ID', 'GITHUB_APP_CLIENT_SECRET', 'GITHUB_APP_SLUG'].every((key) => Boolean(env(key)));
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const checked = <T extends { error: unknown }>(result: T): T => { if (result.error) throw new Error('The GitHub connection could not be saved. Please try again.'); return result; };
function fail(message: string, status = 400): never { throw new GitHubFailure(status, message); }

async function callback(url: URL) {
  const db = admin();
  const nonce = url.searchParams.get('state');
  if (!nonce || !/^[0-9a-f-]{36}$/i.test(nonce)) fail('This connection request is invalid or expired. Start again from server settings.');
  const { data: state } = await db.from('github_connection_states').select('*').eq('nonce', nonce).gt('expires_at', new Date().toISOString()).single();
  if (!state) fail('This connection request has expired. Start again from server settings.');
  const { data: server } = await db.from('servers').select('owner_id').eq('id', state.server_id).single();
  if (!server || server.owner_id !== state.user_id) fail('Only the current server owner can connect GitHub.', 403);
  if (url.searchParams.has('error')) fail('GitHub authorisation was cancelled. Return to server settings to try again.');
  const installation = url.searchParams.get('installation_id');
  if (installation) checked(await db.from('github_connection_states').update({ installation_id: positiveId(installation) }).eq('nonce', nonce));
  const id = installation ? positiveId(installation) : state.installation_id;
  const code = url.searchParams.get('code');
  if (!code) {
    if (!id) fail('GitHub did not provide an installation. Install the app on selected repositories first.');
    const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(state.verifier))));
    const auth = new URL('https://github.com/login/oauth/authorize');
    auth.search = new URLSearchParams({ client_id: env('GITHUB_APP_CLIENT_ID'), redirect_uri: callbackURL(), state: nonce, code_challenge: challenge, code_challenge_method: 'S256' }).toString();
    return Response.redirect(auth.toString(), 302);
  }
  if (!id) fail('GitHub did not identify an installation. Start again from server settings.');
  // Atomically consume the nonce before exchanging a one-use OAuth code.
  const consumed = checked(await db.from('github_connection_states').delete().eq('nonce', nonce).select('nonce'));
  if (!consumed.data?.length) fail('This connection request has already been used.');
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST', signal: AbortSignal.timeout(20000), headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env('GITHUB_APP_CLIENT_ID'), client_secret: env('GITHUB_APP_CLIENT_SECRET'), code, redirect_uri: callbackURL(), code_verifier: state.verifier }),
  });
  const auth = await response.json();
  if (!response.ok || !auth.access_token) fail('GitHub could not authorise this connection. Please start again.');
  // A caller cannot claim an arbitrary installation: GitHub verifies their
  // access, and only repositories they administer become server grants.
  const repos = (await allUserRepos(id, auth.access_token)).filter((repo) => repo.permissions?.admin === true);
  if (!repos.length) fail('Choose repositories you administer on GitHub. No authorised repositories were returned.', 403);
  const installationInfo = await api(`/app/installations/${id}`, await appJWT());
  if (installationInfo.suspended_at) fail('This GitHub installation is suspended.');
  checked(await db.rpc('save_server_github_connection', {
    p_server: state.server_id, p_user: state.user_id, p_installation: id,
    p_login: installationInfo.account.login,
    p_repos: repos.map((repo) => ({ id: repo.id, full_name: repo.full_name, private: repo.private })),
  }));
  return Response.redirect(`${siteURL()}/app?github=connected&github_server=${state.server_id}`, 302);
}

async function webhook(req: Request) {
  const raw = await req.text();
  if (raw.length > 2_000_000) return json({ error: 'Payload too large' }, 413);
  if (!await verifySignature(raw, req.headers.get('x-hub-signature-256'), env('GITHUB_WEBHOOK_SECRET'))) return json({ error: 'Invalid signature' }, 401);
  const event = JSON.parse(raw);
  if (!event.installation?.id) return json({ ok: true });
  const db = admin();
  const id = positiveId(event.installation.id);
  const kind = req.headers.get('x-github-event');
  if (kind === 'installation') {
    const status = event.action === 'deleted' ? 'removed' : event.action === 'suspend' ? 'suspended' : event.action === 'unsuspend' ? 'connected' : null;
    if (status) checked(await db.from('server_github_connections').update({ status }).eq('installation_id', id));
  }
  if (kind === 'installation_repositories' && event.repositories_removed?.length) {
    const { data: bindings } = checked(await db.from('server_github_connections').select('server_id').eq('installation_id', id));
    if (bindings?.length) checked(await db.from('server_github_repositories').delete().in('server_id', bindings.map((row) => row.server_id)).in('github_id', event.repositories_removed.map((repo: { id: number }) => repo.id)));
  }
  // The next open fetches changes live; webhook payloads never become public posts.
  if (['push', 'pull_request', 'release'].includes(kind ?? '')) checked(await db.from('server_github_connections').update({ synced_at: null }).eq('installation_id', id));
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  try {
    if (url.pathname.endsWith('/webhook') && req.method === 'POST') return await webhook(req);
    if (url.pathname.endsWith('/callback') && req.method === 'GET') return await callback(url);
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    const bearer = req.headers.get('authorization');
    if (!bearer) return json({ error: 'Sign in to Saibi first.' }, 401);
    const caller = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: bearer } }, auth: { persistSession: false } });
    const { data: { user }, error: userError } = await caller.auth.getUser();
    if (userError || !user) return json({ error: 'Your Saibi session has expired. Sign in again.' }, 401);
    const input = await req.json();
    const serverId = input.serverId;
    if (typeof serverId !== 'string' || !/^[0-9a-f-]{36}$/i.test(serverId)) fail('Choose a live community.');
    const { data: server } = await caller.from('servers').select('id,owner_id').eq('id', serverId).single();
    if (!server) fail('You cannot access this community.', 403);
    const owner = server.owner_id === user.id;
    const can = async (permission: string) => {
      const { data, error } = await caller.rpc('has_server_permission', { p_server: serverId, p_perm: permission });
      return !error && data === true;
    };
    const manage = owner || await can('manage.server');
    const db = admin();
    const { data: connection } = checked(await db.from('server_github_connections').select('*').eq('server_id', serverId).maybeSingle());
    if (input.action === 'status') {
      if (!manage && !await can('repo.link')) fail('Managing this integration needs server or repository permissions.', 403);
      return json({ configured: configured(), connection: connection ? { account: connection.account_login, status: connection.status, syncedAt: connection.synced_at, connectedAt: connection.connected_at } : null, owner });
    }
    if (input.action === 'disconnect') {
      if (!owner) fail('Only the server owner can disconnect GitHub.', 403);
      checked(await db.from('server_github_connections').delete().eq('server_id', serverId));
      return json({ ok: true });
    }
    if (!configured()) fail('The Saibi GitHub App is awaiting platform setup. Your existing links are preserved.', 503);
    if (input.action === 'connect') {
      if (!owner) fail('Only the server owner can connect GitHub.', 403);
      // Also bound the number of pending authorisations per server.
      checked(await db.from('github_connection_states').delete().eq('server_id', serverId));
      checked(await db.from('github_connection_states').delete().lt('expires_at', new Date().toISOString()));
      const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
      const { data: pending } = checked(await db.from('github_connection_states').insert({ server_id: serverId, user_id: user.id, verifier }).select('nonce').single());
      return json({ url: `https://github.com/apps/${encodeURIComponent(env('GITHUB_APP_SLUG'))}/installations/new?state=${pending!.nonce}` });
    }
    if (!connection || connection.status !== 'connected') fail('Connect this community’s GitHub App in server settings → Integrations.', 409);
    const { data: grants } = checked(await db.from('server_github_repositories').select('*').eq('server_id', serverId));
    const repoManager = manage || await can('repo.link');
    if (input.action === 'repositories') {
      if (!repoManager) fail('You need Link repositories permission.', 403);
      return json({ repositories: grants ?? [] });
    }
    const githubId = positiveId(input.githubId);
    const grant = grants?.find((row) => Number(row.github_id) === githubId);
    if (!grant) fail('This repository is not authorised for this server. Reconnect GitHub to change selected repositories.', 403);
    if (!['changes', 'repository', 'link'].includes(input.action)) fail('Unknown GitHub action.');
    if ((input.action === 'changes' || input.action === 'link') && !repoManager) fail('You need Link repositories permission.', 403);
    if (input.action === 'repository' || input.action === 'link') {
      const { data: space } = await caller.from('spaces').select('id,server_id,repository_id').eq('id', input.spaceId).eq('server_id', serverId).single();
      if (!space) fail('You cannot access this repository space.', 403);
      if (input.action === 'repository') {
        const { data: linked } = await caller.from('repositories').select('github_id').eq('id', space.repository_id).eq('server_id', serverId).single();
        if (Number(linked?.github_id) !== githubId) fail('This repository is not linked to that space.', 403);
      }
    }
    const token = await installationToken(connection.installation_id, githubId);
    // Use the stable ID: transfers and renames must not redirect credentials.
    const repo = await api(`/repositories/${githubId}`, token);
    const privateAccess = manage || await can('repo.viewPrivate');
    if (repo.private && !privateAccess) fail('Private source is restricted to roles with Read private repository content permission. Ask your server owner.', 403);
    const path = repositoryPath(repo.owner.login, repo.name);
    if (input.action === 'link') {
      const { data: saved, error } = await caller.from('repositories').upsert({
        server_id: serverId, github_id: githubId, linked_by: user.id, owner: repo.owner.login, name: repo.name,
        description: repo.private ? '' : repo.description ?? '', language: repo.language ?? '', language_color: '#8b5cf6',
        default_branch: repo.default_branch, html_url: repo.html_url, visibility: repo.private ? 'private' : 'public',
        stars: repo.stargazers_count, forks: repo.forks_count, open_issues: repo.open_issues_count,
        readme_excerpt: '', synced_at: new Date().toISOString(),
      }, { onConflict: 'server_id,github_id' }).select('*').single();
      if (error) fail('Could not link this repository. Check your repository permissions.');
      const attach = await caller.rpc('attach_repository_to_space', { p_space: input.spaceId, p_repository: saved.id });
      if (attach.error) fail('Repository saved, but could not attach it to this space. Try linking again.');
      return json({ repository: saved });
    }
    if (input.action === 'changes') {
      const kind = ['releases', 'pulls', 'commits'].includes(input.kind) ? input.kind : 'releases';
      let rows;
      try { rows = await api(`${path}/${kind}?per_page=50${kind === 'pulls' ? '&state=closed&sort=updated&direction=desc' : ''}`, token); }
      catch (error) { if (error instanceof GitHubFailure && error.status === 409) rows = []; else throw error; }
      const changes = rows.filter((row: any) => kind === 'pulls' ? Boolean(row.merged_at) : kind === 'releases' ? !row.draft : true).map((row: any) => ({
        id: String(row.id ?? row.sha), kind: kind === 'pulls' ? 'pull request' : kind === 'releases' ? 'release' : 'commit',
        title: (kind === 'commits' ? row.commit.message.split('\n')[0] : row.title ?? row.name ?? row.tag_name).slice(0, 240),
        url: row.html_url, private: repo.private, repository: repo.full_name,
        at: row.published_at ?? row.merged_at ?? row.commit?.author?.date ?? row.created_at,
      }));
      checked(await db.from('server_github_connections').update({ synced_at: new Date().toISOString() }).eq('server_id', serverId).eq('installation_id', connection.installation_id));
      return json({ changes });
    }
    // Do not turn access failures into a misleading empty repository.
    const optional = async (suffix: string, fallback: unknown, statuses = [404, 409]) => {
      try { return await api(`${path}${suffix}`, token); }
      catch (error) { if (error instanceof GitHubFailure && statuses.includes(error.status)) return fallback; throw error; }
    };
    const [issues, pulls, commits, readme, tree] = await Promise.all([
      optional('/issues?state=open&per_page=25', []), optional('/pulls?state=open&per_page=25', []),
      optional('/commits?per_page=1', []), optional('/readme', null), optional(`/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`, { tree: [] }),
    ]);
    const decode = (content: string) => new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
    const extensions: Record<string, string> = { ts: 'typescript', tsx: 'tsx', js: 'javascript', jsx: 'jsx', py: 'python', rs: 'rust', go: 'go', json: 'json', css: 'css', html: 'html', sql: 'sql', sh: 'bash', md: 'text' };
    const candidates = tree.tree.filter((file: any) => file.type === 'blob' && file.size > 0 && file.size <= 60000 && extensions[file.path.split('.').pop()] && !file.path.includes('node_modules/')).sort((a: any, b: any) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path)).slice(0, 8);
    const files = await Promise.all(candidates.map(async (file: any) => {
      const blob = await api(`${path}/git/blobs/${encodeURIComponent(file.sha)}`, token);
      return { filename: file.path.split('/').pop(), path: file.path, language: extensions[file.path.split('.').pop()], startLine: 1, code: decode(blob.content) };
    }));
    return json({ repo, issues, pulls, commits, files, readme: readme?.content ? decode(readme.content) : '' });
  } catch (error) {
    // GitHub response bodies and credential details must never reach clients/logs.
    return json({ error: error instanceof GitHubFailure ? error.message : error instanceof Error && !error.message.includes('token') ? error.message : 'GitHub could not be reached. Please try again.' }, error instanceof GitHubFailure ? error.status : 500);
  }
});
