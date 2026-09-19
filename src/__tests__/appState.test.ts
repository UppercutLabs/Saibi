import { describe, expect, it } from 'vitest';

import type { CommunitySnapshot } from '../adapters/communityMap';
import { servers, spaces } from '../data/servers';
import { initialState, reducer, type AppState } from '../state/appState';
import { splitReputation } from '../state/reputation';
import { reputationOf } from '../state/selectors';

const question = (state: AppState, id: string) => {
  const found = state.questions.find((q) => q.id === id);
  if (!found) throw new Error(`no question ${id}`);
  return found;
};

const snapshot = (overrides: Partial<CommunitySnapshot> = {}): CommunitySnapshot => ({
  currentMemberId: initialState.currentMemberId,
  members: [],
  servers,
  spaces,
  memberships: [],
  messages: [],
  activeServerId: 'srv-hermes',
  activeSpaceIdByServer: {
    'srv-hermes': 'sp-general',
    'srv-halyard': 'sp-hal-general',
  },
  activeThemeByServer: {},
  unread: {},
  reads: {},
  reputation: {},
  roles: [],
  ledger: [],
  questions: [],
  articles: [],
  chapters: [],
  events: [],
  projects: [],
  repositories: [],
  cosmetics: [],
  themes: [],
  rooms: {},
  rsvps: {},
  agents: {},
  stamps: [],
  passport: {},
  showcaseStampIds: [],
  equipped: { frameId: null, bannerId: null, badgeIds: [] },
  ...overrides,
});

describe('navigation', () => {
  it('remembers the last space per server, so switching back returns you there', () => {
    let state = reducer(initialState, { type: 'select-space', spaceId: 'sp-help' });
    state = reducer(state, { type: 'select-server', serverId: 'srv-halyard' });
    expect(state.activeSpaceIdByServer['srv-halyard']).toBe('sp-hal-general');

    state = reducer(state, { type: 'select-server', serverId: 'srv-hermes' });
    expect(state.activeSpaceIdByServer['srv-hermes']).toBe('sp-help');
  });

  it('keeps unread until the conversation has actually been read', () => {
    expect(initialState.unread['sp-general'].hasUnread).toBe(true);
    const state = reducer(initialState, { type: 'select-space', spaceId: 'sp-general' });
    expect(state.unread['sp-general']).toEqual(initialState.unread['sp-general']);
  });

  it('keeps a draft per space and clears only the one that was sent', () => {
    let state = reducer(initialState, { type: 'set-draft', spaceId: 'sp-general', value: 'hello' });
    state = reducer(state, { type: 'set-draft', spaceId: 'sp-showcase', value: 'other' });
    state = reducer(state, { type: 'append-draft', spaceId: 'sp-general', value: '@hanak' });
    expect(state.drafts['sp-general']).toBe('hello @hanak');

    state = reducer(state, {
      type: 'send-message',
      message: {
        id: 'm1',
        spaceId: 'sp-general',
        authorId: 'm-priya',
        body: 'hello @hanak',
        sentAt: '2026-09-03T12:00:00Z',
        reactions: [],
      },
    });
    expect(state.drafts['sp-general']).toBe('');
    expect(state.drafts['sp-showcase']).toBe('other');
  });

  it('does not duplicate a message that realtime already inserted', () => {
    const message = {
      id: 'live-1',
      spaceId: 'sp-general',
      authorId: 'm-priya',
      body: 'hello',
      sentAt: '2026-09-03T12:00:00Z',
      reactions: [],
    };
    let state = reducer(initialState, { type: 'send-message', message });
    state = reducer(state, { type: 'send-message', message });
    expect(state.messages.filter((item) => item.id === 'live-1')).toHaveLength(1);
  });

  it('keeps the current server, channel, direct messages and presence during a background hydrate', () => {
    const directMessage = {
      id: 'dm-1',
      spaceId: null,
      conversationId: 'conversation-1',
      authorId: 'm-hana',
      body: 'still here',
      sentAt: '2026-09-17T12:00:00Z',
      reactions: [],
    };
    const before: AppState = {
      ...initialState,
      activeServerId: 'srv-halyard',
      activeSpaceIdByServer: {
        ...initialState.activeSpaceIdByServer,
        'srv-halyard': 'sp-hal-help',
      },
      messages: [...initialState.messages, directMessage],
      presence: { 'm-hana': 'online' },
    };

    const state = reducer(before, { type: 'hydrate-community', snapshot: snapshot() });

    expect(state.activeServerId).toBe('srv-halyard');
    expect(state.activeSpaceIdByServer['srv-halyard']).toBe('sp-hal-help');
    expect(state.messages).toContainEqual(directMessage);
    expect(state.presence).toEqual({ 'm-hana': 'online' });
  });

  it('falls back to the server default when the selected channel was deleted elsewhere', () => {
    const before: AppState = {
      ...initialState,
      activeServerId: 'srv-halyard',
      activeSpaceIdByServer: {
        ...initialState.activeSpaceIdByServer,
        'srv-halyard': 'sp-hal-help',
      },
    };
    const withoutSelected = spaces.filter((space) => space.id !== 'sp-hal-help');

    const state = reducer(before, {
      type: 'hydrate-community',
      snapshot: snapshot({ spaces: withoutSelected }),
    });

    expect(state.activeSpaceIdByServer['srv-halyard']).toBe('sp-hal-general');
  });
});

