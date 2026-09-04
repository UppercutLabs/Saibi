import { describe, expect, it } from 'vitest';

import { initialState, reducer, type AppState } from '../state/appState';
import { passportOf, showcaseOf, stampForEvent } from '../state/selectors';
import { SHOWCASE_LIMIT } from '../types/domain';

const eventById = (state: AppState, id: string) => {
  const found = state.events.find((event) => event.id === id);
  if (!found) throw new Error(`no event ${id}`);
  return found;
};

describe('the door', () => {
  it('stamps somebody in: attendance and the passport entry land together', () => {
    const stamp = stampForEvent(initialState, 'evt-breakfast');
    expect(stamp).toBeDefined();

    const state = reducer(initialState, {
      type: 'set-attendance',
      eventId: 'evt-breakfast',
      memberId: 'm-theo',
      stampId: stamp!.id,
      attended: true,
    });

    expect(eventById(state, 'evt-breakfast').attendedIds).toContain('m-theo');
    expect(passportOf(state, 'm-theo').map((entry) => entry.stampId)).toContain(stamp!.id);
  });

  it('registers a walk-in as having come, not only as having been stamped', () => {
    const stamp = stampForEvent(initialState, 'evt-builder-night')!;
    // Zainab is on the waiting list for this one, so she is not counted as going.
    expect(eventById(initialState, 'evt-builder-night').waitlistIds).toContain('m-zainab');

    const state = reducer(initialState, {
      type: 'set-attendance',
      eventId: 'evt-builder-night',
      memberId: 'm-zainab',
      stampId: stamp.id,
      attended: true,
    });

    const event = eventById(state, 'evt-builder-night');
    expect(event.attendeeIds).toContain('m-zainab');
    expect(event.waitlistIds).not.toContain('m-zainab');
  });

  it('takes the stamp back when the door corrects itself', () => {
    const stamp = stampForEvent(initialState, 'evt-run-club')!;
    let state = reducer(initialState, {
      type: 'set-attendance',
      eventId: 'evt-run-club',
      memberId: 'm-theo',
      stampId: stamp.id,
      attended: true,
    });
    state = reducer(state, {
      type: 'set-attendance',
      eventId: 'evt-run-club',
      memberId: 'm-theo',
      stampId: stamp.id,
      attended: false,
    });

    expect(eventById(state, 'evt-run-club').attendedIds).not.toContain('m-theo');
    expect(passportOf(state, 'm-theo')).toHaveLength(0);
  });

  it('does not award the same stamp twice', () => {
    const stamp = stampForEvent(initialState, 'evt-run-club')!;
    let state = initialState;
    for (let i = 0; i < 3; i += 1) {
      state = reducer(state, {
        type: 'set-attendance',
        eventId: 'evt-run-club',
        memberId: 'm-theo',
        stampId: stamp.id,
        attended: true,
      });
    }
    expect(passportOf(state, 'm-theo')).toHaveLength(1);
  });
});

describe('the showcase', () => {
  it('adds and removes a stamp the member holds', () => {
    let state = reducer(initialState, {
      type: 'toggle-showcase-stamp',
      stampId: 'stp-breakfast',
    });
    expect(showcaseOf(state, state.currentMemberId).map((s) => s.id)).toContain('stp-breakfast');

    state = reducer(state, { type: 'toggle-showcase-stamp', stampId: 'stp-breakfast' });
    expect(showcaseOf(state, state.currentMemberId).map((s) => s.id)).not.toContain(
      'stp-breakfast',
    );
  });

  it('stops at five rather than silently dropping one already chosen', () => {
    let state = initialState;
    for (const id of ['stp-breakfast', 'stp-bramble-harvest', 'stp-tessel-typecrawl']) {
      state = reducer(state, { type: 'toggle-showcase-stamp', stampId: id });
    }
    expect(state.showcase).toHaveLength(SHOWCASE_LIMIT);
    // The first four were already there; the sixth is refused outright.
    expect(state.showcase).toContain('stp-hermes-dayone');
    expect(state.showcase).not.toContain('stp-tessel-typecrawl');
  });

  it('never shows a stamp the member does not hold', () => {
    // Bramble's stamp is in Priya's passport; Halyard's is not in Kwame's.
    const state = initialState;
    expect(showcaseOf(state, 'm-priya').map((s) => s.id)).toContain('stp-halyard-founders');

    const forged = {
      ...state,
      passport: { ...state.passport, 'm-priya': [] },
    };
    expect(showcaseOf(forged, 'm-priya')).toHaveLength(0);
  });
});

describe('stamp designs', () => {
  it('edits the design in place rather than adding a second stamp', () => {
    const before = initialState.stamps.length;
    const stamp = stampForEvent(initialState, 'evt-breakfast')!;
    const state = reducer(initialState, {
      type: 'upsert-stamp',
      stamp: { ...stamp, shape: 'diamond', ink: '#123456' },
    });

    expect(state.stamps).toHaveLength(before);
    expect(stampForEvent(state, 'evt-breakfast')).toMatchObject({
      shape: 'diamond',
      ink: '#123456',
    });
  });
});
