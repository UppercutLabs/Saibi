import { useEffect, useState } from 'react';
import { GithubLogoIcon, LockSimpleIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { fetchRepository, parseRepoRef, repoToRow, searchRepositories, type GitHubRepo } from '../../adapters/github';
import { connectedRepositories, githubApp, type ConnectedGitHubRepository } from '../../adapters/github-app';
import { attachRepositoryToSpace, linkRepository } from '../../adapters/community-objects';
import { spaceById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { ID } from '../../types/domain';
import { Button, Modal } from '../ui/primitives';
import './repo.css';

export function LinkRepositoryModal({ spaceId, onClose }: { spaceId: ID; onClose: () => void }) {
  const { state, dispatch, reload } = useStore();
  const permissions = usePermissions(spaceId);
  const space = spaceById(spaceId);
  const serverId = space?.serverId;
  const [connected, setConnected] = useState<ConnectedGitHubRepository[]>([]);
  const [connectionError, setConnectionError] = useState('');
  const [term, setTerm] = useState('');
  const [found, setFound] = useState<GitHubRepo[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [linkingId, setLinkingId] = useState<number | null>(null);
  const canLink = permissions.can('repo.link');
  useEffect(() => {
    if (!serverId) return;
    let active = true;
    void connectedRepositories(serverId).then((result) => { if (active) setConnected(result.repositories); }).catch((cause) => { if (active) setConnectionError(cause.message); });
    return () => { active = false; };
  }, [serverId]);
  const openIntegration = () => {
    onClose();
    dispatch({ type: 'set-overlay', overlay: { kind: 'server-settings', tab: 'integrations' } });
  };
  const link = async (repo: ConnectedGitHubRepository | GitHubRepo) => {
    if (!space) return;
    const appRepo = 'github_id' in repo;
    if (!appRepo && repo.private) { openIntegration(); return; }
    setLinkingId(appRepo ? repo.github_id : repo.id); setError('');
    try {
      if (appRepo) await githubApp({ action: 'link', serverId, spaceId, githubId: repo.github_id });
      else {
        const saved = await linkRepository({ serverId: space.serverId, fields: repoToRow(repo), readmeExcerpt: '', linkedBy: state.currentMemberId });
        await attachRepositoryToSpace(spaceId, saved.id);
        dispatch({ type: 'upsert-repository', repository: saved });
      }
      reload(); onClose();
      dispatch({ type: 'push-toast', toast: { title: `${repo.full_name} linked`, tone: 'success' } });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not link repository.'); }
    finally { setLinkingId(null); }
  };
  const search = async () => {
    if (!term.trim()) return;
    setSearching(true); setError('');
    try { const ref = parseRepoRef(term.trim()); setFound(ref ? [await fetchRepository(ref.owner, ref.name)] : await searchRepositories(term.trim())); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not search GitHub.'); }
    finally { setSearching(false); }
  };
  return <Modal title="Link a repository" description="Choose a server-connected repository, or find a public one. Private source is limited to authorised server roles." onClose={onClose} width={620}>
    <div className="linkrepo">
      {!canLink && <p>You need the Link repositories permission.</p>}
      <section>
        <h3><GithubLogoIcon size={18} /> Connected to this server</h3>
        {connectionError && <p>{connectionError}</p>}
        {connected.map((repo) => <div className="linkrepo__row" key={repo.github_id}><strong>{repo.private && <LockSimpleIcon size={13} />} {repo.full_name}</strong><Button type="button" size="sm" disabled={!canLink || linkingId !== null} loading={linkingId === repo.github_id} onClick={() => void link(repo)}>Link</Button></div>)}
        <Button type="button" variant="ghost" onClick={openIntegration}>Manage server GitHub connection</Button>
      </section>
      <div className="linkrepo__search"><label className="field linkrepo__field"><span className="sr-only">Public repository name or URL</span><MagnifyingGlassIcon size={15} /><input className="field__input" value={term} autoFocus placeholder="Find a public repository: owner/name or URL" onChange={(event) => setTerm(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void search(); } }} /></label><Button type="button" loading={searching} disabled={!term.trim()} onClick={() => void search()}>Search</Button></div>
      {error && <p className="addserver__error" role="alert">{error}</p>}
      {found?.length === 0 && <p>No repositories matched. Try the full owner/name.</p>}
      <ul className="linkrepo__list">{found?.map((repo) => <li key={repo.id}><div className="linkrepo__row"><div className="linkrepo__text"><p className="linkrepo__name">{repo.full_name}</p><p className="linkrepo__desc">{repo.private ? 'Use the server connection for private access.' : repo.description}</p></div><Button type="button" size="sm" disabled={!canLink || linkingId !== null} loading={linkingId === repo.id} onClick={() => void link(repo)}>{repo.private ? 'Connect' : 'Link'}</Button></div></li>)}</ul>
    </div>
  </Modal>;
}
