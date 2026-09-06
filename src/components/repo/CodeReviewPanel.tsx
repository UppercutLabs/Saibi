import { useEffect, useRef, useState } from 'react';
import { ArrowCounterClockwiseIcon, ChatTeardropTextIcon, GitDiffIcon, PaperPlaneRightIcon, XIcon } from '@phosphor-icons/react';

import { createCodeComment } from '../../adapters/code-review';
import { memberById } from '../../data/members';
import { formatRelative } from '../../lib/time';
import type { CodeComment, ID } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { IconButton } from '../ui/primitives';

export type ReviewMode = 'comment' | 'diff';

interface CodeReviewPanelProps {
  messageId: ID;
  authorId: ID;
  selection: [number, number] | null;
  selectedCode: string;
  sourceCode: string;
  sourceStartLine: number;
  comments: CodeComment[];
  mode: ReviewMode | null;
  onModeChange: (mode: ReviewMode | null) => void;
  onCreated: (comment: CodeComment) => void;
  onSelectRange: (range: [number, number]) => void;
  onClearSelection: () => void;
}

const lineLabel = (start: number, end: number) => start === end ? `L${start}` : `L${start}–L${end}`;

export function CodeReviewPanel({
  messageId,
  authorId,
  selection,
  selectedCode,
  sourceCode,
  sourceStartLine,
  comments,
  mode,
  onModeChange,
  onCreated,
  onSelectRange,
  onClearSelection,
}: CodeReviewPanelProps) {
  const [body, setBody] = useState('');
  const [replacement, setReplacement] = useState(selectedCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const composer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mode) return;
    requestAnimationFrame(() => composer.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }, [mode]);

  const chooseMode = (next: ReviewMode) => {
    setBody('');
    setReplacement(selectedCode);
    setError(null);
    onModeChange(next);
  };

  const submit = async () => {
    if (!selection || busy || (mode === 'comment' && !body.trim())) return;
    setBusy(true);
    setError(null);
    try {
      const comment = await createCodeComment({
        messageId,
        authorId,
        lineStart: selection[0],
        lineEnd: selection[1],
        body: body.trim() || 'Proposed a change',
        suggestedCode: mode === 'diff' ? replacement : undefined,
      });
      onCreated(comment);
      setBody('');
      onModeChange(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The review could not be posted.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="code-review">
      {selection && (
        <div className="code-review__selection" data-composing={mode !== null || undefined}>
          <span><strong>{lineLabel(selection[0], selection[1])}</strong> selected</span>
          <div>
            <button type="button" data-active={mode === 'comment' || undefined} onClick={() => chooseMode('comment')}>
              <ChatTeardropTextIcon size={14} /> Comment
            </button>
            <button type="button" data-active={mode === 'diff' || undefined} onClick={() => chooseMode('diff')}>
              <GitDiffIcon size={14} /> Propose change
            </button>
            <IconButton label="Clear line selection" onClick={onClearSelection}><XIcon size={13} /></IconButton>
          </div>
        </div>
      )}

      {selection && mode && (
        <div className="code-review__composer" ref={composer}>
          <header>
            <span>{mode === 'diff' ? 'Proposed replacement' : `Comment on ${lineLabel(selection[0], selection[1])}`}</span>
            <IconButton label="Cancel review" onClick={() => onModeChange(null)}><XIcon size={14} /></IconButton>
          </header>
          {mode === 'diff' && (
            <div className="code-review__diff-editor">
              <div className="code-review__removed">
                {selectedCode.split('\n').map((line, index) => <code key={index}><i>−</i>{line || ' '}</code>)}
              </div>
              <div className="code-review__replacement">
                <i aria-hidden="true">+</i>
                <textarea value={replacement} spellCheck={false} aria-label="Suggested replacement" onChange={(event) => setReplacement(event.target.value)} />
              </div>
            </div>
          )}
          <textarea
            className="code-review__note"
            value={body}
            maxLength={5000}
            autoFocus={mode === 'comment'}
            placeholder={mode === 'diff' ? 'Explain why this change would help (optional)' : 'Leave useful context, a question, or feedback…'}
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') void submit();
            }}
          />
          <footer>
            {error ? <span className="code-review__error">{error}</span> : <span>⌘ Enter to post</span>}
            <button type="button" disabled={busy || (mode === 'comment' && !body.trim())} onClick={() => void submit()}>
              <PaperPlaneRightIcon size={14} weight="fill" /> {busy ? 'Posting…' : mode === 'diff' ? 'Propose change' : 'Comment'}
            </button>
          </footer>
        </div>
      )}

      {comments.length > 0 && (
        <ol className="code-review__threads" aria-label="Code review comments">
          {comments.map((comment) => {
            const author = memberById(comment.authorId);
            const original = sourceCode.split('\n').slice(
              comment.lineStart - sourceStartLine,
              comment.lineEnd - sourceStartLine + 1,
            );
            return (
              <li key={comment.id}>
                <Avatar member={author} size={27} />
                <div>
                  <header><strong>{author.displayName}</strong><button type="button" onClick={() => onSelectRange([comment.lineStart, comment.lineEnd])}>{lineLabel(comment.lineStart, comment.lineEnd)}</button><time>{formatRelative(comment.createdAt)}</time></header>
                  <p>{comment.body}</p>
                  {comment.suggestedCode !== undefined && (
                    <div className="code-review__proposal">
                      <span><GitDiffIcon size={13} /> Suggested change</span>
                      <div className="code-review__removed">{original.map((line, index) => <code key={index}><i>−</i>{line || ' '}</code>)}</div>
                      <div className="code-review__added">{comment.suggestedCode.split('\n').map((line, index) => <code key={index}><i>+</i>{line || ' '}</code>)}</div>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {!selection && comments.length === 0 && (
        <div className="code-review__empty"><ArrowCounterClockwiseIcon size={14} /> Select a line number to start a review.</div>
      )}
    </div>
  );
}
