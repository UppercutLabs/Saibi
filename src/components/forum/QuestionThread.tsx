import { FeedbackFollowUp } from './FeedbackFollowUp';
import { useState } from 'react';
import {
  ArrowLeftIcon,
  BookOpenTextIcon,
  CheckCircleIcon,
  HandsClappingIcon,
  MinusIcon,
  PlusIcon,
  SparkleIcon,
  WarningDiamondIcon,
} from '@phosphor-icons/react';

import { askAgentForAnswer } from '../../adapters/agent';
import { acceptSolutions, postAnswer, promoteAnswer, setHelpful } from '../../adapters/support';
import { memberById } from '../../data/members';
import { serverById } from '../../data/servers';
import { useMemberStanding, usePermissions } from '../../hooks/usePermissions';
import { renderRichText } from '../../lib/richText';
import { formatRelative } from '../../lib/time';
import { effectiveRoleIds } from '../../state/permissions';
import {
  agentCorrectionAwards,
  canAcceptSolution,
  splitReputation,
  type Award,
} from '../../state/reputation';
import { useStore } from '../../state/store';
import { membershipOf, reputationOf, rolesForServer } from '../../state/selectors';
import type { ID, KnowledgeArticle, SupportAnswer, SupportQuestion } from '../../types/domain';
import { AgentPopover } from '../profile/AgentPopover';
import { CodeBlock } from '../repo/CodeBlock';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, IconButton, RoleBadge } from '../ui/primitives';
import './forum.css';

/**
 * A support thread.
 *
 * This is where the recognition loop lives, so the rules are enforced in the
 * interface rather than described in it:
 *   - agent output is always labelled and can never accept itself
 *   - only the asker or a moderator may accept, and never automatically
 *   - several answers can share the fix, and the pool splits between them
 *   - correcting the agent is separately reputable
 *   - promotion into the knowledge base is a further, explicit moderator step
 *   - there is no downvote anywhere
 */
