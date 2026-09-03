import type { KnowledgeArticle, SupportQuestion } from '../types/domain';

/**
 * The support forum.
 *
 * Two threads are deliberately left unresolved so the prototype can be driven:
 * `q-streaming` is authored by someone else (the signed-in member acts as a
 * moderator there, using `solution.markAny`), and `q-shard` is authored by the
 * signed-in member (acting as the asker). Both routes to accepting a solution
 * are therefore reachable without editing data.
 */
export const supportQuestions: SupportQuestion[] = [
  {
    id: 'q-streaming',
    spaceId: 'sp-help',
    authorId: 'm-zainab',
    title: 'Streaming responses stall after roughly forty chunks',
    body: "I am streaming a run to a browser over server-sent events. It works, then stalls somewhere around the fortieth chunk and never recovers. No error, no closed connection, the run just sits there.\n\nRuntime is 0.9.0-rc.1, Node 22, single worker. The trace shows the step is still open. If I remove the browser and drain the stream in a script it completes every time, which makes me think it is me and not the runtime.",
    code: {
      filename: 'server/stream.ts',
      language: 'typescript',
      startLine: 12,
      code: `app.get("/run/:id/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");

  const run = hermes.run(agent, { input: req.query.q });

  for await (const chunk of run.stream()) {
    res.write(\`data: \${JSON.stringify(chunk)}\\n\\n\`);
  }

  res.end();
});`,
    },
    tags: ['streaming', 'runtime', 'node'],
    createdAt: '2026-09-03T06:48:00Z',
    status: 'answered',
    reputationPool: 60,
    views: 214,
    answers: [
      {
        id: 'ans-s1',
        questionId: 'q-streaming',
        authorId: null,
        agent: {
          kind: 'support',
          name: 'Hermes Support',
          confidence: 'medium',
          sourceArticleIds: ['kb-partial-output'],
        },
        createdAt: '2026-09-03T06:49:00Z',
        body: "This looks like backpressure. `res.write` returns `false` once the socket buffer is full, and the loop above ignores it, so the runtime keeps producing chunks that Node queues in memory until the stream stops making progress.\n\nAwait the drain event before continuing:\n\nYou can also raise the internal buffer with `hermes.run(agent, { streamHighWaterMark: 0 })` to disable buffering entirely.",
        code: {
          filename: 'server/stream.ts',
          language: 'typescript',
          startLine: 16,
          code: `for await (const chunk of run.stream()) {
  const ok = res.write(\`data: \${JSON.stringify(chunk)}\\n\\n\`);
  if (!ok) await once(res, "drain");
}`,
        },
        helpfulMemberIds: ['m-theo', 'm-kwame'],
        markedAsSolution: false,
        awardedReputation: 0,
      },
      {
        id: 'ans-s2',
        questionId: 'q-streaming',
        authorId: 'm-hana',
        correctsAnswerId: 'ans-s1',
        createdAt: '2026-09-03T07:22:00Z',
        body: "The drain half is right and it is the actual fix. The second half is not: there is no `streamHighWaterMark` option, on any version. I checked the 0.9 branch before posting in case it landed recently.\n\nWhat you probably want alongside the drain handling is `{ stream: { flushEvery: 1 } }`, which stops the runtime batching chunks while a client is slow. That option does exist and is documented under Streaming.",
        code: {
          filename: 'server/stream.ts',
          language: 'typescript',
          startLine: 12,
          code: `import { once } from "node:events";

app.get("/run/:id/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.flushHeaders();

  const run = hermes.run(agent, {
    input: req.query.q,
    stream: { flushEvery: 1 },
  });

  for await (const chunk of run.stream()) {
    const ok = res.write(\`data: \${JSON.stringify(chunk)}\\n\\n\`);
    if (!ok) await once(res, "drain");
  }

  res.end();
});`,
        },
        helpfulMemberIds: ['m-priya', 'm-tobias', 'm-camille', 'm-zainab'],
        markedAsSolution: false,
        awardedReputation: 0,
      },
      {
        id: 'ans-s3',
        questionId: 'q-streaming',
        authorId: 'm-rafael',
        createdAt: '2026-09-03T08:05:00Z',
        body: "One more thing that will bite you the moment this goes behind a proxy. Nginx buffers server-sent events by default and you will see exactly the same symptom with the drain handling in place. Set `X-Accel-Buffering: no` on the response, or turn `proxy_buffering` off for that location.",
        helpfulMemberIds: ['m-zainab', 'm-joonho'],
        markedAsSolution: false,
        awardedReputation: 0,
      },
    ],
  },
  {
    id: 'q-shard',
    spaceId: 'sp-help',
    authorId: 'm-priya',
    title: 'Sharing a worker pool across processes without double-counting retries',
    body: "I want to run one logical pool across four Node processes on the same box. The obvious approach is a shared Redis semaphore for acquisition, but then the retry counter lives in the process that started the run and the other three cannot see it.\n\nHas anyone done this in a way that survives a process dying mid-run?",
    tags: ['scheduler', 'scaling'],
    createdAt: '2026-09-02T14:30:00Z',
    status: 'answered',
    reputationPool: 50,
    views: 96,
    answers: [
      {
        id: 'ans-sh1',
        questionId: 'q-shard',
        authorId: 'm-joonho',
        createdAt: '2026-09-02T15:12:00Z',
        body: "We keep the retry counter in the trace rather than in the process. The trace is already append-only and already shared, so on acquisition the worker reads the last `retry` event for that run and derives the attempt number from it. A process dying mid-run leaves the counter correct because it was never in memory.",
        helpfulMemberIds: ['m-priya', 'm-tobias'],
        markedAsSolution: false,
        awardedReputation: 0,
      },
      {
        id: 'ans-sh2',
        questionId: 'q-shard',
        authorId: 'm-wojciech',
        createdAt: '2026-09-02T16:40:00Z',
        body: "Worth adding a lease rather than a plain semaphore. We hold the slot with a short expiring key and refresh it while the step runs. If a process dies the lease expires and another worker picks the run up from its last trace event. Without that you lose a slot per crash and the pool quietly shrinks over a week.",
        helpfulMemberIds: ['m-priya', 'm-joonho', 'm-rafael'],
        markedAsSolution: false,
        awardedReputation: 0,
      },
    ],
  },
  {
    id: 'q-deadlock',
    spaceId: 'sp-help',
    authorId: 'm-joonho',
    title: 'Worker pool deadlocks when every worker is awaiting a tool',
    body: "Under load the whole pool stops. Every worker is parked awaiting a tool result, and the tool results need a worker to be applied, so nothing moves. It recovers only when a request times out.",
    tags: ['scheduler', 'runtime'],
    createdAt: '2026-08-28T18:02:00Z',
    status: 'solved',
    reputationPool: 60,
    views: 1834,
    answers: [
      {
        id: 'ans-d1',
        questionId: 'q-deadlock',
        authorId: 'm-priya',
        createdAt: '2026-08-28T19:15:00Z',
        body: "Confirmed, and it is a real bug rather than a configuration problem. The pool has no reserved capacity for completion work, so a fully saturated pool has nowhere to land a tool result.\n\nUntil the fix ships, run the pool with one more worker than your concurrency limit. That is not elegant but it does unblock you today.",
        helpfulMemberIds: ['m-joonho', 'm-rafael', 'm-theo', 'm-kwame'],
        markedAsSolution: true,
        awardedReputation: 40,
      },
      {
        id: 'ans-d2',
        questionId: 'q-deadlock',
        authorId: 'm-rafael',
        createdAt: '2026-08-28T20:40:00Z',
        body: "Adding the detection side, because the symptom is easy to mistake for a slow model. If `pool.inFlight === pool.size` and no span has closed for longer than your slowest tool, you are in this state and not merely busy. We alert on that and it has caught it twice.",
        helpfulMemberIds: ['m-joonho', 'm-priya'],
        markedAsSolution: true,
        awardedReputation: 20,
      },
    ],
  },
  {
    id: 'q-drift',
    spaceId: 'sp-help',
    authorId: 'm-theo',
    title: 'Tool description changes between the first attempt and the retry',
    body: "My tool description is built from a config object. On a retry the model sees a slightly different description and picks a different tool. Same run, same input.",
    tags: ['tools', 'runtime'],
    createdAt: '2026-08-30T09:14:00Z',
    status: 'solved',
    reputationPool: 60,
    views: 2410,
    promotedArticleId: 'kb-freeze-schemas',
    answers: [
      {
        id: 'ans-dr1',
        questionId: 'q-drift',
        authorId: 'm-priya',
        createdAt: '2026-08-30T10:02:00Z',
        body: "The runtime re-derives the schema on every attempt, so anything non-deterministic in your `schema()` leaks into the model's view of the tool. Snapshot it once at run start and reuse the snapshot for the whole run, retries included. This is what the runtime does for you from 0.9.0-rc.2 onwards.",
        code: {
          filename: 'src/tools/freeze.ts',
          language: 'typescript',
          startLine: 1,
          code: `export function freezeSchemas(tools: readonly Tool[]): ReadonlyMap<string, ToolSchema> {
  const frozen = new Map<string, ToolSchema>();
  for (const tool of tools) {
    frozen.set(tool.name, Object.freeze(tool.schema()));
  }
  return frozen;
}`,
        },
        helpfulMemberIds: ['m-theo', 'm-hana', 'm-camille', 'm-mira', 'm-lucia'],
        markedAsSolution: true,
        awardedReputation: 60,
      },
    ],
  },
  {
    id: 'q-literal',
    spaceId: 'sp-help',
    authorId: 'm-dilnoza',
    title: 'Literal types in Python tool signatures are rejected',
    body: "`def set_status(state: Literal['open', 'closed'])` raises a ToolDefinitionError saying the annotation cannot be described. Is there a supported way to express a fixed set of values?",
    tags: ['python', 'tools'],
    createdAt: '2026-08-19T21:03:00Z',
    status: 'answered',
    reputationPool: 40,
    views: 431,
    answers: [
      {
        id: 'ans-li1',
        questionId: 'q-literal',
        authorId: 'm-ilya',
        createdAt: '2026-08-20T08:11:00Z',
        body: "Not yet, and that is my fault rather than a design decision. Use an `Enum` for now, which does map cleanly. There is an open pull request adding Literal support, and it is close.",
        helpfulMemberIds: ['m-dilnoza'],
        markedAsSolution: false,
        awardedReputation: 0,
      },
    ],
  },
  {
    id: 'q-testing',
    spaceId: 'sp-help',
    authorId: 'm-mira',
    title: 'Testing a tool that calls a real API, without calling the real API',
    body: "I want the run to be deterministic in CI but I do not want to hand-write a fake for every endpoint. Is recording and replaying the trace the intended approach here, or is there something lighter?",
    tags: ['testing', 'eval'],
    createdAt: '2026-09-03T11:40:00Z',
    status: 'open',
    reputationPool: 40,
    views: 18,
    answers: [],
  },
];

