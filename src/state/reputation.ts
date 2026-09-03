import type { ID, ReputationReason, SupportAnswer, SupportQuestion } from '../types/domain';

/**
 * Reputation awards for a support thread.
 *
 * The rules the canvas fixes:
 *   - the asker or a moderator accepts, never the agent and never automatically
 *   - several answers can share the fix, so the pool splits between them
 *   - correcting the agent is separately reputable
 *   - reputation can fall, but nothing here is a public downvote
 */

export const AGENT_CORRECTION_BONUS = 15;

export interface Award {
  memberId: ID;
  amount: number;
  reason: ReputationReason;
  detail: string;
  /** the answer the award is for, which the accept RPC keys on */
  answerId?: ID;
}

/**
 * Split a question's pool across the answers selected as fixes.
 *
 * `weights` holds a share per answer id. Shares are normalised, so the caller
 * can hand out whole numbers without worrying about totals. Rounding error goes
 * to the largest share so the pool is always fully distributed.
 */
export function splitReputation(
  question: SupportQuestion,
  selectedAnswerIds: ID[],
  weights: Record<ID, number>,
): Award[] {
  const selected = question.answers.filter((a) => selectedAnswerIds.includes(a.id));
  // An agent answer can be marked as the thing that fixed the problem, but
  // there is nobody to pay, so it never consumes part of the pool.
  const payable = selected.filter((a) => a.authorId !== null);
  if (payable.length === 0) return [];

  const totalWeight = payable.reduce((sum, a) => sum + (weights[a.id] ?? 1), 0);
  const shared = payable.length > 1;

  const raw = payable.map((answer) => ({
    answer,
    exact: (question.reputationPool * (weights[answer.id] ?? 1)) / totalWeight,
  }));

  const awards: Award[] = raw.map(({ answer, exact }) => ({
    memberId: answer.authorId as ID,
    answerId: answer.id,
    amount: Math.floor(exact),
    reason: (shared ? 'solution-split' : 'solution-accepted') as ReputationReason,
    detail: shared
      ? `Shared solution on "${question.title}"`
      : `Accepted answer on "${question.title}"`,
  }));

  const distributed = awards.reduce((sum, a) => sum + a.amount, 0);
  const remainder = question.reputationPool - distributed;
  if (remainder > 0) {
    const largest = raw.reduce((best, cur) => (cur.exact > best.exact ? cur : best), raw[0]);
    const target = awards.find((a) => a.memberId === largest.answer.authorId);
    if (target) target.amount += remainder;
  }

  return awards;
}

/**
 * A separate award for an answer that corrects the agent. It is deliberately
 * additive: correcting the agent is reputable whether or not the correction is
 * also accepted as the fix.
 */
export function agentCorrectionAwards(answers: SupportAnswer[]): Award[] {
  return answers
    .filter((a) => a.correctsAnswerId && a.authorId)
    .map((a) => ({
      memberId: a.authorId as ID,
      amount: AGENT_CORRECTION_BONUS,
      reason: 'agent-corrected' as ReputationReason,
      detail: 'Corrected a suggested answer from the support agent',
    }));
}

/** Who may accept a solution on this thread. Never the agent, ever. */
export function canAcceptSolution(
  question: SupportQuestion,
  memberId: ID,
  hasMarkAnyPermission: boolean,
): boolean {
  return question.authorId === memberId || hasMarkAnyPermission;
}
