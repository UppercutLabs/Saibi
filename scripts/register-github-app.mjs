/** One-time local manifest registration. Secrets go directly to Supabase. */
import { createServer } from 'node:http';
import { randomBytes, createPrivateKey } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const ref = readFileSync('supabase/.temp/project-ref', 'utf8').trim();
const endpoint = `https://${ref}.supabase.co/functions/v1/github`;
const site = process.env.SAIBI_SITE_URL || 'https://saibi.pages.dev';
const state = randomBytes(32).toString('hex');
const port = 43129;
const secretFile = resolve('.github-app.env.local');
if (existsSync(secretFile)) throw new Error('A GitHub App credential file already exists. Use it to configure Supabase instead of creating a duplicate app.');
let consumed = false;
const manifest = {
  name: 'Saibi Community', url: site, public: true,
  description: 'Connect selected repositories to your Saibi community and share product updates.',
  redirect_url: `http://127.0.0.1:${port}/callback`,
  callback_urls: [`${endpoint}/callback`], setup_url: `${endpoint}/callback`,
  setup_on_update: true, request_oauth_on_install: false,
  hook_attributes: { url: `${endpoint}/webhook`, active: true },
  default_permissions: { contents: 'read', metadata: 'read', pull_requests: 'read', issues: 'read' },
  default_events: ['push', 'pull_request', 'release'],
};
const htmlEscape = (value) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('Referrer-Policy', 'no-referrer');
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  if (url.pathname === '/') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(`<html><head><title>Register Saibi GitHub App</title></head><body style="font:16px system-ui;background:#10121b;color:#eee;padding:60px;max-width:650px"><h1>Connect Saibi to GitHub</h1><p>Register the app under your personal UppercutLabs account. It requests read access to repositories chosen at installation.</p><p>App credentials will be saved directly to the linked Supabase project. They are never shown in the browser.</p><form method="post" action="https://github.com/settings/apps/new?state=${state}"><input type="hidden" name="manifest" value="${htmlEscape(JSON.stringify(manifest))}"><button style="padding:14px 20px">Register Saibi GitHub App</button></form></body></html>`); return;
  }
  if (url.pathname !== '/callback' || url.searchParams.get('state') !== state || consumed || !url.searchParams.get('code')) { res.writeHead(400); res.end('Invalid or already used registration.'); return; }
  consumed = true;
  try {
    const response = await fetch(`https://api.github.com/app-manifests/${encodeURIComponent(url.searchParams.get('code'))}/conversions`, { method: 'POST', headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) throw new Error(`GitHub returned ${response.status}.`);
    const app = await response.json();
    const key = createPrivateKey(app.pem).export({ type: 'pkcs8', format: 'pem' }).toString();
    const secrets = { GITHUB_APP_ID: String(app.id), GITHUB_APP_SLUG: app.slug, GITHUB_APP_CLIENT_ID: app.client_id, GITHUB_APP_CLIENT_SECRET: app.client_secret, GITHUB_APP_PRIVATE_KEY: key.replaceAll('\n', '\\n'), GITHUB_WEBHOOK_SECRET: app.webhook_secret, SAIBI_SITE_URL: site };
    if (Object.values(secrets).some((value) => !value)) throw new Error('GitHub did not return complete app credentials.');
    writeFileSync(secretFile, Object.entries(secrets).map(([name, value]) => `${name}='${value}'`).join('\n') + '\n', { mode: 0o600, flag: 'wx' });
    execFileSync('supabase', ['secrets', 'set', '--env-file', secretFile], { stdio: ['ignore', 'pipe', 'pipe'] });
    console.log(`Registered ${app.slug} and saved credentials to Supabase. No credentials were printed.`);
    res.setHeader('Content-Type', 'text/html'); res.end(`<h1>Saibi GitHub App is ready</h1><p>Open your server settings → Integrations → Connect GitHub to choose repositories.</p><a href="${site}/app">Open Saibi</a>`);
    server.close();
  } catch {
    res.writeHead(500); res.end('Setup could not finish. Check the local terminal.');
    console.error('Setup failed. If .github-app.env.local exists, credentials were saved safely; retry supabase secrets set --env-file .github-app.env.local.');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Open http://127.0.0.1:${port}/ to register under UppercutLabs. Waiting for GitHub callback.`));
setTimeout(() => { server.close(); }, 60 * 60 * 1000).unref();
