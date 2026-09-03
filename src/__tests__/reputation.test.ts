import { describe, expect, it } from 'vitest';

import { supportQuestions } from '../data/support';
import {
  AGENT_CORRECTION_BONUS,
  agentCorrectionAwards,
  canAcceptSolution,
  splitReputation,
} from '../state/reputation';
import type { SupportQuestion } from '../types/domain';

const question = (id: string): SupportQuestion => {
  const found = supportQuestions.find((q) => q.id === id);
  if (!found) throw new Error(`no fixture question ${id}`);
  return found;
};

const streaming = question('q-streaming'); // agent answer, a correction, a third answer
const shard = question('q-shard'); // authored by the signed-in member

describe('splitReputation', () => {
  it('gives the whole pool to a single accepted answer', () => {
    const awards = splitReputation(streaming, ['ans-s2'], {});
    expect(awards).toHaveLength(1);
    expect(awards[0].memberId).toBe('m-hana');
    expect(awards[0].amount).toBe(streaming.reputationPool);
    expect(awards[0].reason).toBe('solution-accepted');
  });

  it('splits the pool evenly across several accepted answers', () => {
    const awards = splitReputation(streaming, ['ans-s2', 'ans-s3'], {});
    expect(awards.map((a) => a.amount)).toEqual([30, 30]);
    expect(awards.every((a) => a.reason === 'solution-split')).toBe(true);
  });

  it('honours weights and still distributes the pool exactly', () => {
    const awards = splitReputation(streaming, ['ans-s2', 'ans-s3'], { 'ans-s2': 3, 'ans-s3': 1 });
    expect(awards.map((a) => a.amount)).toEqual([45, 15]);
    expect(awards.reduce((sum, a) => sum + a.amount, 0)).toBe(streaming.reputationPool);
  });

  it('never loses a point to rounding', () => {
    const awards = splitReputation(streaming, ['ans-s2', 'ans-s3'], { 'ans-s2': 2, 'ans-s3': 1 });
    // 60 across 2:1 is 40 and 20 exactly; make it awkward instead.
    const awkward = splitReputation({ ...streaming, reputationPool: 50 }, ['ans-s2', 'ans-s3'], {
      'ans-s2': 2,
      'ans-s3': 1,
    });
    expect(awards.reduce((s, a) => s + a.amount, 0)).toBe(60);
    expect(awkward.reduce((s, a) => s + a.amount, 0)).toBe(50);
  });

  it('pays nobody when only the agent answer is selected', () => {
    // The agent's suggestion can be marked as what fixed the problem, but there
    // is no person to award, so the pool is not spent.
    expect(splitReputation(streaming, ['ans-s1'], {})).toEqual([]);
  });

  it('excludes the agent from a split it is part of', () => {
    const awards = splitReputation(streaming, ['ans-s1', 'ans-s2'], {});
    expect(awards).toHaveLength(1);
    expect(awards[0].memberId).toBe('m-hana');
    expect(awards[0].amount).toBe(streaming.reputationPool);
  });
});

describe('agentCorrectionAwards', () => {
  it('pays a separate bonus for correcting the agent', () => {
    const awards = agentCorrectionAwards(streaming.answers);
    expect(awards).toEqual([
      {
        memberId: 'm-hana',
        amount: AGENT_CORRECTION_BONUS,
        reason: 'agent-corrected',
        detail: 'Corrected a suggested answer from the support agent',
      },
    ]);
  });

  it('pays nothing on a thread with no agent involvement', () => {
    expect(agentCorrectionAwards(shard.answers)).toEqual([]);
  });
});

describe('canAcceptSolution', () => {
  it('lets the person who asked accept', () => {
    expect(canAcceptSolution(shard, 'm-priya', false)).toBe(true);
  });

  it('lets a moderator accept on somebody else"s question', () => {
    expect(canAcceptSolution(streaming, 'm-priya', true)).toBe(true);
  });

  it('refuses an ordinary member on somebody else"s question', () => {
    expect(canAcceptSolution(streaming, 'm-kwame', false)).toBe(false);
  });
});
