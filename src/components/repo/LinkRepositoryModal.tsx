import { useEffect, useMemo, useState } from 'react';
import {
  ArrowClockwiseIcon,
  GithubLogoIcon,
  LockSimpleIcon,
  MagnifyingGlassIcon,
  StarIcon,
} from '@phosphor-icons/react';

import {
  GitHubError,
  fetchReadme,
  fetchRepository,
  listMyRepositories,
  parseRepoRef,
  repoToRow,
  searchRepositories,
  type GitHubRepo,
} from '../../adapters/github';
import { attachRepositoryToSpace, linkRepository } from '../../adapters/community-objects';
import { setSpacePrivate } from '../../adapters/shell';
import { PRIVATE_REPO_SCOPES, useAuth } from '../../auth/AuthContext';
import { spaceById } from '../../data/servers';
import { rolesForServer } from '../../state/selectors';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { ID } from '../../types/domain';
import { Button, EmptyState, Modal, Skeleton } from '../ui/primitives';
import './repo.css';

/** How much of a readme is worth storing as the card's excerpt. */
const README_EXCERPT_CHARS = 600;

/**
 * Linking a repository to a space.
 *
 * Two ways in, because the two cases are genuinely different: picking from your
 * own repositories, which needs the GitHub token the OAuth session already
 * produced, and pasting an `owner/name` or a URL for a repository that is not
 * yours, which needs nothing at all if it is public.
 */
