/**
 * The in-server support agent.
 *
 * This runs on Supabase Edge Functions rather than in the browser, for two
 * reasons that are not really about convenience:
 *
 *   1. `TYPESAFE_API_KEY` is a secret. A Vite client bundles every `VITE_`
 *      variable into `dist/`, so a key shipped that way is public the moment the
 *      app is deployed, and anybody who opens the page can spend the
 *      community's quota. The key is set with `supabase secrets set` and never
 *      leaves this process.
 *
 *   2. The isolation between servers has to be enforced somewhere the client
 *      cannot reach. If the browser chose which knowledge articles went into the
 *      prompt, then a member of two servers would have a client capable of
 *      mixing them — by bug or by tampering. Here the server id is a parameter
 *      to `agent_corpus()`, a definer function that filters every row on it, so
 *      there is no request that reaches another server's knowledge base.
 *
 * Everything this function does with the database, it does as the caller: the
 * Supabase client is built from their Authorization header, so RLS applies to
 * it exactly as it would in the browser. The function holds one capability the
 * caller does not — the API key — and nothing else.
 */

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';

import {
  buildArticleCandidate,
  meetsFloor,
  selectArticles,
  verifyCitations,
  type Article,
  type ServerContext,
} from './corpus.ts';
import { buildJevSuggestion } from './responses.ts';
import {
  JEV_MODEL,
  callJevRouter,
  type JevRouterResult,
  type RouterState,
} from './router.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Kind = 'answer-question' | 'explain-code' | 'answer-message';

const KINDS: Kind[] = ['answer-question', 'explain-code', 'answer-message'];

interface AskBody {
  serverId: string;
  kind: Kind;
  questionId?: string;
  /** for answer-message: the space the agent was tagged in */
  spaceId?: string;
  /** for explain-code */
  code?: string;
  language?: string;
  lines?: [number, number];
}

interface ContextMessage {
  id: string;
  author_name: string;
  is_agent: boolean;
  body: string;
  sent_at: string;
}

interface RouterObservation {
  result: JevRouterResult | null;
  error: string | null;
  durationMs: number;
}

async function observeJevRouter(apiKey: string | undefined, state: RouterState): Promise<RouterObservation> {
  const started = performance.now();
  if (!apiKey) {
    return {
      result: null,
      error: 'TYPESAFE_API_KEY is not configured.',
      durationMs: 0,
    };
  }

  try {
    const result = await callJevRouter({ apiKey, state });
    return { result, error: null, durationMs: result.durationMs };
  } catch (cause) {
    return {
      result: null,
      error: cause instanceof Error ? cause.message.slice(0, 500) : 'Jev routing failed.',
      durationMs: Math.max(0, Math.round(performance.now() - started)),
    };
  }
}

async function recordRouterObservation(
  supabase: SupabaseClient,
  runId: string,
  observation: RouterObservation,
) {
  const { error } = await supabase.rpc('record_agent_router', {
    p_run: runId,
    p_model: observation.result?.model ?? JEV_MODEL,
    p_decision: observation.result?.decision ?? null,
    p_prompt_tokens: observation.result?.promptTokens ?? 0,
    p_response_tokens: observation.result?.responseTokens ?? 0,
    p_duration_ms: observation.durationMs,
    p_error: observation.error,
  });
  if (error) {
    // Do not turn an observability failure into a failed member-facing answer.
    console.error('Could not record Jev router observation', { code: error.code });
  }
}

