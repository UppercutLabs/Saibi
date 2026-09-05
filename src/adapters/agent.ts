/**
 * The in-server support agent.
 *
 * Nothing here talks to Google. The client asks the `agent` Edge Function,
 * which holds the API key and — more importantly — decides which knowledge base
 * the question is answered from. Putting that decision in the browser would
 * make the isolation between servers a client-side promise; a member of two
 * communities would be running the code that chooses whether their questions
 * cross over.
 *
 * See `supabase/functions/agent/index.ts`.
 */

import { supabase } from '../lib/supabase';
import { DEFAULT_SYSTEM_PROMPT } from './agentPrompt';
import type { AgentConfidence, ID, Message, ServerAgent, SupportAnswer } from '../types/domain';
import { mapMessage, type MessageRow } from './communityMap';
import { mapAnswer, type AnswerRow } from './support';

/** Saibi's fixed in-server agent. Owners configure behaviour, not identity. */
export const SIB_NAME = 'Sib';
export const SIB_HANDLE = 'sib';
export const SIB_AVATAR_URL = '/sib/avatar.webp';

export interface ServerAgentRow {
  server_id: string;
  enabled: boolean;
  name: string;
  handle?: string | null;
  system_prompt?: string | null;
  avatar_url?: string | null;
  answer_mode: string;
  confidence_floor: string;
  hourly_limit: number;
  updated_at: string;
}

export function mapServerAgent(row: ServerAgentRow): ServerAgent {
  return {
    serverId: row.server_id,
    enabled: row.enabled,
    // Identity is platform-owned. DB columns remain for compatibility but are
    // ignored so a customised row cannot surface as a different face.
    name: SIB_NAME,
    handle: SIB_HANDLE,
    avatarUrl: SIB_AVATAR_URL,
    systemPrompt: row.system_prompt ?? DEFAULT_SYSTEM_PROMPT,
    answerMode: row.answer_mode === 'automatic' ? 'automatic' : 'on-request',
    confidenceFloor: (['low', 'medium', 'high'].includes(row.confidence_floor)
      ? row.confidence_floor
      : 'medium') as AgentConfidence,
    hourlyLimit: row.hourly_limit,
    updatedAt: row.updated_at,
  };
}

export async function loadServerAgents(serverIds: ID[]): Promise<Record<ID, ServerAgent>> {
  if (serverIds.length === 0) return {};
  const { data, error } = await supabase
    .from('server_agents')
    .select('*')
    .in('server_id', serverIds);
  if (error) throw error;
  return Object.fromEntries(
    ((data ?? []) as ServerAgentRow[]).map((row) => [row.server_id, mapServerAgent(row)]),
  );
}

/**
 * Saves a server's agent config.
 *
 * An upsert rather than an update: the row is normally created with the server,
 * but a server that predates the agent migration's backfill — or one whose row
 * was deleted — would otherwise leave the panel with nothing to write to and no
 * way to turn the agent on at all.
 */
export async function updateServerAgent(
  serverId: ID,
  patch: Partial<
    Pick<ServerAgent, 'enabled' | 'systemPrompt' | 'answerMode' | 'confidenceFloor' | 'hourlyLimit'>
  >,
): Promise<ServerAgent> {
  const row: Record<string, unknown> = {
    server_id: serverId,
    updated_at: new Date().toISOString(),
    // Always re-assert platform identity so old custom rows cannot stick.
    name: SIB_NAME,
    handle: SIB_HANDLE,
    avatar_url: null,
  };
  if (patch.enabled !== undefined) row.enabled = patch.enabled;
  if (patch.systemPrompt !== undefined) row.system_prompt = patch.systemPrompt;
  if (patch.answerMode !== undefined) row.answer_mode = patch.answerMode;
  if (patch.confidenceFloor !== undefined) row.confidence_floor = patch.confidenceFloor;
  if (patch.hourlyLimit !== undefined) row.hourly_limit = patch.hourlyLimit;

  const { data, error } = await supabase
    .from('server_agents')
    .upsert(row, { onConflict: 'server_id' })
    .select('*')
    .single();
  if (error) throw error;
  return mapServerAgent(data as ServerAgentRow);
}

