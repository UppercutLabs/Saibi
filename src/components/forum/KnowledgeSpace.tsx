import { BookOpenTextIcon } from '@phosphor-icons/react';

import { memberById } from '../../data/members';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import { CodeBlock } from '../repo/CodeBlock';
import { Chip, EmptyState } from '../ui/primitives';
import './forum.css';

/**
 * The knowledge base holds only answers a moderator chose to keep. Every entry
 * names the person who promoted it, because "who decided this is correct" is
 * the question a reader actually has.
 */
export function KnowledgeSpace() {
  const { state } = useStore();
  const articles = state.articles.filter((a) => a.serverId === state.activeServerId);

  return (
    <div className="knowledge">
      <p className="knowledge__intro">
        Answers that solved a real problem and that a moderator reviewed and kept. Nothing lands here
        automatically, and the support agent may only draw on what is here.
      </p>

      {articles.length === 0 ? (
        <EmptyState
          icon={<BookOpenTextIcon />}
          title="Nothing kept yet"
          body="When a question is solved, a moderator can promote the answer that fixed it. That is the only route in."
        />
      ) : (
        <ul>
          {articles.map((article) => (
            <li key={article.id} className="knowledge__article">
              <h3 className="knowledge__title">{article.title}</h3>
              <p className="knowledge__summary">{article.summary}</p>
              {article.code && <CodeBlock attachment={article.code} />}
              <div className="knowledge__meta">
                {article.tags.map((tag) => (
                  <Chip key={tag}>{tag}</Chip>
                ))}
                <span>
                  Promoted by {memberById(article.promotedById).displayName},{' '}
                  {formatRelative(article.promotedAt)}
                </span>
                {article.sourceQuestionId && <Chip tone="accent">From a solved question</Chip>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
