import { useState } from 'react';
import {
  ChatTeardropTextIcon,
  FileCodeIcon,
  GitPullRequestIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';

import { memberById } from '../../data/members';
import { repositoryById } from '../../data/repositories';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import type { CodeAttachment, Space } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Chip, EmptyState, Tabs } from '../ui/primitives';
import { CodeBlock } from './CodeBlock';
import { RepoCard } from './RepoCard';
import './repo.css';

type Tab = 'code' | 'issues' | 'pulls';

/**
 * A repository space leads with the repository, not with a generic dashboard.
 * Code, issues and pull requests each get their own view, and every code block
 * carries the same line-level actions as one pasted into chat.
 */
export function RepositorySpace({ space }: { space: Space }) {
  const { dispatch } = useStore();
  const [tab, setTab] = useState<Tab>('code');
  const [file, setFile] = useState(0);

  const repository = space.repositoryId ? repositoryById(space.repositoryId) : undefined;

  if (!repository) {
    return (
      <EmptyState
        icon={<FileCodeIcon />}
        title="No repository attached"
        body="This space is repository-backed but nothing is linked to it yet."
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
        detail: `From ${attachment.filename}. Writing to GitHub needs a server-side token exchange, which the browser deliberately does not have.`,
        tone: 'info',
      },
    });

  return (
    <div className="repospace">
      <div className="repospace__lead">
        <RepoCard repository={repository} onOpenIssues={() => setTab('issues')} />
        <div className="repospace__readme">
          <h3>Readme</h3>
          <p>{repository.readmeExcerpt}</p>
        </div>
      </div>

      <Tabs
        label="Repository views"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'code', label: 'Code', count: repository.files.length },
          { id: 'issues', label: 'Issues', count: repository.openIssues },
          { id: 'pulls', label: 'Pull requests', count: repository.openPullRequests },
        ]}
      />

      <div className="repospace__panel" id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'code' &&
          (repository.files.length === 0 ? (
            <EmptyState
              icon={<FileCodeIcon />}
              title="No files mirrored yet"
              body="File contents come from the repository adapter, which is mocked in this prototype. Only a couple of files are mirrored."
            />
          ) : (
            <div className="repospace__code">
              <nav className="repospace__files" aria-label="Files">
                {repository.files.map((entry, index) => (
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
                attachment={repository.files[file]}
                density="full"
                onDiscussLine={discussLine}
                onCreateIssue={createIssue}
              />
            </div>
          ))}

        {tab === 'issues' && (
          <ul className="repolist">
            {repository.issues.map((issue) => (
              <li key={issue.id} className="repolist__row">
                <WarningCircleIcon
                  size={16}
                  className={issue.state === 'open' ? 'repolist__open' : 'repolist__closed'}
                  weight={issue.state === 'open' ? 'regular' : 'fill'}
                />
                <div className="repolist__text">
                  <p className="repolist__title">{issue.title}</p>
                  <p className="repolist__meta">
                    #{issue.number} opened {formatRelative(issue.openedAt)} by{' '}
                    {memberById(issue.authorId).displayName}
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
            {repository.issues.length === 0 && (
              <EmptyState title="No issues mirrored" body="Issue data comes from the mocked repository adapter." />
            )}
          </ul>
        )}

        {tab === 'pulls' && (
          <ul className="repolist">
            {repository.pullRequests.map((pull) => (
              <li key={pull.id} className="repolist__row">
                <GitPullRequestIcon size={16} className={`repolist__${pull.state}`} />
                <div className="repolist__text">
                  <p className="repolist__title">{pull.title}</p>
                  <p className="repolist__meta">
                    #{pull.number} by {memberById(pull.authorId).displayName},{' '}
                    {formatRelative(pull.openedAt)} · {pull.filesChanged} files
                    <span className="repolist__add"> +{pull.additions}</span>
                    <span className="repolist__del"> -{pull.deletions}</span>
                  </p>
                </div>
                <Chip tone={pull.state === 'merged' ? 'accent' : pull.state === 'draft' ? 'neutral' : 'positive'}>
                  {pull.state}
                </Chip>
                <ul className="repolist__reviewers">
                  {pull.reviewers.map((id) => (
                    <li key={id} title={`${memberById(id).displayName} is reviewing`}>
                      <Avatar member={memberById(id)} size={20} presence={false} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            {repository.pullRequests.length === 0 && (
              <EmptyState title="No open pull requests" body="Nothing is waiting for review right now." />
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