/** The shape a server starts from before anybody has configured its agent. */
export function defaultServerAgent(serverId: ID): ServerAgent {
  return {
    serverId,
    enabled: false,
    name: SIB_NAME,
    handle: SIB_HANDLE,
    avatarUrl: SIB_AVATAR_URL,
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    answerMode: 'on-request',
    confidenceFloor: 'medium',
    hourlyLimit: 60,
    updatedAt: new Date().toISOString(),
  };
}

/* -------------------------------------------------------------- asking it */

/**
 * An Edge Function reports a refusal as a 4xx with a message rather than as a
 * thrown transport error, so the body is read either way and the message the
 * database wrote — "this server has reached its hourly limit", "asking the
 * agent needs the Ask the agent permission" — is what reaches the member.
 */
/**
 * The function's own ceiling is 40s on the model call plus its round trips. This
 * is the client's backstop for the case where the response never arrives at
 * all — a dropped connection, a cold start that never finishes — so a member is
 * never left watching a spinner with nothing behind it.
 */
const REQUEST_TIMEOUT_MS = 60_000;

async function invoke<T>(payload: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('agent', {
    body: payload,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('The agent did not answer in time. Try again in a moment.');
    }
    // supabase-js hides the response body behind the error for non-2xx, so it
    // is pulled back out; otherwise every failure reads "Edge Function returned
    // a non-2xx status code", which tells nobody anything.
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
      try {
        const body = await context.json();
        if (body?.error) throw new Error(body.error);
      } catch (parsed) {
        if (parsed instanceof Error && parsed.message !== 'Unexpected end of JSON input') {
          throw parsed;
        }
      }
    }
    throw error;
  }

  if (data && typeof data === 'object' && 'error' in data) {
    throw new Error(String((data as { error: unknown }).error));
  }
  return data as T;
}

export interface AnswerResult {
  answered: boolean;
  confidence: AgentConfidence;
  /** present when it answered; already persisted as an agent answer row */
  answer?: SupportAnswer;
  /** present when it declined */
  reason?: string;
}

/**
 * Asks the server's agent to answer a question.
 *
 * When it answers, the row is already written — by the Edge Function, as the
 * caller, under the same policy a member's answer uses — so the thread only has
 * to render what comes back. When it declines, nothing is written: a thread
 * with no answer is more honest than one carrying a shrug.
 */
export async function askAgentForAnswer(input: {
  serverId: ID;
  questionId: ID;
}): Promise<AnswerResult> {
  const result = await invoke<{
    answered: boolean;
    confidence: AgentConfidence;
    answer?: AnswerRow;
    reason?: string;
  }>({
    serverId: input.serverId,
    kind: 'answer-question',
    questionId: input.questionId,
  });

  return {
    answered: result.answered,
    confidence: result.confidence,
    reason: result.reason,
    answer: result.answer ? mapAnswer(result.answer, []) : undefined,
  };
}

/**
 * The agent was tagged in a space, so it replies there.
 *
 * Unlike the forum, a reply is always written — even when the agent has
 * nothing. Somebody addressed it by name in a room full of people; going quiet
 * would read as the thing being broken rather than as an honest "I don't know".
 */
export async function askAgentInSpace(input: {
  serverId: ID;
  spaceId: ID;
}): Promise<{ answered: boolean; confidence: AgentConfidence; message: Message }> {
  const result = await invoke<{
    answered: boolean;
    confidence: AgentConfidence;
    message: MessageRow;
  }>({
    serverId: input.serverId,
    kind: 'answer-message',
    spaceId: input.spaceId,
  });

  return {
    answered: result.answered,
    confidence: result.confidence,
    message: mapMessage(result.message),
  };
}

/** Inline "Ask the agent" on a code block. Nothing is written for this one. */
export async function askAgentAboutCode(input: {
  serverId: ID;
  code: string;
  language: string;
  lines?: [number, number];
}): Promise<{ body: string; confidence: AgentConfidence; articleIds: ID[] }> {
  const result = await invoke<{
    body: string;
    confidence: AgentConfidence;
    articleIds: ID[];
  }>({
    serverId: input.serverId,
    kind: 'explain-code',
    code: input.code,
    language: input.language,
    lines: input.lines,
  });

  return {
    body: result.body,
    confidence: result.confidence,
    articleIds: result.articleIds ?? [],
  };
}
