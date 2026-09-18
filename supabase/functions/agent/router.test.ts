import { describe, expect, it } from 'vitest';

import { JEV_MODEL, buildJevRequest, parseJevResponse, type RouterState } from './router.ts';

const state: RouterState = {
  request_kind: 'answer-message',
  member_request: 'Where should I report a bug?',
  community: {
    name: 'Saibi',
    description: 'A community platform.',
    space_name: 'general',
    spaces: [
      { name: 'general', type: 'chat', topic: 'General conversation' },
      { name: 'help-forum', type: 'forum', topic: 'Technical help' },
    ],
  },
  candidate_articles: [
    { id: 'a-1', title: 'Reporting bugs', summary: 'Use help forum', body: 'Open a thread.' },
    { id: 'a-2', title: 'Events', summary: 'Weekly calls', body: 'Calls happen Fridays.' },
  ],
};

describe('Jev router', () => {
  it('asks bounded routing questions and one relevance question per candidate', () => {
    const request = buildJevRequest(state);
    expect(request.model).toBe(JEV_MODEL);
    expect(request.questions.intent.type).toBe('choice');
    expect(request.questions.space_match.criteria.space_1).toContain('#help-forum');
    expect(request.questions.article_0_relevant.type).toBe('noul');
    expect(request.questions.article_1_relevant.type).toBe('noul');
    expect(JSON.stringify(request)).not.toContain('API_KEY');
  });

  it('normalises provider output into safe, content-free telemetry', () => {
    const parsed = parseJevResponse({
      model: 'jev-1.13.0',
      answers: {
        intent: { choice: 'community_navigation', confidence: 0.92 },
        social_kind: { choice: 'other', confidence: 0.8 },
        navigation_kind: { choice: 'specific_space', confidence: 0.91 },
        space_match: { choice: 'space_1', confidence: 0.89 },
        requires_freeform_reply: { noul: 0.73 },
        knowledge_answerable: { noul: 0.88 },
        safety: { score: 0.1, confidence: 0.9 },
        complexity: { score: 0.4, confidence: 0.81 },
        article_0_relevant: { noul: 0.97 },
        article_1_relevant: { noul: 0.12 },
      },
      usage: { input_tokens: 412.9, output_tokens: 21 },
    }, state);

    expect(parsed.decision).toEqual({
      mode: 'active',
      intent: 'community_navigation',
      intentConfidence: 0.92,
      socialKind: 'other',
      navigationKind: 'specific_space',
      spaceIndex: 1,
      spaceConfidence: 0.89,
      requiresFreeformReply: 0.73,
      knowledgeAnswerable: 0.88,
      safetyScore: 0.1,
      safetyConfidence: 0.9,
      complexityScore: 0.4,
      complexityConfidence: 0.81,
      relevantArticleIds: ['a-1'],
      articleRelevance: [
        { id: 'a-1', probability: 0.97 },
        { id: 'a-2', probability: 0.12 },
      ],
    });
    expect(parsed.promptTokens).toBe(412);
    expect(JSON.stringify(parsed.decision)).not.toContain(state.member_request);
  });

  it('fails closed to an unknown intent and clamps malformed numeric fields', () => {
    const parsed = parseJevResponse({
      answers: {
        intent: { choice: 'invented', confidence: 4 },
        requires_freeform_reply: { noul: -2 },
        knowledge_answerable: { noul: 'yes' },
        safety: { score: 99, confidence: Number.NaN },
        complexity: { score: -5, confidence: 2 },
      },
    }, state);

    expect(parsed.decision.intent).toBe('other');
    expect(parsed.decision.intentConfidence).toBe(1);
    expect(parsed.decision.requiresFreeformReply).toBe(0);
    expect(parsed.decision.knowledgeAnswerable).toBe(0);
    expect(parsed.decision.safetyScore).toBe(2);
    expect(parsed.decision.safetyConfidence).toBe(0);
    expect(parsed.decision.complexityScore).toBe(0);
    expect(parsed.decision.complexityConfidence).toBe(1);
    expect(parsed.decision.spaceIndex).toBeNull();
    expect(parsed.decision.socialKind).toBe('other');
  });
});
