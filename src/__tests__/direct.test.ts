import { describe, expect, it } from 'vitest';

import { mapConversation, unreadCount } from '../adapters/direct';
import { initialState, reducer, type AppState } from '../state/appState';
import type { Conversation, Message } from '../types/domain';

const conversation = (over: Partial<Conversation> = {}): Conversation => ({
  id: 'c-1',
  kind: 'direct',
  memberIds: ['me', 'them'],
  createdBy: 'me',
  createdAt: '2026-09-01T09:00:00.000Z',
  lastMessageAt: '2026-09-01T12:00:00.000Z',
  lastReadAt: '2026-09-01T10:00:00.000Z',
  ...over,
});

const message = (over: Partial<Message> = {}): Message => ({
  id: `m-${Math.random()}`,
  spaceId: null,
  conversationId: 'c-1',
  authorId: 'them',
  body: 'hello',
  sentAt: '2026-09-01T11:00:00.000Z',
  reactions: [],
  ...over,
});

describe('unreadCount', () => {
  it('counts only messages newer than the read receipt', () => {
    const messages = [
      message({ sentAt: '2026-09-01T09:30:00.000Z' }),
      message({ sentAt: '2026-09-01T11:00:00.000Z' }),
      message({ sentAt: '2026-09-01T12:00:00.000Z' }),
    ];
    expect(unreadCount(conversation(), messages, 'me')).toBe(2);
  });

  it('never counts your own messages against you', () => {
    const messages = [
      message({ authorId: 'me', sentAt: '2026-09-01T11:00:00.000Z' }),
      message({ authorId: 'them', sentAt: '2026-09-01T11:30:00.000Z' }),
    ];
    expect(unreadCount(conversation(), messages, 'me')).toBe(1);
  });

  it('ignores messages belonging to another conversation', () => {
    const messages = [message({ conversationId: 'c-2' })];
    expect(unreadCount(conversation(), messages, 'me')).toBe(0);
  });

  it('ignores space messages sharing the same array', () => {
    const messages = [
      message({ conversationId: undefined, spaceId: 'sp-1' }),
      message(),
    ];
    expect(unreadCount(conversation(), messages, 'me')).toBe(1);
  });
});

describe('mapConversation', () => {
  const row = {
    id: 'c-1',
    kind: 'direct',
    title: null,
    created_by: 'me',
    created_at: '2026-09-01T09:00:00.000Z',
    last_message_at: '2026-09-01T12:00:00.000Z',
  };

  it('reads the caller’s own read receipt off their membership row', () => {
    const mapped = mapConversation(
      row,
      [
        { conversation_id: 'c-1', user_id: 'me', joined_at: row.created_at, last_read_at: '2026-09-01T10:00:00.000Z' },
        { conversation_id: 'c-1', user_id: 'them', joined_at: row.created_at, last_read_at: '2026-09-01T12:00:00.000Z' },
      ],
      'me',
    );
    expect(mapped.lastReadAt).toBe('2026-09-01T10:00:00.000Z');
    expect(mapped.memberIds).toEqual(['me', 'them']);
  });

  it('falls back to the creation time when there is no receipt', () => {
    const mapped = mapConversation(row, [], 'me');
    expect(mapped.lastReadAt).toBe(row.created_at);
  });

  it('keeps an unknown kind out of the model', () => {
    expect(mapConversation({ ...row, kind: 'broadcast' }, [], 'me').kind).toBe('direct');
  });
});

describe('the reducer’s conversation cases', () => {
  // The fixtures the prototype boots with would drown the assertions; what is
  // under test is how conversation messages coexist with space ones.
  const base: AppState = { ...initialState, currentMemberId: 'me', messages: [] };

  it('hydrating conversations leaves space messages alone', () => {
    const withSpaceMessage: AppState = {
      ...base,
      messages: [message({ conversationId: undefined, spaceId: 'sp-1', id: 'keep' })],
    };
    const next = reducer(withSpaceMessage, {
      type: 'hydrate-direct',
      snapshot: {
        conversations: [conversation()],
        messages: [message({ id: 'dm-1' })],
        participants: [],
      },
    });

    expect(next.messages.map((m) => m.id)).toEqual(['keep', 'dm-1']);
    expect(next.activeConversationId).toBe('c-1');
    expect(next.directHydrated).toBe(true);
  });

  it('re-hydrating replaces conversation messages rather than duplicating them', () => {
    const once = reducer(base, {
      type: 'hydrate-direct',
      snapshot: { conversations: [conversation()], messages: [message({ id: 'dm-1' })], participants: [] },
    });
    const twice = reducer(once, {
      type: 'hydrate-direct',
      snapshot: { conversations: [conversation()], messages: [message({ id: 'dm-1' })], participants: [] },
    });
    expect(twice.messages).toHaveLength(1);
  });

  it('selecting a conversation switches scope with it', () => {
    const next = reducer(base, { type: 'select-conversation', conversationId: 'c-9' });
    expect(next.scope).toBe('direct');
    expect(next.activeConversationId).toBe('c-9');
  });

  it('selecting a space switches the scope back', () => {
    const inDirect = reducer(base, { type: 'select-conversation', conversationId: 'c-9' });
    expect(reducer(inDirect, { type: 'select-space', spaceId: 'sp-general' }).scope).toBe('server');
  });

  it('a sent conversation message clears that conversation’s draft', () => {
    const drafted: AppState = { ...base, drafts: { 'c-1': 'half a thought', 'sp-1': 'kept' } };
    const next = reducer(drafted, { type: 'send-message', message: message({ id: 'dm-2', authorId: 'me', body: 'half a thought' }) });
    expect(next.drafts['c-1']).toBe('');
    expect(next.drafts['sp-1']).toBe('kept');
  });

  it('leaving a conversation drops it and its messages, and moves on', () => {
    const loaded = reducer(base, {
      type: 'hydrate-direct',
      snapshot: {
        conversations: [conversation(), conversation({ id: 'c-2' })],
        messages: [message({ id: 'dm-1' }), message({ id: 'dm-2', conversationId: 'c-2' })],
        participants: [],
      },
    });
    const next = reducer(loaded, { type: 'remove-conversation', conversationId: 'c-1' });

    expect(next.conversations.map((c) => c.id)).toEqual(['c-2']);
    expect(next.messages.map((m) => m.id)).toEqual(['dm-2']);
    expect(next.activeConversationId).toBe('c-2');
  });

  it('marking read moves only that conversation’s receipt', () => {
    const loaded = reducer(base, {
      type: 'hydrate-direct',
      snapshot: {
        conversations: [conversation(), conversation({ id: 'c-2' })],
        messages: [],
        participants: [],
      },
    });
    const at = '2026-09-02T08:00:00.000Z';
    const next = reducer(loaded, { type: 'mark-conversation-read', conversationId: 'c-1', at });

    expect(next.conversations.find((c) => c.id === 'c-1')?.lastReadAt).toBe(at);
    expect(next.conversations.find((c) => c.id === 'c-2')?.lastReadAt).not.toBe(at);
  });
});