describe('reactions', () => {
  it('adds, then removes, and drops an empty reaction entirely', () => {
    let state = reducer(initialState, { type: 'toggle-reaction', messageId: 'msg-g1', emoji: '🎉' });
    const added = state.messages.find((m) => m.id === 'msg-g1');
    expect(added?.reactions[0]).toEqual({
      emoji: '🎉',
      customEmojiId: undefined,
      memberIds: ['m-priya'],
    });

    state = reducer(state, { type: 'toggle-reaction', messageId: 'msg-g1', emoji: '🎉' });
    expect(state.messages.find((m) => m.id === 'msg-g1')?.reactions).toEqual([]);
  });
});

describe('accepting solutions', () => {
  it('marks the chosen answers, awards reputation, and writes the ledger', () => {
    const q = question(initialState, 'q-streaming');
    const awards = splitReputation(q, ['ans-s2', 'ans-s3'], {});

    const before = reputationOf(initialState, 'm-hana', 'srv-hermes');
    const state = reducer(initialState, {
      type: 'accept-solutions',
      questionId: 'q-streaming',
      answerIds: ['ans-s2', 'ans-s3'],
      awards,
    });

    const solved = question(state, 'q-streaming');
    expect(solved.status).toBe('solved');
    expect(solved.answers.filter((a) => a.markedAsSolution).map((a) => a.id)).toEqual([
      'ans-s2',
      'ans-s3',
    ]);
    expect(reputationOf(state, 'm-hana', 'srv-hermes')).toBe(before + 30);
    expect(state.ledger[0].reason).toBe('solution-split');
  });

  it('leaves reputation in every other server untouched', () => {
    const q = question(initialState, 'q-streaming');
    const state = reducer(initialState, {
      type: 'accept-solutions',
      questionId: 'q-streaming',
      answerIds: ['ans-s2'],
      awards: splitReputation(q, ['ans-s2'], {}),
    });
    expect(reputationOf(state, 'm-hana', 'srv-bramble')).toBe(
      reputationOf(initialState, 'm-hana', 'srv-bramble'),
    );
  });
});

describe('promoting to the knowledge base', () => {
  it('is an explicit action that creates one article and credits the author', () => {
    const before = initialState.articles.length;
    const state = reducer(initialState, {
      type: 'promote-article',
      questionId: 'q-deadlock',
      answerId: 'ans-d1',
    });

    expect(state.articles).toHaveLength(before + 1);
    expect(state.articles[0].sourceQuestionId).toBe('q-deadlock');
    expect(state.articles[0].promotedById).toBe(initialState.currentMemberId);
    expect(question(state, 'q-deadlock').promotedArticleId).toBe(state.articles[0].id);
    expect(state.ledger[0].reason).toBe('knowledge-promoted');
  });

  it('never happens as a side effect of accepting a solution', () => {
    const q = question(initialState, 'q-streaming');
    const state = reducer(initialState, {
      type: 'accept-solutions',
      questionId: 'q-streaming',
      answerIds: ['ans-s2'],
      awards: splitReputation(q, ['ans-s2'], {}),
    });
    expect(state.articles).toHaveLength(initialState.articles.length);
    expect(question(state, 'q-streaming').promotedArticleId).toBeUndefined();
  });
});

describe('live rooms', () => {
  it('refuses a join while the room is closed', () => {
    expect(initialState.rooms['sp-pairing'].state).toBe('closed');
    const state = reducer(initialState, { type: 'join-room', spaceId: 'sp-pairing' });
    expect(state.joinedRoomSpaceId).toBeNull();
    expect(state.rooms['sp-pairing'].participants).toHaveLength(0);
  });

  it('opens, joins, mutes and leaves', () => {
    let state = reducer(initialState, {
      type: 'set-room-state',
      spaceId: 'sp-pairing',
      state: 'open',
      byMemberId: 'm-priya',
    });
    state = reducer(state, { type: 'join-room', spaceId: 'sp-pairing' });
    expect(state.joinedRoomSpaceId).toBe('sp-pairing');

    const self = () =>
      state.rooms['sp-pairing'].participants.find((p) => p.memberId === 'm-priya');
    expect(self()?.muted).toBe(true);

    state = reducer(state, { type: 'toggle-self-mute' });
    expect(self()?.muted).toBe(false);

    state = reducer(state, { type: 'leave-room' });
    expect(state.joinedRoomSpaceId).toBeNull();
    expect(state.rooms['sp-pairing'].participants).toHaveLength(0);
  });

  it('closing a room disconnects everyone, which is the point of closing it', () => {
    let state = reducer(initialState, { type: 'join-room', spaceId: 'sp-stage' });
    expect(state.rooms['sp-stage'].participants.length).toBeGreaterThan(1);

    state = reducer(state, {
      type: 'set-room-state',
      spaceId: 'sp-stage',
      state: 'closed',
      byMemberId: 'm-priya',
    });
    expect(state.rooms['sp-stage'].participants).toEqual([]);
    expect(state.rooms['sp-stage'].openedById).toBeNull();
    expect(state.joinedRoomSpaceId).toBeNull();
  });
});

