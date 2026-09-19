/**
 * The support and reputation loop.
 *
 * The canvas calls the support agent the first priority and builds the whole
 * recognition system on top of the loop below. Everything here was previously
 * fixtures and a toast saying posting was mocked.
 */

import { supabase } from '../lib/supabase';
import type {
  AgentAuthor,
  CodeAttachment,
  ID,
  KnowledgeArticle,
  QuestionStatus,
  SupportAnswer,
  SupportQuestion,
} from '../types/domain';

export interface QuestionRow {
  feedback_status?: SupportQuestion['feedbackStatus'];
  team_response?:string;
  shipped_update_id?:string|null;
  id: string;
  space_id: string;
  server_id: string;
  author_id: string;
  title: string;
  body: string;
  tags: string[] | null;
  status: string;
  reputation_pool: number;
  views: number;
  promoted_article_id: string | null;
  code: CodeAttachment | null;
  created_at: string;
}

export interface AnswerRow {
  id: string;
  question_id: string;
  author_id: string | null;
  body: string;
  is_agent: boolean;
  agent_kind: string | null;
  agent_confidence: string | null;
  marked_as_solution: boolean;
  awarded_reputation: number;
  corrects_answer_id: string | null;
  code: CodeAttachment | null;
  /** knowledge-base articles an agent answer drew on; empty for a person */
  source_article_ids?: string[] | null;
  created_at: string;
}

export interface HelpfulRow {
  answer_id: string;
  user_id: string;
}

const STATUSES: QuestionStatus[] = ['open', 'answered', 'solved'];

/**
 * The agent behind an answer.
 *
 * `name` is the generic fallback: the display name is the server's own
 * `server_agents.name`, which the thread resolves live so renaming the agent
 * renames it on every answer it has ever written rather than only on new ones.
 */
function mapAgent(row: AnswerRow): AgentAuthor | undefined {
  if (!row.is_agent) return undefined;
  const kind = row.agent_kind ?? 'support';
  const confidence = row.agent_confidence ?? 'medium';
  return {
    kind: (['support', 'connector', 'host', 'insights'].includes(kind)
      ? kind
      : 'support') as AgentAuthor['kind'],
    name: 'Support agent',
    confidence: (['high', 'medium', 'low'].includes(confidence)
      ? confidence
      : 'medium') as AgentAuthor['confidence'],
    sourceArticleIds: row.source_article_ids ?? [],
  };
}

export function mapAnswer(row: AnswerRow, helpfulBy: ID[]): SupportAnswer {
  return {
    id: row.id,
    questionId: row.question_id,
    authorId: row.author_id,
    agent: mapAgent(row),
    body: row.body,
    code: row.code ?? undefined,
    createdAt: row.created_at,
    helpfulMemberIds: helpfulBy,
    markedAsSolution: row.marked_as_solution,
    awardedReputation: row.awarded_reputation,
    correctsAnswerId: row.corrects_answer_id ?? undefined,
  };
}

export function mapQuestion(row: QuestionRow, answers: SupportAnswer[]): SupportQuestion {
  return {
    id: row.id,
    spaceId: row.space_id,
    feedbackStatus:row.feedback_status,
    teamResponse:row.team_response,
    shippedUpdateId:row.shipped_update_id??undefined,
    authorId: row.author_id,
    title: row.title,
    body: row.body,
    code: row.code ?? undefined,
    tags: row.tags ?? [],
    createdAt: row.created_at,
    status: (STATUSES.includes(row.status as QuestionStatus)
      ? row.status
      : 'open') as QuestionStatus,
    reputationPool: row.reputation_pool,
    answers,
    views: row.views,
    promotedArticleId: row.promoted_article_id ?? undefined,
  };
}

/* ----------------------------------------------------------------- reads */

export async function loadSupport(serverIds: ID[]): Promise<SupportQuestion[]> {
  if (serverIds.length === 0) return [];

  const { data: questionData, error: questionError } = await supabase
    .from('support_questions')
    .select('*')
    .in('server_id', serverIds)
    .order('created_at', { ascending: false });
  if (questionError) throw questionError;

  const questions = (questionData ?? []) as QuestionRow[];
  if (questions.length === 0) return [];

  const questionIds = questions.map((question) => question.id);
  const { data: answerData, error: answerError } = await supabase
    .from('support_answers')
    .select('*')
    .in('question_id', questionIds)
    .order('created_at');
  if (answerError) throw answerError;

  const answers = (answerData ?? []) as AnswerRow[];
  const answerIds = answers.map((answer) => answer.id);

  const helpful = answerIds.length
    ? await supabase.from('answer_helpful').select('*').in('answer_id', answerIds)
    : { data: [] as HelpfulRow[], error: null };
  if (helpful.error) throw helpful.error;

  const helpfulByAnswer = new Map<string, ID[]>();
  for (const row of (helpful.data ?? []) as HelpfulRow[]) {
    helpfulByAnswer.set(row.answer_id, [...(helpfulByAnswer.get(row.answer_id) ?? []), row.user_id]);
  }

  const answersByQuestion = new Map<string, SupportAnswer[]>();
  for (const row of answers) {
    const mapped = mapAnswer(row, helpfulByAnswer.get(row.id) ?? []);
    answersByQuestion.set(row.question_id, [
      ...(answersByQuestion.get(row.question_id) ?? []),
      mapped,
    ]);
  }

  return questions.map((question) =>
    mapQuestion(question, answersByQuestion.get(question.id) ?? []),
  );
}

