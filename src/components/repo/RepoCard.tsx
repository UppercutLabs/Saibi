import { GitForkIcon, LockSimpleIcon, StarIcon, WarningCircleIcon } from '@phosphor-icons/react';

import { memberById } from '../../data/members';
import { spaces } from '../../data/servers';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import type { Repository } from '../../types/domain';
import { useContextMenu } from '../menu/ContextMenu';
import { repositoryMenu } from '../menu/menus';
import { Chip } from '../ui/primitives';
import './repo.css';

/**
 * A repository card.
 *
 * The same component renders a repository wherever it is attached: inside a
 * message, on a profile, in an event, in a project, or as the header of a
 * repository space. That is deliberate, because the canvas has not settled
 * whether a repository is a space or an attachable object, and a reusable card
 * makes either answer cheap.
 */
export function RepoCard({
  repository,
  compact = false,
  onOpenIssues,
}: {
  repository: Repository;
  compact?: boolean;
  onOpenIssues?: () => void;
}) {
  const { state, dispatch } = useStore();
  const { handler } = useContextMenu();

  const spaceId = spaces.find(
    (s) => s.repositoryId === repository.id && s.serverId === state.activeServerId,
  )?.id;

  const open = () => {
    if (spaceId) dispatch({ type: 'select-space', spaceId });
  };

  return (
    <article
      className="repocard"
      data-compact={compact || undefined}
      onContextMenu={handler(() =>
        repositoryMenu(repository, dispatch, {
          spaceId,
          onViewIssues: () => (onOpenIssues ? onOpenIssues() : open()),
        }),
      )}
    >
      <header className="repocard__head">
        <button type="button" className="repocard__name" onClick={open} disabled={!spaceId}>
          <span className="repocard__owner">{repository.owner}/</span>
          {repository.name}
        </button>
        {repository.visibility === 'private' && (
          <span className="repocard__private" title="Private on GitHub">
            <LockSimpleIcon size={11} weight="fill" /> private
          </span>
        )}
        <span className="repocard__lang">
          <span
            className="repocard__langdot"
            style={{ background: repository.languageColor }}
            aria-hidden="true"
          />
          {repository.language}
        </span>
      </header>

      <p className="repocard__description">{repository.description}</p>

      {!compact && repository.topics.length > 0 && (
        <ul className="repocard__topics">
          {repository.topics.map((topic) => (
            <li key={topic}>
              <Chip>{topic}</Chip>
            </li>
          ))}
        </ul>
      )}

      <dl className="repocard__stats">
        <div>
          <dt>
            <StarIcon size={13} weight="fill" />
            <span className="sr-only">Stars</span>
          </dt>
          <dd>{repository.stars.toLocaleString('en-GB')}</dd>
        </div>
        <div>
          <dt>
            <GitForkIcon size={13} />
            <span className="sr-only">Forks</span>
          </dt>
          <dd>{repository.forks.toLocaleString('en-GB')}</dd>
        </div>
        <div>
          <dt>
            <WarningCircleIcon size={13} />
            <span className="sr-only">Open issues</span>
          </dt>
          <dd>{repository.openIssues}</dd>
        </div>
      </dl>

      {/* The head commit is read from GitHub when a repository space opens, so
        * it is absent until that lands — and its author is usually a GitHub
        * account with no Saibi member behind it. */}
      {!compact && repository.lastCommit.sha && (
        <footer className="repocard__commit">
          {repository.lastCommit.url ? (
            <a href={repository.lastCommit.url} target="_blank" rel="noreferrer noopener">
              <code>{repository.lastCommit.sha}</code>
            </a>
          ) : (
            <code>{repository.lastCommit.sha}</code>
          )}
          <span className="repocard__commit-msg">{repository.lastCommit.message}</span>
          <span className="repocard__commit-meta">
            {repository.lastCommit.authorId
              ? memberById(repository.lastCommit.authorId).displayName
              : (repository.lastCommit.authorLogin ?? 'unknown')}
            , {formatRelative(repository.lastCommit.at)}
          </span>
        </footer>
      )}
    </article>
  );
}
