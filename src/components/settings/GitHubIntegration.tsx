import { useCallback, useEffect, useState } from 'react';
import { GithubLogoIcon, ArrowClockwiseIcon, LockSimpleIcon } from '@phosphor-icons/react';
import { githubApp, githubConnection, connectedRepositories, type ConnectedGitHubRepository, type GitHubConnectionStatus } from '../../adapters/github-app';
import { visibleSpaces } from '../../state/selectors';
import { useStore } from '../../state/store';
import { formatRelative } from '../../lib/time';
import { Button } from '../ui/primitives';
import './github-integration.css';

export function GitHubIntegration() {
  const { state, reload } = useStore();
  const serverId = state.activeServerId;
  const [status, setStatus] = useState<GitHubConnectionStatus | null>(null);
  const [repos, setRepos] = useState<ConnectedGitHubRepository[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [choices, setChoices] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState('');
  const spaces = visibleSpaces(state, serverId).filter((space) => space.type === 'repository');
  const refresh = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const next = await githubConnection(serverId); setStatus(next);
      setRepos(next.connection?.status === 'connected' ? (await connectedRepositories(serverId)).repositories : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load GitHub.'); }
    finally { setBusy(false); }
  }, [serverId]);
  useEffect(() => { void refresh(); }, [refresh]);
  const connect = async () => {
    setBusy(true); setError('');
    try { const { url } = await githubApp<{ url: string }>({ action: 'connect', serverId }); window.location.assign(url); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not open GitHub.'); setBusy(false); }
  };
  const link = async (repo: ConnectedGitHubRepository) => {
    const spaceId = choices[repo.github_id]; if (!spaceId) return;
    setBusy(true); setError(''); setNotice('');
    try { await githubApp({ action: 'link', serverId, spaceId, githubId: repo.github_id }); setNotice(`${repo.full_name} is linked. Open its repository space to browse it.`); reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not link repository.'); }
    finally { setBusy(false); }
  };
  return <section className="github-integration">
    <header><GithubLogoIcon size={30} /><div><h3>GitHub, connected to your community</h3><p>Keep repositories available when you sign out. Pick product changes directly when writing an update.</p></div></header>
    {error && <p className="github-integration__error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {status && !status.configured && <p>The Saibi team is finishing GitHub App setup. Existing repository links are preserved.</p>}
    {status?.connection && <div className="github-integration__status"><strong>{status.connection.account}</strong><span>{status.connection.status}</span><small>{status.connection.syncedAt ? `Last checked ${formatRelative(status.connection.syncedAt)}` : 'Changes are fetched when you open the picker.'}</small></div>}
    <div className="github-integration__actions">
      <Button disabled={busy || !status?.configured || !status.owner} onClick={() => void connect()}>{status?.connection ? 'Change connected repositories' : 'Connect GitHub'}</Button>
      <Button variant="ghost" disabled={busy} icon={<ArrowClockwiseIcon size={15} />} onClick={() => void refresh()}>Refresh</Button>
      {status?.owner && status.connection && <Button variant="ghost" disabled={busy} onClick={() => setConfirmDisconnect(true)}>Disconnect</Button>}
    </div>
    {confirmDisconnect && <div className="github-integration__confirm"><p>Disconnect GitHub from this community? Published updates remain, but repository browsing and change importing will stop.</p><Button disabled={busy} onClick={async () => { setBusy(true); try { await githubApp({ action: 'disconnect', serverId }); setConfirmDisconnect(false); await refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not disconnect.'); } finally { setBusy(false); } }}>Disconnect this community</Button><Button variant="ghost" onClick={() => setConfirmDisconnect(false)}>Cancel</Button></div>}
    <p className="settings__hint">The owner connects repositories they administer on GitHub. Private content is available only to server managers and roles with “Read private repository content”. Published update cards show only the details their author chooses to share.</p>
    {repos.length > 0 && <><h4>Authorised repositories</h4><p className="settings__hint">These repositories are available in the update picker. Attach one to a repository space to browse its code.</p><div className="github-integration__repos">{repos.map((repo) => <div key={repo.github_id}><strong>{repo.private && <LockSimpleIcon size={13} />} {repo.full_name}</strong><div><select aria-label={`Space for ${repo.full_name}`} value={choices[repo.github_id] ?? ''} onChange={(event) => setChoices((current) => ({ ...current, [repo.github_id]: event.target.value }))}><option value="">Choose a repository space</option>{spaces.map((space) => <option key={space.id} value={space.id}>#{space.name}</option>)}</select><Button size="sm" disabled={busy || !choices[repo.github_id]} onClick={() => void link(repo)}>Link</Button></div></div>)}</div>{spaces.length === 0 && <p>Create a Repository space using the + beside a sidebar category, then attach a repository here.</p>}</>}
  </section>;
}
