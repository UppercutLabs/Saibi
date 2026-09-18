import { describe, expect, it } from 'vitest';

import type { Article, ServerContext } from './corpus.ts';
import { articleExcerpt, buildJevSuggestion } from './responses.ts';
import type { RouterDecision } from './router.ts';

const articles: Article[] = [
  { id: 'kb-1', title: 'Bug reports', summary: 'Post reproducible bugs in the help forum.', body: 'Longer body.' },
  { id: 'kb-2', title: 'Events', summary: 'Weekly calls happen on Fridays.', body: 'Longer body.' },
];

const serverContext: ServerContext = {
  name: 'Saibi',
  description: 'a community for building Saibi.',
  spaces: [
    { name: 'general', type: 'chat', topic: 'General conversation' },
    { name: 'help-forum', type: 'forum', topic: 'Ask for technical help' },
  ],
  member_count: 4,
  article_count: 2,
};

const decision = (patch: Partial<RouterDecision> = {}): RouterDecision => ({
  mode: 'active',
  intent: 'knowledge_question',
  intentConfidence: 0.9,
  socialKind: 'other',
  navigationKind: 'neither',
  spaceIndex: null,
  spaceConfidence: 0,
  requiresFreeformReply: 0.2,
  knowledgeAnswerable: 0.91,
  safetyScore: 0,
  safetyConfidence: 0.9,
  complexityScore: 0.2,
  complexityConfidence: 0.9,
  relevantArticleIds: ['kb-1'],
  articleRelevance: [
    { id: 'kb-1', probability: 0.95 },
    { id: 'kb-2', probability: 0.1 },
  ],
  ...patch,
});

describe('Jev response templates', () => {
  it('renders approved source text without generating an answer', () => {
    expect(buildJevSuggestion({
      decision: decision(),
      articles,
      serverContext,
      requestKind: 'answer-message',
    })).toEqual({
      answered: true,
      confidence: 'high',
      body: 'Here’s what the community’s approved knowledge base says:\n\n**Bug reports**\n\n> Post reproducible bugs in the help forum.',
      article_ids: ['kb-1'],
    });
  });

  it('routes navigation to a Jev-selected space', () => {
    const suggestion = buildJevSuggestion({
      decision: decision({
        intent: 'community_navigation',
        navigationKind: 'specific_space',
        spaceIndex: 1,
        spaceConfidence: 0.94,
      }),
      articles,
      serverContext,
      requestKind: 'answer-message',
    });
    expect(suggestion.body).toBe('Try **#help-forum** — Ask for technical help');
    expect(suggestion.answered).toBe(true);
  });

  it('escalates sensitive requests before exposing sources', () => {
    const suggestion = buildJevSuggestion({
      decision: decision({ intent: 'moderation_or_sensitive', safetyScore: 2 }),
      articles,
      serverContext,
      requestKind: 'answer-message',
    });
    expect(suggestion.answered).toBe(false);
    expect(suggestion.article_ids).toEqual([]);
    expect(suggestion.body).toContain('community moderator');
  });

  it('does not pretend that approved notes are a generated code explanation', () => {
    const suggestion = buildJevSuggestion({
      decision: decision({ intent: 'technical_help' }),
      articles,
      serverContext,
      requestKind: 'explain-code',
    });
    expect(suggestion.answered).toBe(false);
    expect(suggestion.body).toContain('approved community notes');
  });

  it('uses bounded excerpts and prefers the human-written summary', () => {
    expect(articleExcerpt(articles[0])).toBe(articles[0].summary);
    expect(articleExcerpt({ ...articles[0], summary: '', body: 'x'.repeat(800) }).length).toBeLessThanOrEqual(650);
  });
});