export function QuestionThread({
  question,
  onBack,
}: {
  question: SupportQuestion;
  onBack: () => void;
}) {
  const { state, dispatch, reload } = useStore();
  const permissions = usePermissions();
  const server = serverById(state.activeServerId);

  const [accepting, setAccepting] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ID[]>([]);
  const [weights, setWeights] = useState<Record<ID, number>>({});

  const author = memberById(question.authorId);
  const mayAccept = canAcceptSolution(question, state.currentMemberId, permissions.can('solution.markAny'));
  const isAsker = question.authorId === state.currentMemberId;
  const solved = question.status === 'solved';

  const previewAwards: Award[] =
    selected.length > 0 ? splitReputation(question, selected, weights) : [];

  const confirm = async () => {
    if(accepting)return;
    setAccepting(true);
    const awards = [
      ...splitReputation(question, selected, weights),
      ...agentCorrectionAwards(question.answers.filter((a) => selected.includes(a.id))),
    ];

    // Capture who is about to cross a reputation threshold, so the interface can
    // say that a role was unlocked rather than leaving it to be noticed later.
    const roles = rolesForServer(server.id);
    const unlocks = awards.flatMap((award) => {
      const before = reputationOf(state, award.memberId, server.id);
      const membership = membershipOf(award.memberId, server.id);
      const had = new Set(effectiveRoleIds(membership, roles, before));
      const now = effectiveRoleIds(membership, roles, before + award.amount);
      return now
        .filter((id) => !had.has(id))
        .map((id) => ({ memberId: award.memberId, role: roles.find((r) => r.id === id) }));
    });

    try {
      await acceptSolutions(question.id, splitReputation(question, selected, weights)
        .filter((award): award is Award & { answerId: ID } => Boolean(award.answerId))
        .map((award) => ({ answerId: award.answerId, amount: award.amount })));
    } catch (error) {
      dispatch({type:'push-toast',toast:{title:'The solution did not save',detail:error instanceof Error?error.message:undefined,tone:'warning'}});
      setAccepting(false);
      return;
    }
    dispatch({ type: 'accept-solutions', questionId: question.id, answerIds: selected, awards });
    reload();
    setAccepting(false);

    // A member can appear twice in `awards` (a share of the pool plus the agent
    // correction bonus). The summary reports one total per person.
    const totals = new Map<ID, number>();
    for (const award of awards) {
      totals.set(award.memberId, (totals.get(award.memberId) ?? 0) + award.amount);
    }
    const names = [...totals]
      .map(([id, amount]) => `${memberById(id).displayName} +${amount}`)
      .join(', ');
    dispatch({
      type: 'push-toast',
      toast: {
        title: selected.length > 1 ? 'Solution shared between answers' : 'Answer accepted',
        detail: names,
        tone: 'success',
      },
    });

    for (const unlock of unlocks) {
      if (!unlock.role) continue;
      dispatch({
        type: 'push-toast',
        toast: {
          title: `${memberById(unlock.memberId).displayName} unlocked ${unlock.role.name}`,
          detail: `Reached ${unlock.role.reputationThreshold} ${server.terminology.reputation}. The role carries its own permissions.`,
          tone: 'success',
        },
      });
    }

    setSelecting(false);
    setSelected([]);
  };

  return (
    <div className="thread">
      <FeedbackFollowUp question={question} />
      <div className="thread__bar">
        <Button variant="ghost" size="sm" icon={<ArrowLeftIcon size={14} />} onClick={onBack}>
          All questions
        </Button>
        {solved ? (
          <Chip tone="positive">
            <CheckCircleIcon size={11} weight="fill" /> Solved
          </Chip>
        ) : (
          <Chip tone={question.answers.length > 0 ? 'warning' : 'neutral'}>
            {question.answers.length > 0 ? 'Answered, not confirmed' : 'Waiting for an answer'}
          </Chip>
        )}
        <span className="thread__pool">
          {question.reputationPool} {server.terminology.reputation} on offer
        </span>
      </div>

      <article className="thread__question">
        <h2 className="thread__title">{question.title}</h2>
        <div className="thread__byline">
          <Avatar member={author} size={26} />
          <span>
            <strong>{author.displayName}</strong> asked {formatRelative(question.createdAt)}
          </span>
          <span className="thread__tags">
            {question.tags.map((tag) => (
              <Chip key={tag}>{tag}</Chip>
            ))}
          </span>
        </div>
        <div className="thread__body">{renderRichText(question.body, state.currentMemberId)}</div>
        {question.code && <CodeBlock attachment={question.code} />}
      </article>

      <div className="thread__answershead">
        <h3>
          {question.answers.length} {question.answers.length === 1 ? 'answer' : 'answers'}
        </h3>
        {mayAccept && !solved && question.answers.length > 0 && (
          <div className="thread__acceptbar">
            {selecting ? (
              <>
                <span className="thread__accepthint">
                  Choose everything that helped fix it. The pool splits between the people you pick.
                </span>
                <Button variant="ghost" size="sm" onClick={() => { setSelecting(false); setSelected([]); }}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" disabled={selected.length === 0} loading={accepting} onClick={() => void confirm()}>
                  Confirm {selected.length > 1 ? `split across ${selected.length}` : 'solution'}
                </Button>
              </>
            ) : (
              <Button variant="secondary" size="sm" icon={<CheckCircleIcon size={14} />} onClick={() => setSelecting(true)}>
                {isAsker ? 'Mark what fixed it' : 'Mark what fixed it, as a moderator'}
              </Button>
            )}
          </div>
        )}
      </div>

      {selecting && previewAwards.length > 0 && (
        <div className="thread__split" role="status">
          <p className="thread__splittitle">
            {question.reputationPool} {server.terminology.reputation} would be split
          </p>
          <ul>
            {previewAwards.map((award) => (
              <li key={award.memberId}>
                <Avatar member={memberById(award.memberId)} size={20} presence={false} />
                <span>{memberById(award.memberId).displayName}</span>
                <span className="thread__splitamount">+{award.amount}</span>
              </li>
            ))}
            {agentCorrectionAwards(question.answers.filter((a) => selected.includes(a.id))).map(
              (award) => (
                <li key={`${award.memberId}-correction`}>
                  <Avatar member={memberById(award.memberId)} size={20} presence={false} />
                  <span>{memberById(award.memberId).displayName}, for correcting the agent</span>
                  <span className="thread__splitamount">+{award.amount}</span>
                </li>
              ),
            )}
          </ul>
        </div>
      )}

      <ol className="thread__answers">
        {question.answers.map((answer) => (
          <li key={answer.id}>
            <AnswerCard
              answer={answer}
              question={question}
              selecting={selecting}
              selected={selected.includes(answer.id)}
              weight={weights[answer.id] ?? 1}
              onToggle={() =>
                setSelected((current) =>
                  current.includes(answer.id)
                    ? current.filter((id) => id !== answer.id)
                    : [...current, answer.id],
                )
              }
              onWeight={(delta) =>
                setWeights((current) => ({
                  ...current,
                  [answer.id]: Math.min(5, Math.max(1, (current[answer.id] ?? 1) + delta)),
                }))
              }
              showWeights={selected.length > 1}
            />
          </li>
        ))}
      </ol>

      <AgentPrompt question={question} />

      <AnswerComposer question={question} />
    </div>
  );
}