export const knowledgeArticles: KnowledgeArticle[] = [
  {
    id: 'kb-freeze-schemas',
    serverId: 'srv-hermes',
    title: 'Tool schemas must be frozen for the whole run',
    summary:
      'A tool description derived on every attempt can drift between a first call and its retry. Snapshot it once at run start.',
    body: "Anything non-deterministic inside `schema()` becomes visible to the model, and a retry re-derives it. From 0.9.0-rc.2 the runtime snapshots every tool schema at run start and reuses that snapshot for the entire run.\n\nIf you were freezing schemas yourself, remove that code. If you are on an older version, call `freezeSchemas` once and pass the result through.",
    tags: ['tools', 'runtime'],
    sourceQuestionId: 'q-drift',
    promotedById: 'm-marguerite',
    promotedAt: '2026-08-31T09:00:00Z',
    code: {
      filename: 'src/tools/freeze.ts',
      language: 'typescript',
      startLine: 1,
      code: `export function freezeSchemas(tools: readonly Tool[]): ReadonlyMap<string, ToolSchema> {
  const frozen = new Map<string, ToolSchema>();
  for (const tool of tools) {
    frozen.set(tool.name, Object.freeze(tool.schema()));
  }
  return frozen;
}`,
    },
  },
  {
    id: 'kb-partial-output',
    serverId: 'srv-hermes',
    title: 'Handling partial tool output',
    summary:
      'A tool that streams can return before it is finished. Close the span explicitly rather than relying on the return value.',
    body: "When a tool yields incrementally, the runtime cannot tell a finished result from a paused one by return value alone. Call `span.close()` when the tool has genuinely produced everything it will produce. A span left open past the step boundary is reported as an incomplete run rather than silently accepted.",
    tags: ['tools', 'streaming'],
    sourceQuestionId: undefined,
    promotedById: 'm-priya',
    promotedAt: '2026-08-28T14:22:00Z',
  },
  {
    id: 'kb-replay',
    serverId: 'srv-hermes',
    title: 'Replaying a failed run from its trace',
    summary: 'Every run writes a trace that can be replayed byte for byte, including the model responses.',
    body: "Pass the trace file to `hermes.replay()`. Tool calls are served from the recorded results rather than executed, so a replay is safe to run against production traces locally. Span ids are stable across replay from 0.9.0-rc.2 onwards; before that they were regenerated and would not match a cached view.",
    tags: ['tracing', 'debugging'],
    promotedById: 'm-tobias',
    promotedAt: '2026-08-15T11:10:00Z',
  },
];


export function replaceSupport(nextQuestions: SupportQuestion[], nextArticles: KnowledgeArticle[]) {
  supportQuestions.splice(0, supportQuestions.length, ...nextQuestions);
  knowledgeArticles.splice(0, knowledgeArticles.length, ...nextArticles);
}
