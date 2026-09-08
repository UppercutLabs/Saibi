import { useEffect, useState } from 'react';
import { GithubLogoIcon, LockSimpleIcon } from '@phosphor-icons/react';
import { connectedRepositories, productChanges, type ConnectedGitHubRepository, type GitHubProductChange } from '../../adapters/github-app';
import type { PublishedGitHubChange } from '../../types/domain';
import './github-picker.css';

export function GitHubChangePicker({ serverId, value, onChange }: { serverId: string; value: PublishedGitHubChange[]; onChange: (changes: PublishedGitHubChange[]) => void }) {
  const [repos, setRepos] = useState<ConnectedGitHubRepository[]>([]);
  const [repoId, setRepoId] = useState('');
  const [kind, setKind] = useState<'releases' | 'pulls' | 'commits'>('releases');
  const [changes, setChanges] = useState<GitHubProductChange[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void connectedRepositories(serverId).then(({ repositories }) => { if (active) { setRepos(repositories); setRepoId(repositories[0] ? String(repositories[0].github_id) : ''); setBusy(false); } }).catch((cause) => { if (active) { setError(cause.message); setBusy(false); } });
    return () => { active = false; };
  }, [serverId, revision]);
  useEffect(() => {
    if (!repoId) return;
    let active = true;
    setBusy(true); setError(''); setChanges([]);
    void productChanges(serverId, Number(repoId), kind).then((result) => { if (active) setChanges(result.changes); }).catch((cause) => { if (active) setError(cause.message); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [repoId, kind, serverId, revision]);
  const toggle = (change: GitHubProductChange) => {
    const existing = value.some((item) => item.url === change.url);
    if (existing) onChange(value.filter((item) => item.url !== change.url));
    else if (value.length < 10) onChange([...value, { title: change.title, url: change.url, kind: change.kind, private: change.private }]);
  };
  return <section className="github-picker">
    <header><GithubLogoIcon size={17} /><strong>Ready to share</strong><small>{value.length}/10 selected</small><button type="button" onClick={() => setRevision((current) => current + 1)} disabled={busy}>Refresh</button></header>
    <p>Choose changes from this community’s GitHub connection. Add your story above, then review the cards before publishing.</p>
    {repos.length > 0 && <div className="github-picker__filters"><select aria-label="Connected repository" value={repoId} onChange={(event) => setRepoId(event.target.value)}>{repos.map((repo) => <option key={repo.github_id} value={repo.github_id}>{repo.full_name}{repo.private ? ' · private' : ''}</option>)}</select><select aria-label="Change type" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}><option value="releases">Releases</option><option value="pulls">Merged pull requests</option><option value="commits">Commits</option></select></div>}
    {error && <p role="alert">{error}</p>}
    {busy ? <p>Loading changes…</p> : !error && changes.length === 0 ? <p>{repos.length ? 'No recent changes of this type. Try another type or repository.' : 'Connect GitHub in server settings → Integrations to import changes.'}</p> : null}
    <div className="github-picker__list">{changes.map((change) => <label key={change.url}><input type="checkbox" checked={value.some((item) => item.url === change.url)} disabled={value.length >= 10 && !value.some((item) => item.url === change.url)} onChange={() => toggle(change)} /><span><strong>{change.title}</strong><small>{change.private && <LockSimpleIcon size={11} />} {change.kind} · {change.at ? new Date(change.at).toLocaleDateString() : change.repository}</small></span></label>)}</div>
    {value.length > 0 && <div className="github-picker__selected"><strong>Members will see these titles and links</strong>{value.map((change, index) => <label key={change.url}><span>{change.kind}{change.private ? ' · private source' : ''}</span><div><input aria-label={`Published title ${index + 1}`} maxLength={240} value={change.title} onChange={(event) => onChange(value.map((item) => item.url === change.url ? { ...item, title: event.target.value } : item))} /><button type="button" onClick={() => onChange(value.filter((item) => item.url !== change.url))}>Remove</button></div></label>)}</div>}
  </section>;
}