export function LinkRepositoryModal({ spaceId, onClose }: { spaceId: ID; onClose: () => void }) {
  const { state, dispatch, reload } = useStore();
  const { githubConnected, signInWithGitHub } = useAuth();
  const permissions = usePermissions(spaceId);

  const space = spaceById(spaceId);
  const [mine, setMine] = useState<GitHubRepo[] | null>(null);
  const [loadingMine, setLoadingMine] = useState(false);
  const [term, setTerm] = useState('');
  const [found, setFound] = useState<GitHubRepo[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsConnect, setNeedsConnect] = useState(false);
  const [linkingId, setLinkingId] = useState<number | null>(null);
  const [makePrivate, setMakePrivate] = useState(true);

  // Denying @everyone and keeping every other role is the explainable default:
  // anybody the server has given a role to keeps the space, plain members do
  // not. The role editor is where this gets refined.
  const serverRoles = rolesForServer(space?.serverId ?? '');
  const keepAccess = serverRoles.filter((role) => !role.isDefault).map((role) => role.id);

  const canLink = permissions.can('repo.link');

  useEffect(() => {
    if (!githubConnected) return;
    setLoadingMine(true);
    listMyRepositories()
      .then(setMine)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'Could not read your repositories.');
        setNeedsConnect(cause instanceof GitHubError && cause.needsAuth);
      })
      .finally(() => setLoadingMine(false));
  }, [githubConnected]);

  /**
   * Typing filters your own repositories locally — no request, no rate limit.
   * The explicit search below is what reaches GitHub, and only when asked.
   */
  const filtered = useMemo(() => {
    if (!mine) return [];
    const needle = term.trim().toLowerCase();
    if (!needle) return mine.slice(0, 40);
    return mine
      .filter((repo) => repo.full_name.toLowerCase().includes(needle))
      .slice(0, 40);
  }, [mine, term]);

  const runSearch = async () => {
    const trimmed = term.trim();
    if (!trimmed) return;
    setSearching(true);
    setError(null);
    setNeedsConnect(false);
    try {
      // A pasted `owner/name` or URL is a direct lookup, not a search: it
      // resolves the exact repository even when it would rank nowhere.
      const ref = parseRepoRef(trimmed);
      setFound(ref ? [await fetchRepository(ref.owner, ref.name)] : await searchRepositories(trimmed));
    } catch (cause) {
      setFound([]);
      setError(cause instanceof Error ? cause.message : 'GitHub could not be reached.');
      setNeedsConnect(cause instanceof GitHubError && cause.needsAuth);
    } finally {
      setSearching(false);
    }
  };

  const link = async (repo: GitHubRepo) => {
    if (!space) return;
    setLinkingId(repo.id);
    setError(null);
    try {
      // The readme is a nicety, not a requirement: a repository with none still
      // links, it just has an empty excerpt on the card.
      const readme = await fetchReadme(repo.owner.login, repo.name).catch(() => '');
      const repository = await linkRepository({
        serverId: space.serverId,
        fields: repoToRow(repo),
        readmeExcerpt: readme.slice(0, README_EXCERPT_CHARS),
        linkedBy: state.currentMemberId,
      });
      await attachRepositoryToSpace(space.id, repository.id);

      // A private repository in a space everybody can read is a mismatch
      // waiting to happen: the code stays behind GitHub's wall, but the
      // discussion about it would not. The space follows the repository by
      // default, and the header says so. It can be opened up again from the
      // role editor.
      let madePrivate = false;
      if (repo.private && makePrivate) {
        try {
          await setSpacePrivate(space.id, keepAccess);
          madePrivate = true;
        } catch (cause) {
          dispatch({
            type: 'push-toast',
            toast: {
              title: 'Linked, but the space is still open',
              detail:
                cause instanceof Error
                  ? cause.message
                  : 'Making a space private needs the Manage spaces permission.',
              tone: 'warning',
            },
          });
        }
      }

      dispatch({ type: 'upsert-repository', repository });
      dispatch({
        type: 'push-toast',
        toast: {
          title: `${repo.full_name} linked to #${space.name}`,
          detail: madePrivate
            ? `#${space.name} is now private, because the repository is.`
            : repo.private
              ? 'Private: only members who can already see it on GitHub will load the code.'
              : undefined,
          tone: 'success',
        },
      });
      onClose();
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not link that repository.');
      setLinkingId(null);
    }
  };

  const results = found ?? filtered;

  return (
    <Modal
      title="Link a repository"
      description={
        space
          ? `Pick the GitHub repository #${space.name} is about. Everyone in the server sees the card; only people GitHub already lets in can read a private one.`
          : undefined
      }
      onClose={onClose}
      width={620}
    >
      <div className="linkrepo">
        {!canLink && (
          <p className="addserver__warning">
            Linking a repository needs the Link repositories permission. You can look, but the
            database will refuse the write.
          </p>
        )}

        <div className="linkrepo__search">
          <label className="field linkrepo__field">
            <span className="sr-only">Repository name or URL</span>
            <MagnifyingGlassIcon size={15} />
            <input
              className="field__input"
              value={term}
              autoFocus
              placeholder="owner/name, a GitHub URL, or a word to search for"
              onChange={(event) => {
                setTerm(event.target.value);
                setFound(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void runSearch();
                }
              }}
            />
          </label>
          <Button type="button" loading={searching} disabled={!term.trim()} onClick={() => void runSearch()}>
            Search GitHub
          </Button>
        </div>

        {!githubConnected && (
          <p className="linkrepo__connect">
            <GithubLogoIcon size={15} weight="fill" />
            <span>
              Public repositories work without connecting. Connect GitHub to list your own and to
              reach private ones.
            </span>
            <Button
              type="button"
              size="sm"
              onClick={() => void signInWithGitHub(PRIVATE_REPO_SCOPES)}
            >
              Connect GitHub
            </Button>
          </p>
        )}

        {error && (
          <p className="addserver__error">
            {error}
            {needsConnect && (
              <>
                {' '}
                <button
                  type="button"
                  className="linkrepo__inline"
                  onClick={() => void signInWithGitHub(PRIVATE_REPO_SCOPES)}
                >
                  {githubConnected ? 'Reconnect with private access' : 'Connect GitHub'}
                </button>
              </>
            )}
          </p>
        )}

        {results.some((repo) => repo.private) && (
          <label className="linkrepo__private-opt">
            <input
              type="checkbox"
              checked={makePrivate}
              onChange={(event) => setMakePrivate(event.target.checked)}
            />
            <span>
              <strong>Make the space private if the repository is.</strong> A private repository
              discussed in a space everybody can read is a mismatch: the code stays behind GitHub's
              wall but the conversation about it would not. Access is kept for every role except the
              default one, and can be changed per role afterwards.
            </span>
          </label>
        )}

        {loadingMine && !found && <Skeleton lines={5} />}

        {!loadingMine && results.length === 0 && (
          <EmptyState
            icon={<GithubLogoIcon />}
            title={found ? 'Nothing matched' : 'No repositories to show'}
            body={
              found
                ? 'Try the full owner/name, or paste the repository URL.'
                : githubConnected
                  ? 'Your account has no repositories GitHub will show us.'
                  : 'Search for a public repository, or connect GitHub to list your own.'
            }
          />
        )}

        <ul className="linkrepo__list">
          {results.map((repo) => (
            <li key={repo.id}>
              <div className="linkrepo__row">
                <div className="linkrepo__text">
                  <p className="linkrepo__name">
                    <span className="linkrepo__owner">{repo.owner.login}/</span>
                    {repo.name}
                    {repo.private && (
                      <span className="linkrepo__private" title="Private repository">
                        <LockSimpleIcon size={11} weight="fill" /> private
                      </span>
                    )}
                  </p>
                  <p className="linkrepo__desc">{repo.description ?? 'No description.'}</p>
                  <p className="linkrepo__meta">
                    {repo.language && <span>{repo.language}</span>}
                    <span>
                      <StarIcon size={11} weight="fill" /> {repo.stargazers_count.toLocaleString('en-GB')}
                    </span>
                    {repo.pushed_at && (
                      <span>pushed {new Date(repo.pushed_at).toLocaleDateString('en-GB')}</span>
                    )}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={!canLink || linkingId !== null}
                  loading={linkingId === repo.id}
                  icon={<ArrowClockwiseIcon size={13} />}
                  onClick={() => void link(repo)}
                >
                  Link
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
