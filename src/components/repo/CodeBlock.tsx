import { useEffect, useMemo, useState } from 'react';
import {
  ArrowsOutSimpleIcon,
  ArrowsInSimpleIcon,
  CheckIcon,
  ChatTeardropTextIcon,
  CopyIcon,
  SparkleIcon,
} from '@phosphor-icons/react';

import { agentAdapter } from '../../adapters';
import { loadCodeComments, subscribeCodeComments } from '../../adapters/code-review';
import { highlightLines, languageLabel } from '../../lib/highlight';
import { useStore } from '../../state/store';
import type { CodeAttachment, CodeComment, ID } from '../../types/domain';
import { useContextMenu } from '../menu/ContextMenu';
import type { MenuSpec } from '../menu/types';
import { Chip, IconButton } from '../ui/primitives';
import { CodeReviewPanel, type ReviewMode } from './CodeReviewPanel';
import './code-block.css';

const COLLAPSED_LINES = 14;

interface CodeBlockProps {
  attachment: CodeAttachment;
  /** rendered inline in a message, or as the main content of a repository view */
  density?: 'inline' | 'full';
  onDiscussLine?: (line: number, text: string) => void;
  onCreateIssue?: (attachment: CodeAttachment) => void;
  /** enables collaborative line comments and suggestions for a persisted message */
  messageId?: ID;
  messageAuthorId?: ID;
}

/**
 * An editor-quality code block: filename, language, line numbers, copy, expand,
 * per-line discussion and an agent action. Line numbers are real offsets from
 * the source file rather than starting at one, so a snippet lifted out of a
 * repository still points at the right place.
 */