/* ---------------------------------------------------------------- writes */

export async function askQuestion(input: {
  spaceId: ID;
  serverId: ID;
  authorId: ID;
  title: string;
  body: string;
  tags: string[];
  reputationPool: number;
  code?: CodeAttachment;
}): Promise<SupportQuestion> {
  const { data, error } = await supabase
    .from('support_questions')
    .insert({
      space_id: input.spaceId,
      server_id: input.serverId,
      author_id: input.authorId,
      title: input.title,
      body: input.body,
      tags: input.tags,
      reputation_pool: input.reputationPool,
      code: input.code ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapQuestion(data as QuestionRow, []);
}

export async function postAnswer(input: {
  questionId: ID;
  authorId: ID | null;
  body: string;
  code?: CodeAttachment;
  agent?: { kind: string; confidence: string };
  correctsAnswerId?: ID;
}): Promise<SupportAnswer> {
  const { data, error } = await supabase
    .from('support_answers')
    .insert({
      question_id: input.questionId,
      author_id: input.authorId,
      body: input.body,
      code: input.code ?? null,
      is_agent: Boolean(input.agent),
      agent_kind: input.agent?.kind ?? null,
      agent_confidence: input.agent?.confidence ?? null,
      corrects_answer_id: input.correctsAnswerId ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapAnswer(data as AnswerRow, []);
}

/** Helpful is a signal, not a vote: there is no way to express the opposite. */
export async function setHelpful(answerId: ID, memberId: ID, helpful: boolean): Promise<void> {
  if (helpful) {
    const { error } = await supabase
      .from('answer_helpful')
      .insert({ answer_id: answerId, user_id: memberId });
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from('answer_helpful')
    .delete()
    .eq('answer_id', answerId)
    .eq('user_id', memberId);
  if (error) throw error;
}

/**
 * Marking, splitting the pool, moving the scores and writing the ledger happen
 * together or not at all, so this is one call rather than four.
 */
export async function acceptSolutions(
  questionId: ID,
  awards: { answerId: ID; amount: number }[],
): Promise<void> {
  const { error } = await supabase.rpc('accept_solutions', {
    p_question: questionId,
    p_awards: awards.map((award) => ({ answer_id: award.answerId, amount: award.amount })),
  });
  if (error) throw error;
}

/** Never automatic: a moderator promotes an answer explicitly, and this records who. */
export async function promoteAnswer(input: {
  answerId: ID;
  title: string;
  summary: string;
  body: string;
}): Promise<ID> {
  const { data, error } = await supabase.rpc('promote_answer', {
    p_answer: input.answerId,
    p_title: input.title,
    p_summary: input.summary,
    p_body: input.body,
  });
  if (error) throw error;
  return data as ID;
}

export async function deleteQuestion(questionId: ID): Promise<void> {
  const { error } = await supabase.from('support_questions').delete().eq('id', questionId);
  if (error) throw error;
}

export async function updateArticle(
  articleId: ID,
  patch: { title?: string; summary?: string; body?: string; tags?: string[] },
): Promise<void> {
  const { error } = await supabase.from('knowledge_articles').update(patch).eq('id', articleId);
  if (error) throw error;
}

export async function deleteArticle(articleId: ID): Promise<void> {
  const { error } = await supabase.from('knowledge_articles').delete().eq('id', articleId);
  if (error) throw error;
}

export type { KnowledgeArticle };

export async function loadQuestion(id: ID): Promise<SupportQuestion | null> {
  const { data: q,error } = await supabase.from('support_questions').select('*').eq('id',id).maybeSingle();
  if (error) throw error;
  if (!q) return null;
  const { data: answers,error: answerError } = await supabase.from('support_answers').select('*').eq('question_id',id).order('created_at');
  if (answerError) throw answerError;
  const ids=(answers ?? []).map((a) => a.id);
  const helpful=ids.length ? await supabase.from('answer_helpful').select('*').in('answer_id',ids) : { data: [],error:null };
  if (helpful.error) throw helpful.error;
  return mapQuestion(q, (answers ?? []).map((a) => mapAnswer(a,(helpful.data ?? []).filter((h) => h.answer_id===a.id).map((h) => h.user_id))));
}
