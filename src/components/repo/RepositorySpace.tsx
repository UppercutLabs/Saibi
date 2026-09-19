import { connectedRepositoryContent } from '../../adapters/github-app';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwiseIcon,
  ArrowSquareOutIcon,
  ChatTeardropTextIcon,
  FileCodeIcon,
  GitPullRequestIcon,
  LinkSimpleIcon,
  LockSimpleIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';

import {
  GitHubError,
  fetchFiles,
  fetchIssues,
  fetchLastCommit,
  fetchPullRequests,
  fetchReadme,
  fetchRepository,
  repoToRow,
} from '../../adapters/github';
import { attachRepositoryToSpace, syncRepository } from '../../adapters/community-objects';
import { PRIVATE_REPO_SCOPES, useAuth } from '../../auth/AuthContext';
import { memberById } from '../../data/members';
import { repositoryById } from '../../data/repositories';
import { usePermissions } from '../../hooks/usePermissions';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import type { CodeAttachment, Repository, Space } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, EmptyState, Skeleton, Tabs } from '../ui/primitives';
import { CodeBlock } from './CodeBlock';
import { RepoCard } from './RepoCard';
import './repo.css';

type Tab = 'code' | 'issues' | 'pulls';

/** What GitHub returned for this repository in this session. */
interface Live {
  issues: Repository['issues'];
  pulls: Repository['pullRequests'];
  files: CodeAttachment[];
  readme: string;
  lastCommit: Repository['lastCommit'] | null;
}

/**
 * A repository space leads with the repository, not with a generic dashboard.
 *
 * The row in the database holds what a community needs to *talk* about a
 * repository — name, description, language, counts. Everything that changes by
 * the hour is read straight from GitHub when the space is opened, using the
 * member's own token when they have one and anonymously when they do not, and
 * is never written back except when somebody presses Sync.
 */
