import { useState } from 'react';
import { BookOpenTextIcon } from '@phosphor-icons/react';

import { createKnowledgeArticle } from '../../adapters/community';
import { spaceById } from '../../data/servers';
import { activeSpaceId } from '../../state/selectors';
import { memberById } from '../../data/members';
import { usePermissions } from '../../hooks/usePermissions';
import { MarkdownBody } from '../../lib/markdown';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import { Chip, EmptyState, Button } from '../ui/primitives';
import './forum.css';

export function KnowledgeSpace() {
  const { state, dispatch } = useStore();
  const permissions = usePermissions();
  const canWrite = permissions.can('knowledge.promote');
  const current = spaceById(activeSpaceId(state));
  const articles = state.articles.filter((article) => article.serverId === state.activeServerId
    && (article.audience ?? 'community') === (current?.audience ?? 'community')
    && (!article.spaceId || article.spaceId === current?.id || Boolean(article.sourceQuestionId)));
  const [composing, setComposing] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const publish = async () => {
    if (!title.trim() || !body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const article = await createKnowledgeArticle({
        serverId: state.activeServerId,
        spaceId: current?.id,
        audience: current?.audience,
        title: title.trim(),
        body,
        summary: body.trim().split('\n').find((line) => line.trim())?.slice(0, 160) ?? '',
        promotedBy: state.currentMemberId,
      });
      dispatch({ type: 'add-article', article });
      setTitle('');
      setBody('');
      setComposing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish the article.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="knowledge">
      <p className="knowledge__intro">
        {current?.audience === 'team' ? 'Team notes. Only assigned staff with access to this space can read them.' : 'Useful answers and resources for your community.'}
      </p>

      {canWrite && (
        <div className="knowledge__compose">
          {composing ? (
            <>
              <input
                className="knowledge__titleinput"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Article title"
                disabled={busy}
              />
              <textarea
                className="knowledge__md"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="# Heading\n\nWrite markdown. This stays in this server."
                rows={12}
                disabled={busy}
              />
              {error && <p role="alert">{error}</p>}
              <div className="knowledge__actions">
                <Button variant="primary" disabled={busy || !title.trim() || !body.trim()} onClick={() => void publish()}>
                  Publish
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setComposing(false)}>
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setComposing(true)}>
              New markdown article
            </Button>
          )}
        </div>
      )}

      {articles.length === 0 && !composing ? (
        <EmptyState
          icon={<BookOpenTextIcon />}
          title="Nothing kept yet"
          body={
            canWrite
              ? 'Add a markdown article, or promote a solved answer from the help forum.'
              : 'When a question is solved, a moderator can keep the answer here. That is the only route in for members.'
          }
        />
      ) : (
        <ul>
          {articles.map((article) => (
            <li key={article.id} className="knowledge__article">
              <h3 className="knowledge__title">{article.title}</h3>
              <MarkdownBody source={article.body} />
              <div className="knowledge__meta">
                {article.tags.map((tag) => (
                  <Chip key={tag}>{tag}</Chip>
                ))}
                <span>
                  Added by {memberById(article.promotedById).displayName}, {formatRelative(article.promotedAt)}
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
