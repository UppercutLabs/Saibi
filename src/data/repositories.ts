import type { Repository } from '../types/domain';

/**
 * Repositories are their own objects rather than a kind of space. Spaces point
 * at one by id, profiles pin them by id, events link them by id. That keeps the
 * open "space or attachable object" question on the canvas cheap to settle
 * later: only the data changes, not the components.
 */
export const repositories: Repository[] = [
  {
    id: 'repo-hermes-core',
    name: 'hermes',
    owner: 'hermes-labs',
    description:
      'Typed agent runtime for TypeScript. Deterministic replay, structured tool calls, and traces you can actually read.',
    language: 'TypeScript',
    languageColor: '#3178c6',
    stars: 18742,
    forks: 1103,
    openIssues: 87,
    openPullRequests: 14,
    defaultBranch: 'main',
    lastCommit: {
      message: 'runtime: keep tool schema stable across retries',
      authorId: 'm-priya',
      sha: '4c1e9ab',
      at: '2026-09-03T07:41:00Z',
    },
    topics: ['agents', 'typescript', 'runtime', 'tracing', 'llm'],
    contributors: [
      { memberId: 'm-priya', commits: 1204, additions: 48310, deletions: 29740 },
      { memberId: 'm-marguerite', commits: 986, additions: 61250, deletions: 18902 },
      { memberId: 'm-tobias', commits: 611, additions: 21440, deletions: 9330 },
      { memberId: 'm-hana', commits: 274, additions: 8815, deletions: 3402 },
      { memberId: 'm-aoife', commits: 188, additions: 12060, deletions: 1877 },
      { memberId: 'm-wojciech', commits: 96, additions: 3120, deletions: 4410 },
    ],
    readmeExcerpt:
      'Hermes runs agents as ordinary typed functions. Every step is recorded, every tool call is schema-checked before it leaves the process, and a failed run can be replayed byte for byte from its trace file.',
    issues: [
      {
        id: 'iss-1',
        number: 2841,
        title: 'Tool schema drifts between the first attempt and a retry',
        state: 'open',
        authorId: 'm-theo',
        labels: [
          { name: 'bug', color: '#f2536b' },
          { name: 'runtime', color: '#4f5fef' },
        ],
        comments: 17,
        openedAt: '2026-08-30T09:14:00Z',
      },
      {
        id: 'iss-2',
        number: 2839,
        title: 'Worker pool deadlocks when every worker is awaiting a tool',
        state: 'open',
        authorId: 'm-joonho',
        labels: [
          { name: 'bug', color: '#f2536b' },
          { name: 'scheduler', color: '#f0a202' },
        ],
        comments: 24,
        openedAt: '2026-08-28T18:02:00Z',
      },
      {
        id: 'iss-3',
        number: 2830,
        title: 'Trace viewer should collapse repeated spans',
        state: 'open',
        authorId: 'm-lucia',
        labels: [{ name: 'enhancement', color: '#12b886' }],
        comments: 6,
        openedAt: '2026-08-24T12:47:00Z',
      },
      {
        id: 'iss-4',
        number: 2811,
        title: 'Document the replay file format',
        state: 'closed',
        authorId: 'm-aoife',
        labels: [{ name: 'docs', color: '#8b5cf6' }],
        comments: 9,
        openedAt: '2026-08-11T15:20:00Z',
      },
    ],
    pullRequests: [
      {
        id: 'pr-1',
        number: 2846,
        title: 'runtime: freeze tool schemas at run start',
        state: 'open',
        authorId: 'm-priya',
        additions: 214,
        deletions: 68,
        filesChanged: 9,
        reviewers: ['m-marguerite', 'm-tobias'],
        openedAt: '2026-09-02T20:11:00Z',
      },
      {
        id: 'pr-2',
        number: 2844,
        title: 'scheduler: reserve one worker for tool completion',
        state: 'draft',
        authorId: 'm-joonho',
        additions: 88,
        deletions: 12,
        filesChanged: 3,
        reviewers: ['m-priya'],
        openedAt: '2026-09-01T13:55:00Z',
      },
      {
        id: 'pr-3',
        number: 2838,
        title: 'tracing: stable span ids across replay',
        state: 'merged',
        authorId: 'm-tobias',
        additions: 431,
        deletions: 190,
        filesChanged: 22,
        reviewers: ['m-priya', 'm-marguerite'],
        openedAt: '2026-08-26T08:30:00Z',
      },
    ],
    files: [
      {
        filename: 'src/runtime/schedule.ts',
        language: 'typescript',
        startLine: 42,
        path: 'src/runtime/schedule.ts',
        repositoryId: 'repo-hermes-core',
        code: `export async function schedule<T>(
  run: AgentRun<T>,
  pool: WorkerPool,
): Promise<RunResult<T>> {
  const trace = run.trace.child("schedule");

  // A retry must not re-derive the tool schema. Deriving it again lets a
  // model-visible description drift between attempts, which is issue #2841.
  const schemas = run.frozenSchemas ?? freezeSchemas(run.tools);
  run.frozenSchemas = schemas;

  for (let attempt = 0; attempt <= run.maxRetries; attempt++) {
    const worker = await pool.acquire({ reserveForCompletion: true });
    try {
      const step = await worker.step(run.state, schemas, trace);
      if (step.kind === "done") {
        return { ok: true, value: step.value, trace: trace.seal() };
      }
      run.state = applyStep(run.state, step);
    } catch (error) {
      if (!isRetryable(error) || attempt === run.maxRetries) {
        return { ok: false, error, trace: trace.seal() };
      }
      trace.event("retry", { attempt, reason: describe(error) });
    } finally {
      pool.release(worker);
    }
  }

  return { ok: false, error: new ExhaustedRetries(run.id), trace: trace.seal() };
}`,
      },
      {
        filename: 'src/tools/freeze.ts',
        language: 'typescript',
        startLine: 1,
        path: 'src/tools/freeze.ts',
        repositoryId: 'repo-hermes-core',
        code: `import type { Tool, ToolSchema } from "./types";

/**
 * Snapshot every tool's JSON schema once, at run start. The snapshot is what
 * the model sees for the whole run, including retries.
 */
export function freezeSchemas(tools: readonly Tool[]): ReadonlyMap<string, ToolSchema> {
  const frozen = new Map<string, ToolSchema>();
  for (const tool of tools) {
    frozen.set(tool.name, Object.freeze(tool.schema()));
  }
  return frozen;
}`,
      },
    ],
  },
  {
    id: 'repo-hermes-py',
    name: 'hermes-py',
    owner: 'hermes-labs',
    description: 'Python bindings for the Hermes runtime, with the same trace format and replay guarantees.',
    language: 'Python',
    languageColor: '#3572a5',
    stars: 6410,
    forks: 402,
    openIssues: 39,
    openPullRequests: 6,
    defaultBranch: 'main',
    lastCommit: {
      message: 'bindings: release the GIL around tool execution',
      authorId: 'm-ilya',
      sha: 'b7d2f14',
      at: '2026-09-02T15:26:00Z',
    },
    topics: ['python', 'agents', 'bindings'],
    contributors: [
      { memberId: 'm-ilya', commits: 843, additions: 32100, deletions: 11480 },
      { memberId: 'm-priya', commits: 121, additions: 4230, deletions: 1990 },
      { memberId: 'm-dilnoza', commits: 44, additions: 1120, deletions: 380 },
    ],
    readmeExcerpt:
      'A thin binding layer over the Rust core. Tool functions are ordinary Python callables; type hints become the schema the model sees.',
    issues: [
      {
        id: 'iss-5',
        number: 611,
        title: 'async tools block the event loop on Windows',
        state: 'open',
        authorId: 'm-mira',
        labels: [{ name: 'bug', color: '#f2536b' }],
        comments: 11,
        openedAt: '2026-08-27T07:18:00Z',
      },
      {
        id: 'iss-6',
        number: 604,
        title: 'Support Literal types in tool signatures',
        state: 'open',
        authorId: 'm-dilnoza',
        labels: [{ name: 'enhancement', color: '#12b886' }],
        comments: 4,
        openedAt: '2026-08-19T21:03:00Z',
      },
    ],
    pullRequests: [
      {
        id: 'pr-4',
        number: 613,
        title: 'bindings: map Literal to enum schemas',
        state: 'open',
        authorId: 'm-dilnoza',
        additions: 142,
        deletions: 18,
        filesChanged: 5,
        reviewers: ['m-ilya'],
        openedAt: '2026-09-01T09:44:00Z',
      },
    ],
    files: [
      {
        filename: 'hermes/tools.py',
        language: 'python',
        startLine: 18,
        path: 'hermes/tools.py',
        repositoryId: 'repo-hermes-py',
        code: `def tool(fn: Callable[..., Any]) -> Tool:
    """Turn a plain callable into a Hermes tool.

    Type hints become the JSON schema the model sees. Anything the runtime
    cannot describe is rejected here rather than at the first model call.
    """
    hints = get_type_hints(fn, include_extras=True)
    params = {}

    for name, annotation in hints.items():
        if name == "return":
            continue
        params[name] = describe_annotation(annotation)

    if not fn.__doc__:
        raise ToolDefinitionError(
            f"{fn.__name__} needs a docstring: it is the tool description"
        )

    return Tool(
        name=fn.__name__,
        description=dedent(fn.__doc__).strip(),
        parameters=params,
        call=fn,
    )`,
      },
    ],
  },
  {
    id: 'repo-hermes-eval',
    name: 'hermes-eval',
    owner: 'hermes-labs',
    description: 'Evaluation harness for agent runs. Deterministic graders, trace-based assertions, and CI reporters.',
    language: 'TypeScript',
    languageColor: '#3178c6',
    stars: 2287,
    forks: 178,
    openIssues: 22,
    openPullRequests: 5,
    defaultBranch: 'main',
    lastCommit: {
      message: 'graders: seed the sampler per case, not per suite',
      authorId: 'm-camille',
      sha: 'e90c33a',
      at: '2026-09-02T22:08:00Z',
    },
    topics: ['evaluation', 'testing', 'agents'],
    contributors: [
      { memberId: 'm-camille', commits: 412, additions: 18740, deletions: 6210 },
      { memberId: 'm-aoife', commits: 203, additions: 9130, deletions: 2440 },
      { memberId: 'm-marguerite', commits: 87, additions: 3110, deletions: 1220 },
    ],
    readmeExcerpt:
      'Write assertions against a trace rather than against a final string. A case that passes should pass for a reason you can point at.',
    issues: [
      {
        id: 'iss-7',
        number: 145,
        title: 'Grader results vary between runs on the same trace',
        state: 'open',
        authorId: 'm-camille',
        labels: [
          { name: 'bug', color: '#f2536b' },
          { name: 'graders', color: '#0ea5e9' },
        ],
        comments: 13,
        openedAt: '2026-08-31T19:30:00Z',
      },
    ],
    pullRequests: [
      {
        id: 'pr-5',
        number: 149,
        title: 'graders: derive the seed from the case id',
        state: 'open',
        authorId: 'm-camille',
        additions: 96,
        deletions: 41,
        filesChanged: 4,
        reviewers: ['m-aoife', 'm-marguerite'],
        openedAt: '2026-09-02T21:50:00Z',
      },
    ],
    files: [],
  },
  {
    id: 'repo-halyard',
    name: 'halyard',
    owner: 'thorsen',
    description: 'A small, boring HTTP framework for Rust. No macros you cannot read.',
    language: 'Rust',
    languageColor: '#dea584',
    stars: 9315,
    forks: 611,
    openIssues: 41,
    openPullRequests: 9,
    defaultBranch: 'main',
    lastCommit: {
      message: 'router: fix trailing slash normalisation',
      authorId: 'm-elias',
      sha: '1f8a06d',
      at: '2026-09-01T11:12:00Z',
    },
    topics: ['rust', 'http', 'web'],
    contributors: [
      { memberId: 'm-elias', commits: 2140, additions: 88400, deletions: 41200 },
      { memberId: 'm-wojciech', commits: 318, additions: 11200, deletions: 6740 },
      { memberId: 'm-priya', commits: 42, additions: 1310, deletions: 480 },
    ],
    readmeExcerpt: 'Halyard is a router, an extractor system, and very little else. That is the feature.',
    issues: [],
    pullRequests: [],
    files: [],
  },
];

export const repositoryById = (id: string): Repository | undefined =>
  repositories.find((r) => r.id === id);


export function replaceRepositories(next: Repository[]) {
  repositories.splice(0, repositories.length, ...next);
}
