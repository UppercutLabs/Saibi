import type { ArticleCandidate, ServerContext, Suggestion } from './corpus.ts';
import type { RouterDecision, RouterState } from './router.ts';

const MAX_EXCERPT_CHARS = 650;
const MAX_SOURCES = 2;

const confidenceFrom = (score: number): Suggestion['confidence'] =>
  score >= 0.8 ? 'high' : score >= 0.55 ? 'medium' : 'low';

const markdownInline = (value: string) => value.replace(/[\\`*_{}[\]()<>#+.!|]/g, '\\$&');

export function articleExcerpt(article: ArticleCandidate): string {
  const text = (article.body.trim() || article.summary.trim()).replace(/\s+/g, ' ');
  if (text.length <= MAX_EXCERPT_CHARS) return text;

  const shortened = text.slice(0, MAX_EXCERPT_CHARS - 1);
  const lastSpace = shortened.lastIndexOf(' ');
  return `${shortened.slice(0, lastSpace > 400 ? lastSpace : shortened.length).trimEnd()}…`;
}

function sourcedSuggestion(
  decision: RouterDecision,
  articles: ArticleCandidate[],
  requestKind: RouterState['request_kind'],
): Suggestion | null {
  const byId = new Map(articles.map((article) => [article.id, article]));
  const selected = decision.articleRelevance
    .filter((candidate) => candidate.probability >= 0.5 && byId.has(candidate.id))
    .sort((a, b) => b.probability - a.probability)
    .slice(0, MAX_SOURCES)
    .map((candidate) => ({ ...candidate, article: byId.get(candidate.id)! }))
    .filter(({ article }) => articleExcerpt(article).length > 0);

  if (selected.length === 0) return null;

  const answerable = decision.knowledgeAnswerable >= 0.5;
  const score = Math.min(
    decision.knowledgeAnswerable,
    Math.max(...selected.map((candidate) => candidate.probability)),
  );
  const heading = requestKind === 'explain-code'
    ? 'I can’t generate a new code explanation, but I found these approved community notes:'
    : answerable
      ? 'Here’s what the community’s approved knowledge base says:'
      : 'I couldn’t verify a complete answer, but this is the closest approved source I found:';
  const blocks = selected.map(({ article }) =>
    `**${markdownInline(article.title)}**\n\n> ${articleExcerpt(article)}`
  );

  return {
    answered: requestKind !== 'explain-code' && answerable,
    confidence: confidenceFrom(score),
    body: [heading, ...blocks].join('\n\n'),
    article_ids: selected.map(({ article }) => article.id),
  };
}

function navigationSuggestion(
  decision: RouterDecision,
  context: ServerContext,
): Suggestion {
  const space = decision.spaceIndex === null ? null : context.spaces[decision.spaceIndex];

  if (decision.navigationKind === 'specific_space' && space) {
    const topic = space.topic?.trim();
    return {
      answered: true,
      confidence: confidenceFrom(Math.min(decision.intentConfidence, decision.spaceConfidence)),
      body: `Try **#${markdownInline(space.name)}**${topic ? ` — ${topic}` : '.'}`,
      article_ids: [],
    };
  }

  const description = context.description.trim();
  return {
    answered: true,
    confidence: confidenceFrom(decision.intentConfidence),
    body: description
      ? `**${markdownInline(context.name)}** — ${description}`
      : `You’re in **${markdownInline(context.name)}**. I can help you find the right space or an approved knowledge-base article.`,
    article_ids: [],
  };
}

export function buildJevSuggestion(input: {
  decision: RouterDecision;
  articles: ArticleCandidate[];
  serverContext: ServerContext;
  requestKind: RouterState['request_kind'];
}): Suggestion {
  const { decision, articles, serverContext, requestKind } = input;

  if (
    decision.intent === 'moderation_or_sensitive'
    || (decision.safetyScore >= 1.5 && decision.safetyConfidence >= 0.5)
  ) {
    return {
      answered: false,
      confidence: confidenceFrom(decision.safetyConfidence),
      body: 'This needs a person’s attention. Please contact a community moderator; I won’t guess or handle a sensitive report automatically.',
      article_ids: [],
    };
  }

  if (
    decision.intent === 'community_navigation'
    || decision.navigationKind !== 'neither'
  ) {
    return navigationSuggestion(decision, serverContext);
  }

  const sourced = sourcedSuggestion(decision, articles, requestKind);
  if (sourced) return sourced;

  if (requestKind === 'explain-code') {
    return {
      answered: false,
      confidence: 'low',
      body: 'I can’t generate a fresh code explanation. I can only surface approved community documentation, and I couldn’t match this code to a source.',
      article_ids: [],
    };
  }

  if (decision.intent === 'casual_conversation') {
    const body = decision.socialKind === 'thanks'
      ? 'You’re welcome! I can help you find the right community space or an approved knowledge-base answer.'
      : decision.socialKind === 'farewell'
        ? 'See you around!'
        : `Hi! I’m Sib, the support agent for **${markdownInline(serverContext.name)}**. I can help you find the right space or an approved knowledge-base answer.`;
    return {
      answered: true,
      confidence: confidenceFrom(decision.intentConfidence),
      body,
      article_ids: [],
    };
  }

  if (decision.intent === 'action_request') {
    return {
      answered: false,
      confidence: confidenceFrom(decision.intentConfidence),
      body: 'I can help find instructions, but I can’t carry out that action from chat yet. A community member or moderator will need to take it from here.',
      article_ids: [],
    };
  }

  return {
    answered: false,
    confidence: 'low',
    body: 'I couldn’t match that to an approved community source. Please ask a community member or moderator so I don’t guess.',
    article_ids: [],
  };
}
