import type { Message } from '../types/domain';

/**
 * Chat history. Grouping is derived at render time from author and timestamp
 * rather than stored, so the continuous Discord-style layout stays correct when
 * a new message is appended.
 */
export const messages: Message[] = [
  /* ------------------------------------------------------------ #welcome */
  {
    id: 'msg-w1',
    spaceId: 'sp-welcome',
    authorId: 'm-marguerite',
    sentAt: '2024-02-11T10:00:00Z',
    body: "Hermes is a runtime for building agents that you can actually debug. This server is where the people who build with it argue about how.\n\nThree things worth knowing before you post anywhere else.",
    reactions: [{ emoji: '👋', memberIds: ['m-priya', 'm-ilya', 'm-hana', 'm-kwame', 'm-theo', 'm-zainab'] }],
    pinned: true,
  },
  {
    id: 'msg-w2',
    spaceId: 'sp-welcome',
    authorId: 'm-marguerite',
    sentAt: '2024-02-11T10:01:00Z',
    body: "Questions go in #help-forum, not #general. One question per thread, and include the trace if you have it. The support agent answers there too, and it is always labelled when it does.\n\nReputation here comes from answers people accepted, events you hosted, and reviews you finished. It does not follow you to another server. Roles are separate and are handed out by the team.\n\nEverything local happens in #events and the chapter spaces. Anyone can propose an event; the server team approves it before it goes on the calendar.",
    reactions: [],
    pinned: true,
  },

  /* ------------------------------------------------------ #announcements */
  {
    id: 'msg-a1',
    spaceId: 'sp-announcements',
    authorId: 'm-priya',
    sentAt: '2026-09-02T18:20:00Z',
    body: "**0.9.0-rc.2** is on npm. This is the release candidate that freezes tool schemas at run start, which fixes the drift people have been hitting on retries.\n\nIf you pin schemas yourself with `freezeSchemas`, you can delete that code. The runtime does it now.",
    reactions: [
      { emoji: '🎉', memberIds: ['m-hana', 'm-camille', 'm-theo', 'm-lucia', 'm-kwame'] },
      { emoji: '', customEmojiId: 'cos-emoji-shipit', memberIds: ['m-marguerite', 'm-tobias'] },
    ],
    repositoryId: 'repo-hermes-core',
    pinned: true,
  },
  {
    id: 'msg-a2',
    spaceId: 'sp-announcements',
    authorId: 'm-marguerite',
    sentAt: '2026-09-03T08:05:00Z',
    body: "Office hours are open now in the audio room. Bring migration questions, I have the changelog in front of me.",
    reactions: [{ emoji: '🎧', memberIds: ['m-kwame', 'm-theo'] }],
  },

  /* ------------------------------------------------------------ #general */
  {
    id: 'msg-g1',
    spaceId: 'sp-general',
    authorId: 'm-kwame',
    sentAt: '2026-09-03T08:12:00Z',
    body: 'Morning. Did anyone else get a completely different trace shape after upgrading to rc.2, or is that just me',
    reactions: [],
  },
  {
    id: 'msg-g2',
    spaceId: 'sp-general',
    authorId: 'm-tobias',
    sentAt: '2026-09-03T08:14:00Z',
    body: 'Not just you. Span ids are stable across replay now, so the ids you had cached will not match. The shape is the same, the ids changed.',
    reactions: [{ emoji: '🙏', memberIds: ['m-kwame'] }],
  },
  {
    id: 'msg-g3',
    spaceId: 'sp-general',
    authorId: 'm-tobias',
    sentAt: '2026-09-03T08:15:00Z',
    body: 'That was #2838 if you want the reasoning.',
    reactions: [],
  },
  {
    id: 'msg-g4',
    spaceId: 'sp-general',
    authorId: 'm-kwame',
    sentAt: '2026-09-03T08:18:00Z',
    replyToId: 'msg-g2',
    body: 'That explains the dashboard going blank at 3am. Thank you.',
    reactions: [{ emoji: '😅', memberIds: ['m-tobias', 'm-lucia'] }],
  },
  {
    id: 'msg-g5',
    spaceId: 'sp-general',
    authorId: 'm-lucia',
    sentAt: '2026-09-03T09:02:00Z',
    body: 'Small thing that took me an hour: if you are rendering traces yourself, the new `spanId` is a content hash, so it is stable but it is 16 characters instead of 8. My table had a fixed column width.',
    reactions: [{ emoji: '📐', memberIds: ['m-bea'] }],
  },
  {
    id: 'msg-g6',
    spaceId: 'sp-general',
    authorId: 'm-camille',
    sentAt: '2026-09-03T09:31:00Z',
    body: "Here is the bit of the scheduler that people keep asking about. The comment is doing a lot of work.",
    code: {
      filename: 'src/runtime/schedule.ts',
      language: 'typescript',
      startLine: 42,
      repositoryId: 'repo-hermes-core',
      path: 'src/runtime/schedule.ts',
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
    reactions: [
      { emoji: '👀', memberIds: ['m-joonho', 'm-theo', 'm-zainab'] },
      { emoji: '🧠', memberIds: ['m-hana'] },
    ],
  },
  {
    id: 'msg-g7',
    spaceId: 'sp-general',
    authorId: 'm-joonho',
    sentAt: '2026-09-03T09:44:00Z',
    replyToId: 'msg-g6',
    body: '`reserveForCompletion` is the fix for the deadlock I hit last week. One worker is always held back so a tool result has somewhere to land.',
    reactions: [],
  },
  {
    id: 'msg-g8',
    spaceId: 'sp-general',
    authorId: 'm-zainab',
    sentAt: '2026-09-03T10:07:00Z',
    body: 'New here. I am building an internal support bot and Hermes is the first runtime where I could read the trace without a decoder ring. @priya thank you for the answer in the forum yesterday.',
    reactions: [
      { emoji: '👋', memberIds: ['m-priya', 'm-hana', 'm-kwame', 'm-lucia', 'm-marguerite'] },
    ],
  },
  {
    id: 'msg-g9',
    spaceId: 'sp-general',
    authorId: 'm-priya',
    sentAt: '2026-09-03T10:09:00Z',
    replyToId: 'msg-g8',
    body: 'Any time. If the schema drift comes back on rc.2, ping me directly, that one should be gone now.',
    reactions: [],
  },
  {
    id: 'msg-g10',
    spaceId: 'sp-general',
    authorId: 'm-nnamdi',
    sentAt: '2026-09-03T10:35:00Z',
    body: 'London people: run club is on tomorrow morning, meeting at the usual corner of the park. Bring a jacket, it will be miserable.',
    eventId: 'evt-run-club',
    reactions: [{ emoji: '🏃', memberIds: ['m-kwame', 'm-theo', 'm-mira'] }],
  },
  {
    id: 'msg-g11',
    spaceId: 'sp-general',
    authorId: 'm-hana',
    sentAt: '2026-09-03T11:02:00Z',
    body: 'The streaming backpressure question in the forum turned into a good thread. The agent got the first half right and then confidently invented an option that does not exist, which is at least consistent.',
    reactions: [{ emoji: '😂', memberIds: ['m-camille', 'm-tobias', 'm-priya'] }],
  },
  {
    id: 'msg-g12',
    spaceId: 'sp-general',
    authorId: 'm-theo',
    sentAt: '2026-09-03T11:20:00Z',
    body: 'Genuinely the most useful thing about this place is that the wrong answers get corrected in public instead of quietly deleted.',
    reactions: [
      { emoji: '💯', memberIds: ['m-marguerite', 'm-hana', 'm-camille', 'm-aoife', 'm-kwame', 'm-lucia'] },
    ],
  },

  /* ----------------------------------------------------------- #showcase */
  {
    id: 'msg-s1',
    spaceId: 'sp-showcase',
    authorId: 'm-lucia',
    sentAt: '2026-09-02T16:40:00Z',
    body: 'Trace viewer I have been building on top of the replay format. It collapses repeated spans, which is issue #2830 but for people who could not wait.',
    repositoryId: 'repo-hermes-core',
    reactions: [
      { emoji: '🔥', memberIds: ['m-bea', 'm-camille', 'm-priya', 'm-tobias', 'm-marguerite'] },
    ],
  },
  {
    id: 'msg-s2',
    spaceId: 'sp-showcase',
    authorId: 'm-theo',
    sentAt: '2026-09-03T07:55:00Z',
    body: "Six weeks in production now. Support volume down by about a third, mostly because the agent handles the 'where is my invoice' class of question and escalates everything else with the trace attached.",
    reactions: [{ emoji: '📉', memberIds: ['m-marguerite', 'm-rafael'] }],
  },

  /* ----------------------------------------------------- #rfc-discussion */
  {
    id: 'msg-r1',
    spaceId: 'sp-rfc',
    authorId: 'm-priya',
    sentAt: '2026-09-01T14:12:00Z',
    body: "RFC 14: retry semantics. The short version is that we currently retry the whole step, and I think we should retry only the failing tool call when the failure is isolated to one.\n\nThe argument against is that partial retries make the trace harder to read. I think that is solvable with a span kind.",
    reactions: [{ emoji: '👍', memberIds: ['m-tobias', 'm-ilya'] }],
    pinned: true,
  },
  {
    id: 'msg-r2',
    spaceId: 'sp-rfc',
    authorId: 'm-tobias',
    sentAt: '2026-09-01T14:48:00Z',
    replyToId: 'msg-r1',
    body: "I am for it, with one condition: the partial retry has to appear in the trace as a child of the original step, not as a sibling. Otherwise replay ordering stops matching what happened.",
    reactions: [],
  },
  {
    id: 'msg-r3',
    spaceId: 'sp-rfc',
    authorId: 'm-ilya',
    sentAt: '2026-09-02T09:30:00Z',
    body: "For the Python side this is fine as long as the tool callable stays synchronous from the binding's point of view. If a partial retry means re-entering the same callable while it is still on the stack, that is a problem.",
    reactions: [{ emoji: '🤔', memberIds: ['m-priya'] }],
  },
  {
    id: 'msg-r4',
    spaceId: 'sp-rfc',
    authorId: 'm-marguerite',
    sentAt: '2026-09-03T07:15:00Z',
    body: "Let us take this to office hours this morning rather than another forty messages. I will summarise whatever we land on back into this space afterwards.",
    reactions: [{ emoji: '✅', memberIds: ['m-priya', 'm-tobias', 'm-ilya'] }],
  },

  /* ----------------------------------------------------- #introductions */
  {
    id: 'msg-i1',
    spaceId: 'sp-introductions',
    authorId: 'm-dilnoza',
    sentAt: '2026-03-22T12:00:00Z',
    body: 'Data engineer in Tashkent. I am here mostly to read, but I will probably have very specific questions about batching.',
    reactions: [{ emoji: '👋', memberIds: ['m-priya', 'm-hana'] }],
  },
  {
    id: 'msg-i2',
    spaceId: 'sp-introductions',
    authorId: 'm-zainab',
    sentAt: '2026-07-28T09:14:00Z',
    body: 'Zainab, based in Muscat. Building an internal support assistant for a logistics company. Currently at the stage where everything works until it does not.',
    reactions: [{ emoji: '👋', memberIds: ['m-marguerite', 'm-kwame', 'm-theo'] }],
  },

  /* ------------------------------------------------------------- #london */
  {
    id: 'msg-l1',
    spaceId: 'sp-london',
    authorId: 'm-nnamdi',
    sentAt: '2026-09-02T19:30:00Z',
    body: "Venue for the October breakfast is confirmed. Same place as August, they have given us the back room this time so we are not shouting over the espresso machine.",
    reactions: [{ emoji: '☕', memberIds: ['m-kwame', 'm-mira', 'm-theo'] }],
  },
  {
    id: 'msg-l2',
    spaceId: 'sp-london',
    authorId: 'm-kwame',
    sentAt: '2026-09-03T07:20:00Z',
    body: 'Run club tomorrow, is it still the five kilometre route or are we doing the long one',
    reactions: [],
  },
  {
    id: 'msg-l3',
    spaceId: 'sp-london',
    authorId: 'm-nnamdi',
    sentAt: '2026-09-03T07:24:00Z',
    replyToId: 'msg-l2',
    body: 'Five. The long one is once a month and we did it last week.',
    reactions: [{ emoji: '👌', memberIds: ['m-kwame'] }],
  },

  /* --------------------------------------------------- other servers */
  {
    id: 'msg-h1',
    spaceId: 'sp-hal-general',
    authorId: 'm-elias',
    sentAt: '2026-09-01T11:20:00Z',
    body: 'Trailing slash normalisation is fixed on main. `/users` and `/users/` now resolve to the same route unless you opt out.',
    repositoryId: 'repo-halyard',
    reactions: [{ emoji: '🎉', memberIds: ['m-wojciech', 'm-priya'] }],
  },
  {
    id: 'msg-h2',
    spaceId: 'sp-hal-general',
    authorId: 'm-wojciech',
    sentAt: '2026-09-01T13:02:00Z',
    body: 'Benchmarked it. No measurable cost, the match happens once at router build time.',
    reactions: [{ emoji: '📊', memberIds: ['m-elias'] }],
  },
  {
    id: 'msg-t1',
    spaceId: 'sp-tes-general',
    authorId: 'm-bea',
    sentAt: '2026-09-02T15:00:00Z',
    body: 'Proofs for the new mono width are up. The tail on the lowercase l is doing something strange at 11px and I cannot unsee it.',
    reactions: [{ emoji: '👁️', memberIds: ['m-lucia'] }],
  },
  {
    id: 'msg-b1',
    spaceId: 'sp-bra-general',
    authorId: 'm-hana',
    sentAt: '2026-08-30T10:00:00Z',
    body: 'Merge conflicts across three offline devices, resolved without a prompt. That is the whole demo and I am very happy about it.',
    reactions: [{ emoji: '🌿', memberIds: ['m-priya'] }],
  },
];
