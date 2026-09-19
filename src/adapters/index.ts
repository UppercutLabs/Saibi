/**
 * Product service boundaries.
 *
 * Everything the finished product would fetch, stream or write over a network
 * passes through one of the adapters below. The status list documents which
 * paths are live and which still need a backing service.
 *
 * `MOCK_BOUNDARIES` is the machine-readable version of that list. The interface
 * reads it in the prototype-boundaries dialog, and the README is generated from
 * the same descriptions, so the two cannot drift.
 */

import { askAgentAboutCode, askAgentForAnswer, type AnswerResult } from './agent';
import type { CodeAttachment, ID, Message } from '../types/domain';

export interface MockBoundary {
  id: string;
  label: string;
  /** what the prototype does today */
  today: string;
  /** what would replace it */
  replacement: string;
}

export const MOCK_BOUNDARIES: MockBoundary[] = [
  {
    id: 'identity',
    label: 'Authentication and identity',
    today: 'GitHub OAuth through Supabase Auth. The signed-in member is the profiles row for that user.',
    replacement: 'Live.',
  },
  {
    id: 'community',
    label: 'Servers, spaces, roles and membership',
    today:
      'Live. Creating a server, joining by invite code, leaving, space and category CRUD, roles with granular permissions, per-space permission overrides, Community Home and founder updates all persist.',
    replacement: 'Live.',
  },
  {
    id: 'messaging',
    label: 'Messages, reactions, unread and presence',
    today:
      'Live. Send, edit, delete, pin and react all persist; new messages fan out over Realtime. Unread is derived from a per-member read receipt, and presence rides a Realtime presence channel.',
    replacement: 'Live. Typing indicators are the remaining gap.',
  },
  {
    id: 'support',
    label: 'Questions, answers and the reputation loop',
    today:
      'Live. Asking, answering, marking helpful, accepting one or several solutions, splitting the pool and promoting into the knowledge base all persist. The split, the scores and the ledger move in a single database function so a refresh cannot land between them.',
    replacement: 'Live.',
  },
  {
    id: 'agent',
    label: 'Support agent',
    today:
      'Live. One agent per server, running Jev behind a Supabase Edge Function. Jev makes bounded routing and relevance decisions; Saibi renders trusted templates and verbatim excerpts from that server\'s approved knowledge base. The corpus is chosen by a database function keyed on the server id, so a member of two communities cannot make one answer from the other\'s articles. It cites the articles it used, declines below the confidence floor, and its answers are labelled and can never be accepted as the solution.',
    replacement:
      'Live. Retrieval is keyword overlap over a small approved corpus rather than embeddings; a large knowledge base would want an index.',
  },
  {
    id: 'events',
    label: 'Events, chapters and approval',
    today:
      'Live. Proposing, approving, declining and RSVPs persist. Capacity is enforced server-side, so a full event puts you on the waitlist and the longest waiter is promoted automatically when somebody drops out.',
    replacement: 'Live. Recurrence is stored but nothing generates the next occurrence yet.',
  },
  {
    id: 'repositories',
    label: 'Repository data',
    today:
      'Live for reading. A repository space is linked to a real GitHub repository, and issues, pull requests, the head commit, the readme and a handful of source files are read from the GitHub API when the space opens. Reads use the member\'s own OAuth token when they have one, so private repositories work for the people GitHub already lets in. Counts on the card are a cache refreshed by Sync.',
    replacement:
      'A server-side cache in front of the same API, so a busy server shares one rate limit instead of one per member. Writing anything back — opening an issue, commenting on a line — needs a token this client will never hold.',
  },
  {
    id: 'live',
    label: 'Audio and video rooms',
    today:
      'Half live. Room state, who is in the room, mute and camera flags all persist and fan out. No audio or video is carried.',
    replacement: 'A WebRTC SFU plus a signalling channel. Opening and closing a room stays a permissioned server call.',
  },
  {
    id: 'commerce',
    label: 'Cosmetic purchase and inventory',
    today:
      'Half live. Creating a server cosmetic, acquiring one and equipping it all persist, and entitlements are global to the member. Paid community entitlements also gate verified founder affiliation marks. No money moves.',
    replacement: 'A payment provider plus an entitlement service.',
  },
  {
    id: 'uploads',
    label: 'File and image upload',
    today:
      'Live. Attachments go direct to Supabase Storage under the uploader\'s own prefix and the URL is appended to the message.',
    replacement: 'Server-side scanning before an attachment becomes visible to anybody else.',
  },
  {
    id: 'dm',
    label: 'Direct messages',
    today:
      'Live. A conversation is its own object with its own membership and read state, and it belongs to no server — so no owner or moderator can reach one. Direct conversations are deduplicated on open; groups are not. You can only message somebody you already share a server with.',
    replacement: 'Live. Typing indicators and per-conversation notification settings are the gaps.',
  },
  {
    id: 'search',
    label: 'Search',
    today: 'Substring matching over what the client has already loaded.',
    replacement: 'A search service indexing messages, questions, articles, repositories, events and people.',
  },
];