export function CodeBlock({ attachment, density = 'inline', onDiscussLine, onCreateIssue, messageId, messageAuthorId }: CodeBlockProps) {
  const { handler, open } = useContextMenu();
  const { state } = useStore();
  const [expanded, setExpanded] = useState(density === 'full');
  const [copied, setCopied] = useState(false);
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [selection, setSelection] = useState<[number, number] | null>(null);
  const [reviewMode, setReviewMode] = useState<ReviewMode | null>(null);
  const [reviewError,setReviewError]=useState('');
  const [reviewRetry,setReviewRetry]=useState(0);
  const [comments, setComments] = useState<CodeComment[]>([]);

  // The agent belongs to the server the block is being read in. There is no
  // global agent to fall back on, which is why an explanation is unavailable
  // until this server turns one on.
  const agent = state.agents[state.activeServerId];

  const lines = useMemo(
    () => highlightLines(attachment.code, attachment.language),
    [attachment.code, attachment.language],
  );

  const overflows = lines.length > COLLAPSED_LINES;
  const visible = expanded ? lines : lines.slice(0, COLLAPSED_LINES);

  useEffect(() => {
    if (!messageId) return;
    let active = true;
    const addComment = (comment: CodeComment) => {
      if (!active) return;
      setComments((current) => current.some((item) => item.id === comment.id) ? current.map((item)=>item.id===comment.id?comment:item) : [...current, comment]);
    };
    setReviewError('');
    void loadCodeComments(messageId)
      .then((next) => { if (active) setComments(next); })
      .catch(()=>{if(active)setReviewError('Could not load code discussions.');});
    const unsubscribe = subscribeCodeComments(messageId, addComment,()=>setReviewRetry(n=>n+1));
    return () => { active = false; unsubscribe(); };
  }, [messageId,reviewRetry]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const askAgent = async (lineRange?: [number, number]) => {
    setAsking(true);
    setExplanation(null);
    try {
      const answer = await agentAdapter.explainCode({
        serverId: state.activeServerId,
        code: attachment.code,
        language: attachment.language,
        lines: lineRange,
      });
      setExplanation(answer.body);
    } catch (error) {
      // The reason is the useful part — "this server has not turned its agent
      // on", "hourly limit reached" — so it is shown where the answer would be
      // rather than swallowed into a generic failure.
      setExplanation(
        error instanceof Error ? error.message : 'The agent could not be reached.',
      );
    } finally {
      setAsking(false);
    }
  };

  const lineNumberOf = (index: number) => attachment.startLine + index;

  const selectLine = (number: number, extend: boolean) => {
    if (!messageId) return;
    setReviewMode(null);
    setSelection((current) => {
      if (!current) return [number, number];
      if (extend || current[0] === current[1]) {
        if (current[0] === number && current[1] === number) return null;
        return [Math.min(current[0], number), Math.max(current[1], number)];
      }
      return [number, number];
    });
  };

  const selectedCode = selection
    ? attachment.code.split('\n').slice(
        selection[0] - attachment.startLine,
        selection[1] - attachment.startLine + 1,
      ).join('\n')
    : '';

  const codeMenu = (index?: number): MenuSpec => {
    const lineNumber = index === undefined ? undefined : lineNumberOf(index);
    const lineText = index === undefined ? undefined : attachment.code.split('\n')[index];
    return {
      title: lineNumber ? `${attachment.filename}, line ${lineNumber}` : attachment.filename,
      items: [
        {
          id: 'copy-block',
          label: 'Copy block',
          icon: <CopyIcon />,
          shortcut: '⌘C',
          onSelect: () => copy(attachment.code),
        },
        ...(lineText !== undefined
          ? [
              {
                id: 'copy-line',
                label: 'Copy line',
                icon: <CopyIcon />,
                onSelect: () => copy(lineText),
              } as const,
            ]
          : []),
        { kind: 'separator' as const, id: 'sep-1' },
        {
          id: 'explain',
          label: lineNumber
            ? `Ask ${agent?.name ?? 'the agent'} about this line`
            : `Ask ${agent?.name ?? 'the agent'} about this block`,
          icon: <SparkleIcon />,
          disabled: !agent?.enabled,
          disabledReason: 'This server has not turned its support agent on.',
          onSelect: () => askAgent(lineNumber ? [lineNumber, lineNumber] : undefined),
        },
        {
          id: 'discuss',
          label: lineNumber ? `Discuss line ${lineNumber}` : 'Discuss this block',
          icon: <ChatTeardropTextIcon />,
          disabled: !onDiscussLine,
          disabledReason: 'Line discussion is available inside a repository space.',
          onSelect: () => lineNumber !== undefined && onDiscussLine?.(lineNumber, lineText ?? ''),
        },
        {
          id: 'issue',
          label: 'Create an issue from this',
          icon: <ChatTeardropTextIcon />,
          disabled: !onCreateIssue,
          disabledReason: 'This snippet is not linked to a repository.',
          onSelect: () => onCreateIssue?.(attachment),
        },
      ],
    };
  };

  return (
    <figure className="code" data-density={density} onContextMenu={handler(() => codeMenu())}>
      <figcaption className="code__head">
        <span className="code__file" title={attachment.path ?? attachment.filename}>
          {attachment.filename}
        </span>
        <Chip>{languageLabel(attachment.language)}</Chip>
        <span className="code__meta">
          {lines.length} {lines.length === 1 ? 'line' : 'lines'}
        </span>
        <div className="code__actions">
          <IconButton label={copied ? 'Copied' : 'Copy code'} onClick={() => copy(attachment.code)}>
            {copied ? <CheckIcon weight="bold" /> : <CopyIcon />}
          </IconButton>
          <IconButton label="Ask the agent about this code" onClick={() => askAgent()}>
            <SparkleIcon />
          </IconButton>
          {overflows && (
            <IconButton
              label={expanded ? 'Collapse code' : 'Expand code'}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? <ArrowsInSimpleIcon /> : <ArrowsOutSimpleIcon />}
            </IconButton>
          )}
        </div>
      </figcaption>

      <div className="code__scroll">
        <table className="code__table">
          <tbody>
            {visible.map((line, index) => {
              const number = lineNumberOf(index);
              return (
                <tr
                  key={number}
                  className="code__row"
                  data-active={activeLine === number || undefined}
                  data-selected={selection && number >= selection[0] && number <= selection[1] || undefined}
                  onMouseEnter={() => setActiveLine(number)}
                  onMouseLeave={() => setActiveLine((c) => (c === number ? null : c))}
                  onContextMenu={handler(() => codeMenu(index))}
                >
                  <td className="code__gutter">
                    <button
                      type="button"
                      className="code__linebtn"
                      aria-label={messageId ? `Line ${number}. Select for review` : `Line ${number}. Discuss or copy`}
                      onFocus={() => setActiveLine(number)}
                      onClick={(event) => {
                        if (messageId) {
                          selectLine(number, event.shiftKey);
                          return;
                        }
                        const rect = event.currentTarget.getBoundingClientRect();
                        open(codeMenu(index), { x: rect.right + 4, y: rect.bottom }, event.currentTarget);
                      }}
                    >
                      {number}
                    </button>
                  </td>
                  <td className="code__line" dangerouslySetInnerHTML={{ __html: line || '&nbsp;' }} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {overflows && !expanded && (
        <button type="button" className="code__more" onClick={() => setExpanded(true)}>
          Show {lines.length - COLLAPSED_LINES} more lines
        </button>
      )}

      {(asking || explanation) && (
        <div className="code__agent">
          <Chip tone="agent">
            <SparkleIcon size={11} weight="fill" /> {agent?.name ?? 'Agent'}
          </Chip>
          {asking ? (
            <p className="code__agent-text code__agent-text--pending">Reading the block</p>
          ) : (
            <div>
              {explanation?.split('\n\n').map((paragraph) => (
                <p key={paragraph.slice(0, 24)} className="code__agent-text">
                  {paragraph}
                </p>
              ))}
              <p className="code__agent-note">
                Suggested by this server's support agent, from its knowledge base only. Check it
                before relying on it.
              </p>
            </div>
          )}
        </div>
      )}

      {reviewError&&<p role="alert">{reviewError} <button type="button" onClick={()=>setReviewRetry(n=>n+1)}>Retry</button></p>}
      {messageId && (
        <CodeReviewPanel
          messageId={messageId}
          filename={attachment.filename}
          messageAuthorId={messageAuthorId}
          authorId={state.currentMemberId}
          selection={selection}
          selectedCode={selectedCode}
          sourceCode={attachment.code}
          sourceStartLine={attachment.startLine}
          comments={comments}
          mode={reviewMode}
          onModeChange={setReviewMode}
          onCreated={(comment) => {
            setComments((current) => current.some((item) => item.id === comment.id) ? current.map((item)=>item.id===comment.id?comment:item) : [...current, comment]);
            setSelection(null);
          }}
          onSelectRange={(range) => {
            setSelection(range);
            setExpanded(true);
          }}
          onClearSelection={() => {
            setSelection(null);
            setReviewMode(null);
          }}
        />
      )}
    </figure>
  );
}