/**
 * Asking the server's agent.
 *
 * Never automatic from the client: the agent runs because somebody asked it to,
 * or because the server set its answer mode to automatic — and either way the
 * decision is the server's, checked in `claim_agent_run` against the asker's
 * `agent.ask` permission and the server's hourly limit. Nothing is written when
 * it declines, because a thread with no answer says more than one carrying a
 * shrug.
 */
function AgentPrompt({ question }: { question: SupportQuestion }) {
  const { state, dispatch, reload } = useStore();
  const permissions = usePermissions();
  const server = serverById(state.activeServerId);
  const agent = state.agents[server.id];

  const [busy, setBusy] = useState(false);
  const [declined, setDeclined] = useState<string | null>(null);

  const alreadyAnswered = question.answers.some((answer) => answer.agent);
  const mayAsk = permissions.can('agent.ask');

  // Once it has spoken, or the thread is settled, it has nothing to add.
  if (alreadyAnswered || question.status === 'solved') return null;

  if (!agent?.enabled) {
    // Only worth saying when there is nothing else on the thread at all.
    if (question.answers.length > 0) return null;
    return (
      <div className="thread__waiting">
        <SparkleIcon size={16} />
        <div>
          <p>Nobody has answered yet.</p>
          <p className="thread__waitingnote">
            This server has not turned its support agent on. An agent answers from the server's own
            knowledge base, so it is worth having one written first.
          </p>
        </div>
      </div>
    );
  }

  const ask = async () => {
    setBusy(true);
    setDeclined(null);
    try {
      const result = await askAgentForAnswer({ serverId: server.id, questionId: question.id });
      if (result.answered && result.answer) {
        dispatch({ type: 'add-answer', questionId: question.id, answer: result.answer });
        reload();
      } else {
        setDeclined(result.reason ?? 'The agent did not find an answer.');
      }
    } catch (error) {
      setDeclined(error instanceof Error ? error.message : 'The agent could not be reached.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="thread__waiting">
      <SparkleIcon size={16} />
      <div>
        <p>
          {question.answers.length === 0
            ? `Nobody has answered yet. ${agent.name} can look through this server's knowledge base.`
            : `${agent.name} has not looked at this one yet.`}
        </p>
        <p className="thread__waitingnote">
          It reads only {server.name}'s approved knowledge base — nothing from any other community —
          cites what it used, and says so when it does not know. Its answer is labelled and can
          never be accepted as the fix.
        </p>
        {declined && <p className="thread__declined">{declined}</p>}
        <Button
          size="sm"
          variant="secondary"
          loading={busy}
          disabled={!mayAsk || busy}
          title={mayAsk ? undefined : 'Asking the agent needs the Ask the support agent permission.'}
          icon={<SparkleIcon size={13} weight="fill" />}
          style={{ marginTop: 'var(--space-4)' }}
          onClick={() => void ask()}
        >
          Ask {agent.name}
        </Button>
      </div>
    </div>
  );
}

/**
 * What an agent answer drew on.
 *
 * Named articles rather than a count, because "drawn from 3 articles" is not
 * checkable and the whole point of restricting the agent to one server's
 * knowledge base is that its work can be checked.
 */
function AgentSources({ answer }: { answer: SupportAnswer }) {
  const { state } = useStore();
  const ids = answer.agent?.sourceArticleIds ?? [];
  const cited = ids
    .map((id) => state.articles.find((article) => article.id === id))
    .filter((article): article is KnowledgeArticle => Boolean(article));

  return (
    <div className="answer__sources">
      {cited.length > 0 ? (
        <p>
          Drawn from{' '}
          {cited.map((article, index) => (
            <span key={article.id}>
              {index > 0 && (index === cited.length - 1 ? ' and ' : ', ')}
              <em title={article.summary}>{article.title}</em>
            </span>
          ))}
          , in this server's knowledge base.
        </p>
      ) : (
        <p>
          The agent cited no article. Treat it as a starting point rather than an answer from the
          knowledge base.
        </p>
      )}
      <p>
        The agent cannot accept its own answer, and nothing reaches the knowledge base without a
        moderator.
      </p>
    </div>
  );
}

/**
 * Answering.
 *
 * The thread rendered answers but had no way to write one, which left the whole
 * loop unreachable: no answer meant nothing to accept, nothing to split and
 * nothing to promote.
 */
function AnswerComposer({ question }: { question: SupportQuestion }) {
  const { state, dispatch, reload } = useStore();
  const permissions = usePermissions();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);

  const maySend = permissions.can('message.send');
  const solved = question.status === 'solved';

  const submit = async () => {
    const trimmed = body.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await postAnswer({
        questionId: question.id,
        authorId: state.currentMemberId,
        body: trimmed,
      });
      setBody('');
      reload();
    } catch (error) {
      dispatch({
        type: 'push-toast',
        toast: {
          title: 'Could not post your answer',
          detail: error instanceof Error ? error.message : undefined,
          tone: 'warning',
        },
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="thread__composer"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="field">
        <span className="field__label">
          {solved ? 'Add another answer' : 'Answer this question'}
        </span>
        <textarea
          className="thread__answerinput"
          rows={4}
          value={body}
          disabled={!maySend || busy}
          placeholder={
            maySend
              ? 'What fixed it, and why. Code goes in backticks.'
              : 'Answering needs the Send messages permission.'
          }
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
              event.preventDefault();
              void submit();
            }
          }}
        />
      </label>
      <div className="thread__composeractions">
        <span className="field__hint">
          {solved
            ? 'Already solved, but a better answer can still be accepted and share the pool.'
            : `Accepted answers share this question's ${question.reputationPool}-point pool.`}
        </span>
        <Button type="submit" variant="primary" loading={busy} disabled={!body.trim() || !maySend}>
          Post answer
        </Button>
      </div>
    </form>
  );
}