export function RepositorySpace({ space }: { space: Space }) {
  const { dispatch, reload } = useStore();
  const { signInWithGitHub } = useAuth();
  const permissions = usePermissions(space.id);

  const [appLoaded, setAppLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>('code');
  const [file, setFile] = useState(0);
  const [live, setLive] = useState<Live | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<GitHubError | Error | null>(null);
  const [syncing, setSyncing] = useState(false);

  const repository = space.repositoryId ? repositoryById(space.repositoryId) : undefined;
  const owner = repository?.owner;
  const name = repository?.name;
  const branch = repository?.defaultBranch ?? 'main';

  const load = useCallback(async () => {
    if (!owner || !name) return;
    setLoading(true);
    setError(null);
    setAppLoaded(false);
    try {
      if (repository?.githubId) {
        try {
          const result = await connectedRepositoryContent(space.serverId, space.id, repository.githubId);
          setLive(result); setAppLoaded(true); setFile(0); return;
        } catch (cause) {
          if (repository.visibility === 'private') throw cause;
          // Public repositories remain accessible without an installation.
        }
      }
      await fetchRepository(owner, name);
      // Issues, pulls, the head commit, the readme and a handful of files, in
      // parallel. Any one of them failing on its own leaves the rest readable.
      const [issues, pulls, lastCommit, readme, files] = await Promise.all([
        fetchIssues(owner, name).catch(() => []),
        fetchPullRequests(owner, name).catch(() => []),
        fetchLastCommit(owner, name).catch(() => null),
        fetchReadme(owner, name).catch(() => ''),
        fetchFiles(owner, name, branch).catch(() => []),
      ]);
      setLive({ issues, pulls, lastCommit, readme, files });
      setFile(0);
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error('GitHub could not be reached.'));
    } finally {
      setLoading(false);
    }
  }, [owner, name, branch, repository, space.id, space.serverId]);

  useEffect(() => {
    setLive(null);
    void load();
  }, [load]);

  if (!repository) {
    const canLink = permissions.can('repo.link');
    return (
      <EmptyState
        icon={<FileCodeIcon />}
        title="No repository linked"
        body={
          canLink
            ? 'This space is repository-backed. Link the GitHub repository it is about and its code, issues and pull requests appear here.'
            : 'This space is repository-backed but nothing is linked to it yet. Linking one needs the Link repositories permission.'
        }
        action={
          canLink ? (
            <Button
              type="button"
              variant="primary"
              icon={<LinkSimpleIcon size={13} />}
              onClick={() =>
                dispatch({
                  type: 'set-overlay',
                  overlay: { kind: 'link-repository', spaceId: space.id },
                })
              }
            >
              Link a repository
            </Button>
          ) : undefined
        }
      />
    );
  }

  const discussLine = (line: number, text: string) =>
    dispatch({
      type: 'push-toast',
      toast: {
        title: `Discussion started on line ${line}`,
        detail: text.trim().slice(0, 72),
        tone: 'success',
      },
    });

  const createIssue = (attachment: CodeAttachment) =>
    dispatch({
      type: 'push-toast',
      toast: {
        title: 'Draft issue created',
        detail: `From ${attachment.filename}. Opening it on GitHub needs a write token, which this client never holds.`,
        tone: 'info',
      },
    });

  /** Writes the current GitHub counts back onto the row everybody else reads. */
  const sync = async () => {
    if (!owner || !name) return;
    setSyncing(true);
    try {
      if (repository.visibility === 'private') { await load(); return; }
      const fresh = await fetchRepository(owner, name);
      const readme = await fetchReadme(owner, name).catch(() => '');
      const updated = await syncRepository(repository.id, repoToRow(fresh), readme.slice(0, 600));
      dispatch({ type: 'upsert-repository', repository: updated });
      dispatch({
        type: 'push-toast',
        toast: { title: `${owner}/${name} synced`, tone: 'success' },
      });
      await load();
      reload();
    } catch (cause) {
      dispatch({
        type: 'push-toast',
        toast: {
          title: 'Sync failed',
          detail: cause instanceof Error ? cause.message : undefined,
          tone: 'warning',
        },
      });
    } finally {
      setSyncing(false);
    }
  };

  const unlink = async () => {
    try {
      await attachRepositoryToSpace(space.id, null);
      dispatch({
        type: 'push-toast',
        toast: { title: `${repository.name} detached from this space`, tone: 'info' },
      });
      reload();
    } catch (cause) {
      dispatch({
        type: 'push-toast',
        toast: {
          title: 'Could not detach',
          detail: cause instanceof Error ? cause.message : undefined,
          tone: 'warning',
        },
      });
    }
  };

  const issues = live?.issues ?? [];
  const pulls = live?.pulls ?? [];
  const files = live?.files ?? [];
  const readme = live?.readme || (repository.visibility === 'private' ? '' : repository.readmeExcerpt);
  const needsConnect = error instanceof GitHubError && error.needsAuth;

  return (
    <div className="repospace">
      <div className="repospace__lead">
        <RepoCard
          repository={{ ...repository, lastCommit: live?.lastCommit ?? repository.lastCommit }}
          onOpenIssues={() => setTab('issues')}
        />
        <div className="repospace__readme">
          <div className="repospace__readme-head">
            <h3>Readme</h3>
            <div className="repospace__actions">
              {repository.htmlUrl && (
                <a
                  className="repospace__external"
                  href={repository.htmlUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <ArrowSquareOutIcon size={13} />
                  Open on GitHub
                </a>
              )}
              {permissions.can('repo.link') && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    loading={syncing}
                    icon={<ArrowClockwiseIcon size={13} />}
                    onClick={() => void sync()}
                  >
                    Sync
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => void unlink()}>
                    Detach
                  </Button>
                </>
              )}
            </div>
          </div>
          {repository.syncedAt && (
            <p className="repospace__synced">
              Counts last synced {formatRelative(repository.syncedAt)}. Issues, pull requests and
              files below are read live.
            </p>
          )}
          <p>{readme ? readme.slice(0, 600) : 'This repository has no readme.'}</p>
        </div>
      </div>

      {error && repository.visibility === 'private' && <p className="repospace__error"><button type="button" className="linkrepo__inline" onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'server-settings', tab: 'integrations' } })}>Open server GitHub integration</button></p>}
      {error && (
        <p className="repospace__error">
          {error.message}
          {needsConnect && repository.visibility !== 'private' && (
            <>
              {' '}
              <button
                type="button"
                className="linkrepo__inline"
                onClick={() => void signInWithGitHub(PRIVATE_REPO_SCOPES)}
              >
                Connect GitHub
              </button>
            </>
          )}
        </p>
      )}

      {repository.visibility === 'private' && !appLoaded && !loading && (
        <p className="repospace__error"><LockSimpleIcon size={13}/> Private repository access comes from this community’s GitHub App installation.
          {permissions.can('repo.link') ? <button type="button" className="linkrepo__inline" onClick={()=>dispatch({type:'set-overlay',overlay:{kind:'server-settings',tab:'integrations'}})}>Manage GitHub installation</button> : ' Ask the team to check the installation and your access to this space.'}
        </p>
      )}

      <Tabs
        label="Repository views"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'code', label: 'Code', count: files.length },
          { id: 'issues', label: 'Issues', count: issues.length || repository.openIssues },
          { id: 'pulls', label: 'Pull requests', count: pulls.length || repository.openPullRequests },
        ]}
      />

      <div className="repospace__panel" id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {loading && <Skeleton lines={6} />}

        {!loading && tab === 'code' &&
          (files.length === 0 ? (
            <EmptyState
              icon={<FileCodeIcon />}
              title="No files mirrored"
              body="Source files are read from the default branch when the space opens. Nothing small enough to render came back — or GitHub refused the read."
            />
          ) : (
            <div className="repospace__code">
              <nav className="repospace__files" aria-label="Files">
                {files.map((entry, index) => (
                  <button
                    key={entry.filename}
                    type="button"
                    data-active={index === file || undefined}
                    onClick={() => setFile(index)}
                  >
                    <FileCodeIcon size={14} />
                    {entry.filename}
                  </button>
                ))}
              </nav>
              <CodeBlock
                attachment={files[Math.min(file, files.length - 1)]}
                density="full"
                onDiscussLine={discussLine}
                onCreateIssue={createIssue}
              />
            </div>
          ))}

        {!loading && tab === 'issues' && (
          <ul className="repolist">
            {issues.map((issue) => (
              <li key={issue.id} className="repolist__row">
                <WarningCircleIcon
                  size={16}
                  className={issue.state === 'open' ? 'repolist__open' : 'repolist__closed'}
                  weight={issue.state === 'open' ? 'regular' : 'fill'}
                />
                <div className="repolist__text">
                  <p className="repolist__title">
                    {issue.url ? (
                      <a href={issue.url} target="_blank" rel="noreferrer noopener">
                        {issue.title}
                      </a>
                    ) : (
                      issue.title
                    )}
                  </p>
                  <p className="repolist__meta">
                    #{issue.number} opened {formatRelative(issue.openedAt)} by{' '}
                    {authorName(issue.authorId, issue.authorLogin)}
                  </p>
                </div>
                <ul className="repolist__labels">
                  {issue.labels.map((label) => (
                    <li
                      key={label.name}
                      className="repolist__label"
                      style={{ '--label-color': label.color } as React.CSSProperties}
                    >
                      {label.name}
                    </li>
                  ))}
                </ul>
                <span className="repolist__comments">
                  <ChatTeardropTextIcon size={13} />
                  {issue.comments}
                </span>
              </li>
            ))}
            {issues.length === 0 && (
              <EmptyState title="No open issues" body="Nothing is open on GitHub right now." />
            )}
          </ul>
        )}

        {!loading && tab === 'pulls' && (
          <ul className="repolist">
            {pulls.map((pull) => (
              <li key={pull.id} className="repolist__row">
                <GitPullRequestIcon size={16} className={`repolist__${pull.state}`} />
                <div className="repolist__text">
                  <p className="repolist__title">
                    {pull.url ? (
                      <a href={pull.url} target="_blank" rel="noreferrer noopener">
                        {pull.title}
                      </a>
                    ) : (
                      pull.title
                    )}
                  </p>
                  <p className="repolist__meta">
                    #{pull.number} by {authorName(pull.authorId, pull.authorLogin)},{' '}
                    {formatRelative(pull.openedAt)}
                  </p>
                </div>
                <Chip tone={pull.state === 'merged' ? 'accent' : pull.state === 'draft' ? 'neutral' : 'positive'}>
                  {pull.state}
                </Chip>
                <ul className="repolist__reviewers">
                  {/* A reviewer with a Saibi account gets their avatar; a GitHub
                    * account we know nothing about gets their login. */}
                  {pull.reviewers.map((id) => (
                    <li key={id} title={`${memberById(id).displayName} is reviewing`}>
                      <Avatar member={memberById(id)} size={20} presence={false} />
                    </li>
                  ))}
                  {(pull.reviewerLogins ?? []).map((login) => (
                    <li key={login} className="repolist__login" title={`${login} is reviewing`}>
                      @{login}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            {pulls.length === 0 && (
              <EmptyState title="No open pull requests" body="Nothing is waiting for review right now." />
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

/** A Saibi member if we have one, otherwise the GitHub login, otherwise nobody. */
function authorName(authorId: string, login?: string): string {
  if (authorId) return memberById(authorId).displayName;
  return login ? `@${login}` : 'someone';
}