/* ------------------------------------------------------------------ serve */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);

  const typesafeApiKey = Deno.env.get('TYPESAFE_API_KEY');
  if (!typesafeApiKey) {
    return json(
      { error: 'The agent is not configured. TYPESAFE_API_KEY is not set on this project.' },
      500,
    );
  }

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Not signed in' }, 401);

  // All retrieval runs as the caller, including knowledge and chat context.
  // The separate writer can only publish a checked, claimed run and telemetry.
  // The anon/publishable key only identifies the project; the caller's
  // Authorization header is what decides what may be read.
  const supabase: SupabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '',
    { global: { headers: { Authorization: authorization } } },
  );

  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) return json({ error: 'Not signed in' }, 401);

  const writer = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  let body: AskBody;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Malformed request' }, 400);
  }

  const { serverId, kind } = body;
  if (!serverId || !KINDS.includes(kind)) {
    return json({ error: 'serverId and a known kind are required' }, 400);
  }

  // Everything the request needs before the model, in one round trip rather
  // than five. These were sequential, which on a cold edge invocation was most
  // of the wait before the agent had even started thinking.
  const [agentRes, serverRes, contextRes] = await Promise.all([
    // The config, read under RLS: a server the caller is not in returns nothing.
    supabase.from('server_agents').select('*').eq('server_id', serverId).maybeSingle(),
    supabase.from('servers').select('name').eq('id', serverId).maybeSingle(),
    supabase.rpc('agent_server_context', { p_server: serverId }),
  ]);

  const agent = agentRes.data;
  if (agentRes.error) return json({ error: agentRes.error.message }, 400);
  if (!agent) return json({ error: 'No agent for that server' }, 404);
  if (!agent.enabled) return json({ error: 'This server has not turned its agent on' }, 409);

  const server = serverRes.data;
  let serverContext = (Array.isArray(contextRes.data) ? contextRes.data[0] : contextRes.data) as
    | ServerContext
    | undefined;

  // The question, if there is one. Bound to this server, so the answer cannot
  // be written onto a thread in a different one.
  let question: { id: string; title: string; body: string; code: unknown; space_id: string } | null = null;
  if (kind === 'answer-question') {
    if (!body.questionId) return json({ error: 'questionId is required' }, 400);
    const { data } = await supabase
      .from('support_questions')
      .select('id, title, body, code, space_id')
      .eq('id', body.questionId)
      .eq('server_id', serverId)
      .maybeSingle();
    if (!data) return json({ error: 'That question is not in this server' }, 404);
    question = data;
  }

  // The space, for a reply in chat. Bound to this server for the same reason
  // the question is: the reply must not land in a different community.
  let space: { id: string; name: string; topic: string | null } | null = null;
  if (kind === 'answer-message') {
    if (!body.spaceId) return json({ error: 'spaceId is required' }, 400);
    const { data } = await supabase
      .from('spaces')
      .select('id, name, topic')
      .eq('id', body.spaceId)
      .eq('server_id', serverId)
      .maybeSingle();
    if (!data) return json({ error: 'That space is not in this server' }, 404);
    space = data;
  }

  // Claims the rate-limit slot and checks the permission before anything is
  // spent. It raises rather than returning false, so the message is the
  // database's own.
  const { data: runId, error: claimError } = await supabase.rpc('claim_agent_run', {
    p_server: serverId,
    p_kind: kind,
    p_question: question?.id ?? null,
    p_space: space?.id ?? null,
  });
  if (claimError) return json({ error: claimError.message }, 429);

  const finish = (fields: Record<string, unknown>) =>
    writer.rpc('finish_agent_run', { p_run: runId, ...fields });

  try {
    // A chat reply needs the run of the conversation to make sense, so the tail
    // of that one space comes along. Same server, same space, fenced like
    // everything else a member wrote — and fetched alongside the corpus rather
    // than after it.
    const [corpusRes, contextMessagesRes] = await Promise.all([
      (space?.id ?? question?.space_id)
        ? supabase.rpc('agent_destination_corpus', { p_space: space?.id ?? question?.space_id, p_limit: 60 })
        : supabase.rpc('agent_corpus', { p_server: serverId, p_limit: 60 }),
      kind === 'answer-message' && space
        ? supabase.rpc('agent_space_context', { p_space: space.id, p_limit: 20 })
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (corpusRes.error) throw new Error(corpusRes.error.message);

    if(contextMessagesRes.error) throw new Error(contextMessagesRes.error.message);
    if(space?.id ?? question?.space_id) {
      const scoped=await supabase.rpc('agent_destination_context',{p_space:space?.id ?? question?.space_id});
      if(scoped.error)throw new Error(scoped.error.message);
      serverContext=Array.isArray(scoped.data)?scoped.data[0]:scoped.data;
    }
    const articles = (corpusRes.data ?? []) as Article[];
    const context = ((contextMessagesRes.data ?? []) as ContextMessage[]).slice().reverse();

    const memberRequest = kind === 'answer-question'
      ? `${question?.title ?? ''}\n${question?.body ?? ''}`
      : kind === 'answer-message'
        ? context.at(-1)?.body ?? ''
        : `${body.language ?? 'text'}\n${body.code ?? ''}`;
    const chosen = selectArticles(articles, memberRequest);
    const effectiveContext: ServerContext = {
      name: server?.name ?? serverContext?.name ?? 'this community',
      description: serverContext?.description ?? '',
      spaces: (serverContext?.spaces ?? []).slice(0, 40).map((candidate) => ({
        name: candidate.name.slice(0, 120),
        type: candidate.type.slice(0, 40),
        topic: candidate.topic?.slice(0, 500) ?? null,
      })),
      member_count: serverContext?.member_count ?? 0,
      article_count: serverContext?.article_count ?? articles.length,
    };
    const routerState: RouterState = {
      request_kind: kind,
      member_request: memberRequest.slice(0, 8_000),
      community: {
        name: effectiveContext.name,
        description: effectiveContext.description.slice(0, 1_500),
        agent_brief: (agent.system_prompt ?? '')
          .replaceAll('{agent}', agent.name)
          .replaceAll('{server}', effectiveContext.name)
          .slice(0, 2_000),
        spaces: effectiveContext.spaces,
        ...(space?.name ? { space_name: space.name } : {}),
        ...(space?.topic ? { space_topic: space.topic.slice(0, 500) } : {}),
      },
      candidate_articles: chosen.map((article) => buildArticleCandidate(article, memberRequest)),
    };

    // Jev only makes bounded choices. Saibi, not the model, turns those choices
    // into a reply using fixed templates and verbatim approved source excerpts.
    const routerObservation = await observeJevRouter(typesafeApiKey, routerState);
    await recordRouterObservation(writer, runId, routerObservation);
    const suggestion = routerObservation.result
      ? buildJevSuggestion({
        decision: routerObservation.result.decision,
        articles: routerState.candidate_articles,
        serverContext: effectiveContext,
        requestKind: kind,
      })
      : {
        answered: false as const,
        confidence: 'low' as const,
        body: 'I’m having trouble sorting that request right now. Please try again or ask a community moderator.',
        article_ids: [],
      };

    // Checked against what Jev actually evaluated, not the whole corpus.
    const cited = verifyCitations(suggestion.article_ids, chosen);
    const willAnswer = suggestion.answered && meetsFloor(suggestion.confidence, agent.confidence_floor);

    await finish({
      p_model: routerObservation.result?.model ?? JEV_MODEL,
      p_article_ids: cited,
      p_confidence: suggestion.confidence,
      p_answered: willAnswer,
      p_prompt_tokens: routerObservation.result?.promptTokens ?? 0,
      p_response_tokens: routerObservation.result?.responseTokens ?? 0,
      p_error: routerObservation.error,
    });

    if (kind === 'explain-code') {
      return json({
        answered: willAnswer,
        confidence: suggestion.confidence,
        body: suggestion.body,
        articleIds: cited,
      });
    }

    // Tagged in chat. When it has nothing, it says so in the space rather than
    // leaving the person who addressed it staring at silence — the one place
    // declining quietly would read as the agent being broken.
    if (kind === 'answer-message') {
      // In chat the selected template or approved source excerpt is the reply,
      // whatever its confidence.
      // The floor exists to stop a shaky answer being posted as a *solution* in
      // the forum; applying it here meant "hello, what is this server?" — which
      // no knowledge base article was ever going to cover — came back as "I
      // could not find that in the knowledge base" with the real answer thrown
      // away. Only a genuinely empty response falls back.
      const reply =
        suggestion.body.trim() ||
        'Sorry — I could not come up with anything useful for that one.';

      const { data: message, error: messageError } = await writer.rpc('post_agent_output', {
        p_run: runId, p_body: reply, p_confidence: suggestion.confidence, p_articles: cited,
      });
      if (messageError) throw new Error(messageError.message);

      return json({ answered: willAnswer, confidence: suggestion.confidence, message });
    }

    if (!willAnswer) {
      return json({
        answered: false,
        confidence: suggestion.confidence,
        reason:
          routerObservation.error
            ? 'The structured agent could not classify this request.'
            : articles.length === 0
            ? 'This server\'s knowledge base is empty, so the agent has nothing to answer from.'
            : suggestion.answered
              ? `The agent was only ${suggestion.confidence} confident, and this server asks for ${agent.confidence_floor}.`
              : 'Sib could not match this question to an approved community source with enough confidence.',
      });
    }

    // The writer verifies the run and rechecks access before publishing as Sib.
    const { data: answer, error: answerError } = await writer.rpc('post_agent_output', {
      p_run: runId, p_body: suggestion.body, p_confidence: suggestion.confidence, p_articles: cited,
    });
    if (answerError) throw new Error(answerError.message);

    return json({ answered: true, confidence: suggestion.confidence, answer });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'The agent failed.';
    await finish({
      p_model: JEV_MODEL,
      p_article_ids: [],
      p_confidence: null,
      p_answered: false,
      p_prompt_tokens: 0,
      p_response_tokens: 0,
      p_error: message.slice(0, 500),
    });
    return json({ error: message }, 502);
  }
});