describe('cosmetics', () => {
  it('equips and removes a frame', () => {
    let state = reducer(initialState, {
      type: 'equip-cosmetic',
      kind: 'frame',
      cosmeticId: 'cos-frame-ring',
    });
    expect(state.equipped.frameId).toBe('cos-frame-ring');
    state = reducer(state, { type: 'equip-cosmetic', kind: 'frame', cosmeticId: null });
    expect(state.equipped.frameId).toBeNull();
  });

  it('keeps at most three pinned badges', () => {
    let state = initialState;
    for (const id of ['cos-badge-founder', 'cos-badge-helper', 'cos-badge-chapter']) {
      state = reducer(state, { type: 'toggle-badge', cosmeticId: id });
    }
    expect(state.equipped.badgeIds.length).toBeLessThanOrEqual(3);
  });
});

describe('message history and live reconciliation', () => {
  const original = { id: 'history-1', spaceId: 'sp-general', authorId: 'other', body: 'hello', sentAt: '2026-09-19T10:00:00.123456Z', reactions: [] };
  it('keeps a draft when a remote message arrives or an earlier page loads', () => {
    const before = { ...initialState, messages: [], drafts: { 'sp-general': 'still typing' } };
    const received = reducer(before, { type: 'receive-message', message: original, inserted: true });
    const paged = reducer(received, { type: 'message-page', homeId: 'sp-general', messages: [original], replace: false });
    expect(paged.drafts['sp-general']).toBe('still typing');
    expect(paged.messages).toHaveLength(1);
  });
  it('updates edits and pins without losing reactions or double-counting unread', () => {
    const before = { ...initialState, messages: [], unread: {} };
    const received = reducer(before, { type: 'receive-message', message: original, inserted: true });
    const reacted = reducer(received, { type: 'set-reactions', messageId: original.id, reactions: [{ emoji: '👍', memberIds: ['other'] }] });
    const edited = reducer(reacted, { type: 'receive-message', message: { ...original, body: 'edited', pinned: true }, inserted: false });
    expect(edited.messages[0]).toMatchObject({ body: 'edited', pinned: true });
    expect(edited.messages[0].reactions).toHaveLength(1);
    expect(edited.unread['sp-general'].count).toBe(1);
  });
  it('purges inaccessible message and draft caches on an access refresh', () => {
    const before = { ...initialState, messages: [{ ...original, spaceId: 'private-removed' }], drafts: { 'private-removed': 'private draft' } };
    const next = reducer(before, { type: 'hydrate-community', snapshot: snapshot() });
    expect(next.messages).toHaveLength(0);
    expect(next.drafts['private-removed']).toBeUndefined();
  });
  it('keeps text entered while a previous message was sending', () => {
    const before = { ...initialState, messages: [], drafts: { 'sp-general': 'my next message' } };
    const next = reducer(before, { type: 'send-message', message: { ...original, authorId: initialState.currentMemberId, body: 'previous message' } });
    expect(next.drafts['sp-general']).toBe('my next message');
  });
});

describe('history refresh',()=>{
  it('removes stale rows while preserving messages and edits received during refresh',()=>{
    const message=(id:string,body=id)=>({id,body,spaceId:'sp-general',authorId:'m-priya',sentAt:'2026-09-19T10:00:00Z',reactions:[]});
    const baseline=[message('removed'),message('updated'),message('older'),message('deleted-during-refresh')];
    const current={...initialState,messages:[message('removed'),message('updated','live edit'),message('older'),message('arrived-late'),{...message('different-home'),spaceId:'elsewhere'}]};
    const result=reducer(current,{type:'refresh-message-page',homeId:'sp-general',baseline,messages:[message('updated','server edit'),message('older'),message('deleted-during-refresh'),message('new-page')]});
    expect(result.messages.map(m=>m.id).sort()).toEqual(['arrived-late','different-home','new-page','older','updated']);
    expect(result.messages.find(m=>m.id==='updated')?.body).toBe('live edit');
  });
});
