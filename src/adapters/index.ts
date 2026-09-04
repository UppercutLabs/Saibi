/**
 * Mocked service boundaries.
 *
 * Everything the finished product would fetch, stream or write over a network
 * passes through one of the adapters below. Each is an interface plus an
 * in-memory implementation. Swapping in a real service means replacing the
 * implementation and leaving every call site alone.
 *
 * `MOCK_BOUNDARIES` is the machine-readable version of that list. The interface
 * reads it in the prototype-boundaries dialog, and the README is generated from
 * the same descriptions, so the two cannot drift.
 */

import type {
  AgentAuthor,
  CodeAttachment,
  ID,
  Message,
  SupportAnswer,
} from '../types/domain';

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
      'Live. Creating a server, joining by invite code, leaving, space and category CRUD, roles with granular permissions, and per-space permission overrides all persist.',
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
      'Not built. Agent answers have a shape in the schema — they are flagged, carry a confidence, and can never be accepted as the solution — but nothing generates one.',
    replacement:
      'A retrieval and inference service reading the approved knowledge base only, answering when confident and routing the rest to people.',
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
      'Half live. Creating a server cosmetic, acquiring one and equipping it all persist, and entitlements are global to the member. No money moves.',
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
  send(input: { spaceId: ID; authorId: ID; body: string; replyToId?: ID }): Promise<Message>;
}

export const messagingAdapter: MessagingAdapter = {
  async send(input) {
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { sendLiveMessage } = await import('./community');
      return sendLiveMessage(input);
    }
    await latency(140);
    return {
      id: nextId('msg'),
      spaceId: input.spaceId,
      authorId: input.authorId,
      body: input.body,
      replyToId: input.replyToId,
      sentAt: new Date().toISOString(),
      reactions: [],
    };
  },
};

/* -------------------------------------------------------------------- agent */

export interface AgentAdapter {
  /**
   * Ask the support agent for a suggested answer. The result is always marked
   * as agent output and can never be accepted as a solution by the agent
   * itself; only the asker or a moderator may accept anything.
   */
  suggest(input: { questionTitle: string; questionBody: string; code?: CodeAttachment }): Promise<SupportAnswer>;
  /** Inline "Ask agent" on a code block or a line range. */
  explainCode(input: { code: string; language: string; lines?: [number, number] }): Promise<string>;
}

const AGENT_AUTHOR: AgentAuthor = {
  kind: 'support',
  name: 'Hermes Support',
  confidence: 'medium',
  sourceArticleIds: ['kb-replay', 'kb-partial-output'],
};

export const agentAdapter: AgentAdapter = {
  async suggest({ questionTitle }) {
    await latency(1100);
    return {
      id: nextId('ans'),
      questionId: '',
      authorId: null,
      agent: { ...AGENT_AUTHOR, confidence: 'low' },
      createdAt: new Date().toISOString(),
      body: `I found two knowledge base articles that touch on "${questionTitle}" but neither answers it directly, so I am not confident enough to suggest a fix.\n\nThe closest match is "Replaying a failed run from its trace". A human answer is likely to be better here, and I have flagged the thread for helpers.`,
      helpfulMemberIds: [],
      markedAsSolution: false,
      awardedReputation: 0,
    };
  },

  async explainCode({ lines }) {
    await latency(900);
    const where = lines ? `lines ${lines[0]} to ${lines[1]}` : 'this block';
    return `In ${where}, the schema snapshot is taken once and reused for every attempt in the loop. That is what keeps a retry from showing the model a different tool description than the first attempt did.\n\nThe worker is acquired with completion capacity reserved, so a tool result always has somewhere to land even when the pool is saturated.`;
  },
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
  kind: 'space' | 'member' | 'question' | 'article' | 'repository' | 'event';
  title: string;
  subtitle: string;
  targetSpaceId?: ID;
}

export interface SearchAdapter {
  query(term: string, serverId: ID): Promise<SearchHit[]>;
}

/* The implementation lives in ./search.ts so it can read the fixtures without
 * this module importing every data file. */
export { searchAdapter } from './search';
