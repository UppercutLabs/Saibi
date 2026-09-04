import { describe, expect, it } from 'vitest';

import {
  activeMention,
  addressesHandle,
  applyMention,
  rankCandidates,
  type MentionCandidate,
} from '../components/chat/mentions';

const candidate = (over: Partial<MentionCandidate>): MentionCandidate => ({
  id: 'm-1',
  handle: 'priya',
  displayName: 'Priya Raman',
  kind: 'member',
  ...over,
});

describe('activeMention', () => {
  it('opens on an @ at the start of the message', () => {
    expect(activeMention('@pri', 4)).toEqual({ query: 'pri', start: 0, end: 4 });
  });

  it('opens on an @ after a space, mid-sentence', () => {
    const text = 'can you look at this @mar';
    expect(activeMention(text, text.length)?.query).toBe('mar');
  });

  it('opens with an empty query the moment @ is typed', () => {
    expect(activeMention('hello @', 7)).toEqual({ query: '', start: 6, end: 7 });
  });

  /** Otherwise typing an email address would summon the picker. */
  it('stays shut for an @ that follows a word', () => {
    expect(activeMention('ted@example.com', 3)).toBeNull();
    expect(activeMention('ted@exa', 7)).toBeNull();
  });

  it('closes once a space is typed after the handle', () => {
    expect(activeMention('@priya ', 7)).toBeNull();
  });

  it('reads the mention the caret is inside, not the last one in the line', () => {
    const text = '@priya and @mar are both on it';
    // caret just after "@mar"
    expect(activeMention(text, 15)?.query).toBe('mar');
    // caret inside the first handle
    expect(activeMention(text, 4)?.query).toBe('pri');
  });

  it('ignores a caret outside the text', () => {
    expect(activeMention('@priya', 0)).toBeNull();
    expect(activeMention('@priya', 99)).toBeNull();
  });
});

describe('rankCandidates', () => {
  const people = [
    candidate({ id: 'a', handle: 'marguerite', displayName: 'Marguerite Doyle' }),
    candidate({ id: 'b', handle: 'emma', displayName: 'Emma Marsh' }),
    candidate({ id: 'c', handle: 'hana', displayName: 'Hana Ito' }),
    candidate({ id: 'd', handle: 'hermes', displayName: 'Hermes Support', kind: 'agent' }),
  ];

  it('shows everybody before anything is typed', () => {
    expect(rankCandidates(people, '')).toHaveLength(4);
  });

  it('puts a handle that starts with the query above one that merely contains it', () => {
    const ranked = rankCandidates(people, 'ma');
    expect(ranked[0].handle).toBe('marguerite');
    expect(ranked.map((c) => c.handle)).toContain('emma');
  });

  it('matches on display name as well as handle', () => {
    expect(rankCandidates(people, 'ito').map((c) => c.id)).toEqual(['c']);
  });

  it('drops what does not match at all', () => {
    expect(rankCandidates(people, 'zzz')).toEqual([]);
  });

  /** A person is the more likely thing to be addressing. */
  it('sorts the agent last when it ties with a person', () => {
    const tied = [
      candidate({ id: 'agent', handle: 'helper', displayName: 'Helper', kind: 'agent' }),
      candidate({ id: 'person', handle: 'help-desk', displayName: 'Help Desk' }),
    ];
    expect(rankCandidates(tied, 'help')[0].kind).toBe('member');
  });

  it('caps the list', () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      candidate({ id: `m-${i}`, handle: `member${i}` }),
    );
    expect(rankCandidates(many, 'member')).toHaveLength(8);
  });
});

describe('applyMention', () => {
  it('replaces the typed fragment and leaves the caret after a space', () => {
    const mention = activeMention('hey @pri', 8)!;
    expect(applyMention('hey @pri', mention, 'priya')).toEqual({
      text: 'hey @priya ',
      caret: 11,
    });
  });

  /** "@priya , are you around" is what a naive trailing space produces. */
  it('does not push a space in front of punctuation the sentence already has', () => {
    const text = 'hey @pri, are you around';
    const mention = activeMention(text, 8)!;
    const result = applyMention(text, mention, 'priya');
    expect(result.text).toBe('hey @priya, are you around');
    expect(result.text.slice(0, result.caret)).toBe('hey @priya');
  });

  it('does add a space when it would otherwise glue the handle to a word', () => {
    const text = '@pridef';
    const mention = activeMention(text, 4)!;
    expect(applyMention(text, mention, 'priya').text).toBe('@priya def');
  });

  it('does not add a second space when one already follows', () => {
    const text = '@pri and hana';
    const mention = activeMention(text, 4)!;
    expect(applyMention(text, mention, 'priya').text).toBe('@priya and hana');
  });
});

describe('addressesHandle', () => {
  it('sees the handle at the start or after a space', () => {
    expect(addressesHandle('@hermes what version is this', 'hermes')).toBe(true);
    expect(addressesHandle('hey @hermes', 'hermes')).toBe(true);
  });

  it('is not case sensitive', () => {
    expect(addressesHandle('@Hermes hello', 'hermes')).toBe(true);
  });

  /** Otherwise "@hermes-bot" would wake "@hermes" as well. */
  it('does not fire on a longer handle that starts the same', () => {
    expect(addressesHandle('@hermes-bot hello', 'hermes')).toBe(false);
  });

  it('does not fire on an email address or a bare word', () => {
    expect(addressesHandle('mail me at ted@hermes.dev', 'hermes')).toBe(false);
    expect(addressesHandle('hermes is down', 'hermes')).toBe(false);
  });

  it('is false for an empty handle rather than matching every @', () => {
    expect(addressesHandle('@ anything', '')).toBe(false);
  });

  it('treats a handle with regex characters literally', () => {
    expect(addressesHandle('@a.b hello', 'a.b')).toBe(true);
    expect(addressesHandle('@axb hello', 'a.b')).toBe(false);
  });
});
