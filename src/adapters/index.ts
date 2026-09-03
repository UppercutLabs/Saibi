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
    replacement: 'Already live. Keep identity on auth.users / profiles.',
  },
  {
    id: 'community',
    label: 'Servers, spaces and membership',
    today: 'Loaded from Supabase after login. Fixtures remain for tests when no session is hydrating.',
    replacement: 'Already live, roles and role grants included. Joining a server from inside the app is the remaining gap.',
  },
  {
    id: 'messaging',
    label: 'Message delivery and presence',
    today: 'Chat send inserts into Supabase and fans out over Realtime. Presence is still a fixed field.',
    replacement: 'A presence channel, plus edit/delete/typing/read state on the same gateway.',
  },
  {
    id: 'agent',
    label: 'Support agent',
    today: 'A canned suggested answer returned after a short simulated delay, always labelled and never self-accepting.',
    replacement: 'A retrieval and inference service reading the approved knowledge base only.',
  },
  {
    id: 'repositories',
    label: 'Repository data',
    today: 'Fixture repositories, issues, pull requests and file contents.',
    replacement: 'The GitHub API behind a server-side cache, so tokens never reach the browser.',
  },
  {
    id: 'live',
    label: 'Audio and video rooms',
    today: 'Room state, participants and mute flags are local. No media is captured or transmitted.',
    replacement: 'A WebRTC SFU plus a signalling channel; room open and close remains a permissioned server call.',
  },
  {
    id: 'reputation',
    label: 'Reputation and role grants',
    today: 'Awards mutate local state and append to an in-memory ledger. Threshold roles are derived on read.',
    replacement: 'A server-authoritative ledger. Award and threshold evaluation must not be client-trusted.',
  },
  {
    id: 'knowledge',
    label: 'Knowledge base promotion',
    today: 'Promotion appends an article locally. It is always an explicit moderator action, never automatic.',
    replacement: 'A content service with revisions and an audit trail of who promoted what.',
  },
  {
    id: 'events',
    label: 'Events, chapters and approval',
    today: 'RSVP and approval mutate local state.',
    replacement: 'An events service with capacity handling, waitlist promotion and an approval queue.',
  },
  {
    id: 'commerce',
    label: 'Cosmetic purchase and inventory',
    today: 'Acquiring a cosmetic flips an `owned` flag. No money moves.',
    replacement: 'A payment provider plus an entitlement service; entitlements are global to the member.',
  },
  {
    id: 'uploads',
    label: 'File and image upload',
    today: 'No file ever leaves the page. Attachment affordances render but do not transfer.',
    replacement: 'Signed direct-to-storage uploads with server-side scanning before the attachment becomes visible.',
  },
  {
    id: 'search',
    label: 'Search',
    today: 'Substring matching over the loaded fixtures.',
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