/* ------------------------------------------------------------------ latency */

/** Simulated round trip, so loading states are real rather than decorative. */
const latency = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

let sequence = 0;
export const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${sequence++}`;

/* ---------------------------------------------------------------- messaging */

export interface MessagingAdapter {
  send(input: { spaceId: ID; authorId: ID; body: string; replyToId?: ID; code?: CodeAttachment }): Promise<Message>;
}

export const messagingAdapter: MessagingAdapter = {
  async send(input) {
    // Orbit is client-only demo data — there is no spaces row to write against.
    const { isOrbitSpace } = await import('../data/orbitIdentity');
    if (isOrbitSpace(input.spaceId) || !import.meta.env.VITE_SUPABASE_URL) {
      await latency(140);
      return {
        id: nextId('msg'),
        spaceId: input.spaceId,
        authorId: input.authorId,
        body: input.body,
        replyToId: input.replyToId,
        code: input.code,
        sentAt: new Date().toISOString(),
        reactions: [],
      };
    }
    const { sendLiveMessage } = await import('./community');
    return sendLiveMessage(input);
  },
};

/* -------------------------------------------------------------------- agent */

/**
 * The support agent.
 *
 * Both calls go to the `agent` Edge Function, which holds the Google API key
 * and decides which server's knowledge base the answer comes from. The server
 * id is required on every call for exactly that reason: there is no ambient
 * "current agent", because a member in several communities is talking to
 * several agents that must not share anything.
 */
export interface AgentAdapter {
  /**
   * Ask the support agent to answer a question. Agent output is always labelled
   * and can never be accepted as a solution by anybody, including the agent —
   * `accept_solutions` rejects an agent answer outright.
   */
  suggest(input: { serverId: ID; questionId: ID }): Promise<AnswerResult>;
  /** Inline "Ask agent" on a code block or a line range. */
  explainCode(input: {
    serverId: ID;
    code: string;
    language: string;
    lines?: [number, number];
  }): Promise<{ body: string; confidence: 'high' | 'medium' | 'low'; articleIds: ID[] }>;
}

export const agentAdapter: AgentAdapter = {
  suggest: (input) => askAgentForAnswer(input),
  explainCode: (input) => askAgentAboutCode(input),
};

/* ------------------------------------------------------------------- upload */

export interface UploadAdapter {
  upload(file: { name: string; size: number }): Promise<never>;
}

export const uploadAdapter: UploadAdapter = {
  async upload() {
    await latency(200);
    throw new Error('Uploads are not wired up in this prototype.');
  },
};

/* ------------------------------------------------------------------- search */

export interface SearchHit {
  id: ID;
  kind: 'space' | 'member' | 'question' | 'article' | 'repository' | 'event' | 'message';
  title: string;
  subtitle: string;
  targetSpaceId?: ID;
}

export interface SearchAdapter {
  /**
   * `visibleSpaceIds` is how a private space stays private in search: without
   * it, searching would be the way to discover a space you cannot open.
   */
  query(term: string, serverId: ID, visibleSpaceIds?: Set<ID>): Promise<SearchHit[]>;
}

/* The implementation lives in ./search.ts so it can read the fixtures without
 * this module importing every data file. */
export { searchAdapter } from './search';