function AnswerCard({
  answer,
  question,
  selecting,
  selected,
  weight,
  onToggle,
  onWeight,
  showWeights,
}: {
  answer: SupportAnswer;
  question: SupportQuestion;
  selecting: boolean;
  selected: boolean;
  weight: number;
  onToggle: () => void;
  onWeight: (delta: number) => void;
  showWeights: boolean;
}) {
  const { state, dispatch, reload } = useStore();
  const permissions = usePermissions();
  const server = serverById(state.activeServerId);
  const author = answer.authorId ? memberById(answer.authorId) : null;
  const standing = useMemberStanding(answer.authorId ?? state.currentMemberId);

  const isAgent = Boolean(answer.agent);
  const corrects = answer.correctsAnswerId
    ? question.answers.find((a) => a.id === answer.correctsAnswerId)
    : undefined;
  const helpful = answer.helpfulMemberIds.includes(state.currentMemberId);
  const alreadyPromoted = Boolean(question.promotedArticleId);
  const [agentCard, setAgentCard] = useState<DOMRect | null>(null);

  return (
    <article
      className="answer"
      data-agent={isAgent || undefined}
      data-solution={answer.markedAsSolution || undefined}
      data-selected={selected || undefined}
    >
      {answer.markedAsSolution && (
        <p className="answer__ribbon">
          <CheckCircleIcon size={13} weight="fill" />
          {question.answers.filter((a) => a.markedAsSolution).length > 1
            ? 'Part of the fix'
            : 'This fixed it'}
          {answer.awardedReputation > 0 && (
            <span className="answer__awarded">
              +{answer.awardedReputation} {server.terminology.reputation}
            </span>
          )}
        </p>
      )}

      <header className="answer__head">
        {selecting && (
          <label className="answer__select">
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggle}
              aria-label={`Mark ${author ? author.displayName : 'the agent suggestion'} as part of the fix`}
            />
          </label>
        )}

        {author ? (
          <>
            <Avatar member={author} size={30} />
            <div className="answer__identity">
              <span className="answer__name" style={{ color: standing.displayRole?.color ?? undefined }}>
                {author.displayName}
              </span>
              <span className="answer__when">{formatRelative(answer.createdAt)}</span>
            </div>
            {standing.displayRole?.color && <RoleBadge role={standing.displayRole} size="sm" />}
          </>
        ) : (
          <>
            <span className="answer__agentmark" aria-hidden="true">
              {state.agents[server.id]?.avatarUrl ? (
                <img src={state.agents[server.id]?.avatarUrl} alt="" />
              ) : (
                <SparkleIcon size={16} weight="fill" />
              )}
            </span>
            <div className="answer__identity">
              {/* The display name is the server's live agent name, so renaming
                * it renames it on every answer it has written rather than only
                * on the next one. */}
              <span className="answer__name">
                {state.agents[server.id]?.name ?? answer.agent?.name}
              </span>
              <span className="answer__when">
                Suggested answer · {answer.agent?.confidence} confidence ·{' '}
                {formatRelative(answer.createdAt)}
              </span>
            </div>
            <Chip tone="agent">Not a person</Chip>
          </>
        )}

        {selecting && selected && showWeights && author && (
          <div className="answer__weight">
            <IconButton label="Give a smaller share" onClick={() => onWeight(-1)}>
              <MinusIcon size={13} />
            </IconButton>
            <span>{weight}</span>
            <IconButton label="Give a larger share" onClick={() => onWeight(1)}>
              <PlusIcon size={13} />
            </IconButton>
          </div>
        )}
      </header>

      {corrects && (
        <p className="answer__corrects">
          <WarningDiamondIcon size={13} />
          Corrects the suggestion from {corrects.agent?.name ?? 'the agent'}. Correcting the agent
          earns reputation on its own.
        </p>
      )}

      <div className="answer__body">{renderRichText(answer.body, state.currentMemberId)}</div>
      {answer.code && <CodeBlock attachment={answer.code} />}

      {isAgent && <AgentSources answer={answer} />}

      {agentCard && (
        <AgentPopover
          serverId={server.id}
          anchor={agentCard}
          confidence={answer.agent?.confidence}
          sourceArticleIds={answer.agent?.sourceArticleIds}
          onClose={() => setAgentCard(null)}
        />
      )}

      <footer className="answer__foot">
        <button
          type="button"
          className="answer__helpful"
          data-on={helpful || undefined}
          aria-pressed={helpful}
          onClick={() => {
            dispatch({ type: 'toggle-helpful', questionId: question.id, answerId: answer.id });
            void setHelpful(answer.id, state.currentMemberId, !helpful).catch(() => {
              // Helpful is a soft signal; a failed write is not worth a modal.
              dispatch({ type: 'toggle-helpful', questionId: question.id, answerId: answer.id });
            });
          }}
        >
          <HandsClappingIcon size={14} weight={helpful ? 'fill' : 'regular'} />
          Helpful
          <span className="answer__helpfulcount">{answer.helpfulMemberIds.length}</span>
        </button>

        {answer.markedAsSolution && author && (
          <Button
            variant="ghost"
            size="sm"
            icon={<BookOpenTextIcon size={14} />}
            disabled={!permissions.can('knowledge.promote') || alreadyPromoted}
            title={
              alreadyPromoted
                ? 'This thread is already in the knowledge base.'
                : permissions.can('knowledge.promote')
                  ? 'Promotion is never automatic. A moderator decides.'
                  : 'Promoting needs the Promote to knowledge base permission.'
            }
            onClick={() => {
              void promoteAnswer({
                answerId: answer.id,
                title: question.title,
                summary: answer.body.slice(0, 180),
                body: answer.body,
              })
                .then(() => {
                  dispatch({
                    type: 'promote-article',
                    questionId: question.id,
                    answerId: answer.id,
                  });
                  dispatch({
                    type: 'push-toast',
                    toast: {
                      title: 'Added to the knowledge base',
                      detail: `${author.displayName} received 40 ${server.terminology.reputation}. The agent may now cite this answer.`,
                      tone: 'success',
                    },
                  });
                  reload();
                })
                .catch((error: unknown) => {
                  dispatch({
                    type: 'push-toast',
                    toast: {
                      title: 'Could not promote the answer',
                      detail: error instanceof Error ? error.message : undefined,
                      tone: 'warning',
                    },
                  });
                });
            }}
          >
            {alreadyPromoted ? 'In the knowledge base' : 'Add to the knowledge base'}
          </Button>
        )}
      </footer>
    </article>
  );
}
