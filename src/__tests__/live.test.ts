import { describe, expect, it } from 'vitest';

import { deriveUnread, groupReactions, type ReactionRow } from '../adapters/presence';
import { mapCosmetic, mapEvent, mapTheme } from '../adapters/community-objects';
import { mapAnswer, mapQuestion } from '../adapters/support';
import { themes } from '../data/themes';

/* ------------------------------------------------------------------ unread */

describe('deriveUnread', () => {
  const base = {
    spaceIds: ['s1', 's2'],
    memberId: 'me',
    handle: 'saint',
  };

  const message = (over: Partial<{ spaceId: string; authorId: string; sentAt: string; body: string }>) => ({
    spaceId: 's1',
    authorId: 'them',
    sentAt: '2026-09-03T12:00:00Z',
    body: 'hello',
    ...over,
  });

  it('marks a space unread when a message arrived after the last read', () => {
    const unread = deriveUnread({
      ...base,
      messages: [message({})],
      reads: { s1: '2026-09-03T11:00:00Z' },
    });
    expect(unread.s1.hasUnread).toBe(true);
    expect(unread.s1.count).toBe(1);
  });

  it('leaves a space read when everything predates the receipt', () => {
    const unread = deriveUnread({
      ...base,
      messages: [message({})],
      reads: { s1: '2026-09-03T13:00:00Z' },
    });
    expect(unread.s1.hasUnread).toBe(false);
    expect(unread.s1.count).toBe(0);
  });

  it('never counts your own message as unread to you', () => {
    const unread = deriveUnread({
      ...base,
      messages: [message({ authorId: 'me' })],
      reads: {},
    });
    expect(unread.s1.hasUnread).toBe(false);
  });

  it('counts a mention separately from the unread total', () => {
    const unread = deriveUnread({
      ...base,
      messages: [message({}), message({ body: 'ping @saint can you look' })],
      reads: {},
    });
    expect(unread.s1.count).toBe(2);
    expect(unread.s1.mentions).toBe(1);
  });

  it('does not match a handle that is only a prefix of a longer one', () => {
    const unread = deriveUnread({
      ...base,
      messages: [message({ body: 'ask @saintly about it' })],
      reads: {},
    });
    expect(unread.s1.mentions).toBe(0);
  });

  it('reports every known space, including ones with no messages at all', () => {
    const unread = deriveUnread({ ...base, messages: [], reads: {} });
    expect(Object.keys(unread).sort()).toEqual(['s1', 's2']);
    expect(unread.s2.hasUnread).toBe(false);
  });
});

/* --------------------------------------------------------------- reactions */

describe('groupReactions', () => {
  const rows: ReactionRow[] = [
    { message_id: 'm1', user_id: 'a', emoji: '👍', server_id: 's' },
    { message_id: 'm1', user_id: 'b', emoji: '👍', server_id: 's' },
    { message_id: 'm1', user_id: 'a', emoji: '🎉', server_id: 's' },
    { message_id: 'm2', user_id: 'c', emoji: '👍', server_id: 's' },
  ];

  it('collapses rows into one entry per emoji, carrying who reacted', () => {
    const grouped = groupReactions(rows);
    const first = grouped.get('m1');
    expect(first).toHaveLength(2);
    expect(first?.find((r) => r.emoji === '👍')?.memberIds.sort()).toEqual(['a', 'b']);
    expect(grouped.get('m2')?.[0].memberIds).toEqual(['c']);
  });
});

/* ------------------------------------------------------------------ themes */

describe('mapTheme', () => {
  const fallback = themes[0].tokens;

  it('fills every token a partial theme leaves out', () => {
    const theme = mapTheme(
      {
        id: 't1',
        name: 'Partial',
        author: 'Somebody',
        server_id: 'srv',
        appearance: 'dark',
        tokens: { accent: '#ff0000' },
        preview: [],
      },
      fallback,
    );
    expect(theme.tokens.accent).toBe('#ff0000');
    expect(theme.tokens['surface-rail']).toBe(fallback['surface-rail']);
  });

  /**
   * The whole safety argument for themes is that a theme author reaches colour
   * tokens and nothing else. Anything that is not a hex colour has to be
   * dropped before it can reach the document.
   */
  it('drops values that are not colours, and keys it does not know', () => {
    const theme = mapTheme(
      {
        id: 't2',
        name: 'Hostile',
        author: 'Somebody',
        server_id: 'srv',
        appearance: 'dark',
        tokens: {
          accent: 'url(https://example.com/x.png)',
          'surface-rail': 'red; position: fixed',
          'display: none': '#000000',
        } as Record<string, string>,
        preview: [],
      },
      fallback,
    );
    expect(theme.tokens.accent).toBe(fallback.accent);
    expect(theme.tokens['surface-rail']).toBe(fallback['surface-rail']);
    expect(Object.keys(theme.tokens)).not.toContain('display: none');
  });
});

