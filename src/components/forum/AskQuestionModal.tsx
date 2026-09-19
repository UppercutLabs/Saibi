import { useState } from 'react';

import { askAgentForAnswer } from '../../adapters/agent';
import { askQuestion } from '../../adapters/support';
import { serverById, spaceById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { ID } from '../../types/domain';
import { Button, Modal } from '../ui/primitives';

/** How much reputation the asker puts up for whoever solves it. */
const POOLS = [0, 20, 40, 60, 100];

/**
 * Asking a question.
 *
 * The pool is chosen here rather than fixed, because it is the asker's own
 * reputation-shaped promise: it is what gets split between whoever fixes the
 * problem, and setting it up front is what makes accepting a real decision
 * later rather than an afterthought.
 */
export function AskQuestionModal({ spaceId, onClose }: { spaceId: ID; onClose: () => void }) {
  const { state, dispatch, reload } = useStore();
  const permissions = usePermissions(spaceId);
  const space = spaceById(spaceId);
  const server = serverById(state.activeServerId);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [pool, setPool] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maySend = permissions.can('message.send');

  const submit = async () => {
    if (!title.trim() || !space) return;
    setBusy(true);
    setError(null);
    try {
      const question = await askQuestion({
        spaceId,
        serverId: space.serverId,
        authorId: state.currentMemberId,
        title: title.trim(),
        body: body.trim(),
        tags: tags
          .split(',')
          .map((tag) => tag.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 5),
        reputationPool: pool,
      });
      onClose();
      reload();

      // A server that set its agent to answer every question gets that here.
      // It is not awaited: the question is already posted, and a slow or
      // rate-limited agent should not hold the modal open. The run is still
      // permission-checked and counted server-side, so firing it from the
      // client buys nobody anything they did not already have.
      const agent = state.agents[space.serverId];
      if (agent?.enabled && agent.answerMode === 'automatic') {
        void askAgentForAnswer({ serverId: space.serverId, questionId: question.id })
          .then((result) => {
            if (result.answered) reload();
          })
          .catch(() => {
            // Declining, or being over the hourly limit, is not the asker's
            // problem: the thread is open and people can answer it.
          });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not post the question.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Ask a question"
      description={`Ask for help or share feedback in #${space?.name ?? 'the forum'}. Give people enough context to respond.`}
      onClose={onClose}
      width={620}
    >
      <form
        className="addserver__form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="field">
          <span className="field__label">What went wrong?</span>
          <input
            className="field__input"
            value={title}
            autoFocus
            maxLength={140}
            placeholder="Streaming responses stall after roughly forty chunks"
            onChange={(event) => setTitle(event.target.value)}
          />
          <span className="field__hint">
            One specific symptom reads better than a category. This is what the agent searches on.
          </span>
        </label>

        <label className="field">
          <span className="field__label">Detail</span>
          <textarea
            className="thread__answerinput"
            rows={6}
            value={body}
            placeholder="What you expected, what happened, and what you have already tried."
            onChange={(event) => setBody(event.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">Tags</span>
          <input
            className="field__input"
            value={tags}
            placeholder="streaming, runtime, sdk"
            onChange={(event) => setTags(event.target.value)}
          />
          <span className="field__hint">Up to five, comma separated.</span>
        </label>

        <details><summary>Optional: recognise helpful answers with reputation</summary>
        <div className="field">
          <span className="field__label">
            {server.terminology.reputation} pool
          </span>
          <div className="invites__pills">
            {POOLS.map((option) => (
              <button
                key={option}
                type="button"
                data-active={pool === option || undefined}
                onClick={() => setPool(option)}
              >
                {option}
              </button>
            ))}
          </div>
          <span className="field__hint">
            Split between the answers you accept. You can share it across several people, and
            correcting the agent earns a separate bonus on top.
          </span>
        </div>
        </details>

        {!maySend && (
          <p className="addserver__warning">
            Posting here needs the Send messages permission, which this space does not currently
            grant you.
          </p>
        )}
        {error && <p className="addserver__error">{error}</p>}

        <div className="addserver__actions">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              dispatch({ type: 'set-overlay', overlay: null });
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            disabled={!title.trim() || !maySend || busy}
          >
            Post question
          </Button>
        </div>
      </form>
    </Modal>
  );
}
