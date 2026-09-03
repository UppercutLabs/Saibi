import { useState } from 'react';
import { CheckCircleIcon, ChatCircleDotsIcon, PlusIcon, SparkleIcon } from '@phosphor-icons/react';

import { memberById } from '../../data/members';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import type { Space, SupportQuestion } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, EmptyState } from '../ui/primitives';
import { QuestionThread } from './QuestionThread';
import './forum.css';

type Filter = 'all' | 'open' | 'solved' | 'mine';

/**
 * The support forum: a list of questions until one is opened, then the thread.
 * The list carries the two facts that decide whether a helper opens a thread:
 * whether anyone has answered, and whether it is already fixed.
 */
export function ForumSpace({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const questions = state.questions.filter((q) => q.spaceId === space.id);
  const open = openId ? questions.find((q) => q.id === openId) : undefined;

  if (open) {
    return <QuestionThread question={open} onBack={() => setOpenId(null)} />;
  }

  const filtered = questions.filter((q) => {
    if (filter === 'open') return q.status !== 'solved';
    if (filter === 'solved') return q.status === 'solved';
    if (filter === 'mine') return q.authorId === state.currentMemberId;
    return true;
  });

  return (
    <div className="forum">
      <header className="forum__head">
        <div className="forum__filters" role="group" aria-label="Filter questions">
          {(['all', 'open', 'solved', 'mine'] as Filter[]).map((option) => (
            <button
              key={option}
              type="button"
              className="forum__filter"
              data-active={filter === option || undefined}
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
            >
              {option === 'mine' ? 'My questions' : option}
            </button>
          ))}
        </div>
        <Button
          variant="primary"
          icon={<PlusIcon size={15} weight="bold" />}
          onClick={() =>
            dispatch({
              type: 'push-toast',
              toast: {
                title: 'Question drafted',
                detail: 'Posting is a mocked boundary in this prototype.',
                tone: 'info',
              },
            })
          }
        >
          Ask a question
        </Button>
      </header>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ChatCircleDotsIcon />}
          title="Nothing here"
          body={
            filter === 'mine'
              ? 'You have not asked anything in this space yet.'
              : 'No questions match this filter.'
          }
        />
      ) : (
        <ul className="forum__list">
          {filtered.map((question) => (
            <li key={question.id}>
              <QuestionRow question={question} onOpen={() => setOpenId(question.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function QuestionRow({ question, onOpen }: { question: SupportQuestion; onOpen: () => void }) {
  const author = memberById(question.authorId);
  const humanAnswers = question.answers.filter((a) => a.authorId !== null).length;
  const hasAgentAnswer = question.answers.some((a) => a.agent);

  return (
    <button type="button" className="forum__row" onClick={onOpen}>
      <span className="forum__rowstatus" data-status={question.status}>
        {question.status === 'solved' ? (
          <CheckCircleIcon size={18} weight="fill" />
        ) : (
          <span className="forum__count">{humanAnswers}</span>
        )}
        <span className="sr-only">
          {question.status === 'solved' ? 'Solved' : `${humanAnswers} answers`}
        </span>
      </span>

      <span className="forum__rowbody">
        <span className="forum__rowtitle">{question.title}</span>
        <span className="forum__rowmeta">
          <Avatar member={author} size={18} presence={false} />
          {author.displayName} · {formatRelative(question.createdAt)} · {question.views} views
        </span>
        <span className="forum__rowtags">
          {question.tags.map((tag) => (
            <Chip key={tag}>{tag}</Chip>
          ))}
          {hasAgentAnswer && (
            <Chip tone="agent">
              <SparkleIcon size={10} weight="fill" /> Agent replied
            </Chip>
          )}
          {question.promotedArticleId && <Chip tone="accent">In the knowledge base</Chip>}
        </span>
      </span>

      <span className="forum__rowpool">
        <span className="forum__poolvalue">{question.reputationPool}</span>
        <span className="forum__poollabel">on offer</span>
      </span>
    </button>
  );
}