/* ------------------------------------------------------------------ events */

describe('mapEvent', () => {
  const row = {
    id: 'e1',
    server_id: 's1',
    chapter_id: null,
    title: 'Build night',
    summary: '',
    blueprint: 'build-night',
    host_id: 'h1',
    starts_at: '2026-10-01T18:00:00Z',
    duration_minutes: 120,
    venue: '',
    address: '',
    capacity: 2,
    proposal_status: 'approved',
    proposed_by: 'h1',
    approved_by: 'h1',
    recurrence_rule: null,
    occurrences: 0,
    cover_from: '#000',
    cover_to: '#111',
    linked_repository_id: null,
    linked_project_id: null,
  };

  it('separates the people going from the people waiting', () => {
    const event = mapEvent(row, [
      { event_id: 'e1', user_id: 'a', state: 'going' },
      { event_id: 'e1', user_id: 'b', state: 'waitlisted' },
      { event_id: 'other', user_id: 'c', state: 'going' },
    ]);
    expect(event.attendeeIds).toEqual(['a']);
    expect(event.waitlistIds).toEqual(['b']);
  });

  it('falls back to a known blueprint rather than trusting the column', () => {
    expect(mapEvent({ ...row, blueprint: 'rave' }, []).blueprint).toBe('talk');
  });
});

/* --------------------------------------------------------------- cosmetics */

describe('mapCosmetic', () => {
  const row = {
    id: 'c1',
    kind: 'frame',
    name: 'Orbit',
    server_id: 'srv',
    source_kind: 'achievement',
    source_detail: 'Answer fifty questions',
    price: 0,
    template: 'orbit',
    color_primary: '#EF143E',
    color_secondary: null,
    accent: 'orbit',
    glyph: null,
  };

  it('reads the source as the shape the interface switches on', () => {
    const cosmetic = mapCosmetic(row, true);
    expect(cosmetic.source).toEqual({
      kind: 'achievement',
      requirement: 'Answer fifty questions',
    });
    expect(cosmetic.owned).toBe(true);
  });

  it('carries one colour when there is no second one', () => {
    expect(mapCosmetic(row, false).style.colors).toEqual(['#EF143E']);
    expect(mapCosmetic({ ...row, color_secondary: '#fff' }, false).style.colors).toHaveLength(2);
  });
});

/* ----------------------------------------------------------------- support */

describe('support mapping', () => {
  const answerRow = {
    id: 'a1',
    question_id: 'q1',
    author_id: 'm1',
    body: 'Try the other flag.',
    is_agent: false,
    agent_kind: null,
    agent_confidence: null,
    marked_as_solution: false,
    awarded_reputation: 0,
    corrects_answer_id: null,
    code: null,
    created_at: '2026-09-03T12:00:00Z',
  };

  it('labels an agent answer and leaves it without an author', () => {
    const answer = mapAnswer(
      { ...answerRow, author_id: null, is_agent: true, agent_confidence: 'high' },
      [],
    );
    expect(answer.authorId).toBeNull();
    expect(answer.agent?.confidence).toBe('high');
  });

  it('leaves a human answer with no agent marker at all', () => {
    expect(mapAnswer(answerRow, ['m2']).agent).toBeUndefined();
    expect(mapAnswer(answerRow, ['m2']).helpfulMemberIds).toEqual(['m2']);
  });

  it('falls back to open for a status the client does not know', () => {
    const question = mapQuestion(
      {
        id: 'q1',
        space_id: 'sp1',
        server_id: 'srv',
        author_id: 'm1',
        title: 'Why',
        body: '',
        tags: null,
        status: 'archived',
        reputation_pool: 60,
        views: 0,
        promoted_article_id: null,
        code: null,
        created_at: '2026-09-03T12:00:00Z',
      },
      [],
    );
    expect(question.status).toBe('open');
    expect(question.tags).toEqual([]);
  });
});
