import './github-change.css';
import { ArrowUpRightIcon, GitCommitIcon, GithubLogoIcon, GitPullRequestIcon, TagIcon } from '@phosphor-icons/react';
import { parseGitHubChangeUrl, type GitHubChangeRef } from '../../lib/githubChange';

const iconFor = (kind: GitHubChangeRef['kind']) => {
  if (kind === 'commit' || kind === 'compare') return <GitCommitIcon size={18} />;
  if (kind === 'pull request') return <GitPullRequestIcon size={18} />;
  if (kind === 'release') return <TagIcon size={18} />;
  return <GithubLogoIcon size={18} />;
};

export function GitHubChangeCard({ url, title }: { url: string; title?: string }) {
  const change = parseGitHubChangeUrl(url);
  if (!change) return null;

  return (
    <a className="github-change" href={url} target="_blank" rel="noreferrer noopener">
      <span className="github-change__icon">{iconFor(change.kind)}</span>
      <span className="github-change__content">
        <span className="github-change__repo"><GithubLogoIcon size={12} weight="fill" /> {change.owner} / <strong>{change.repository}</strong></span>
        <span className="github-change__title">{title || `${change.kind}${change.ref ? ` ${change.ref}` : ''}`}</span>
        <span className="github-change__meta"><b>{change.kind}</b>{change.ref && <code>{change.ref}</code>}</span>
      </span>
      <ArrowUpRightIcon className="github-change__open" size={15} />
    </a>
  );
}
