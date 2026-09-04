import type { ID, PassportEntry, Stamp } from '../types/domain';

/**
 * Pass[port] fixtures.
 *
 * Two kinds of stamp are represented deliberately. The first five belong to
 * events that still exist, so the events space can show members the stamp they
 * would earn by turning up. The rest belong to nights that have already
 * happened and whose events are long gone — which is the whole point of the
 * design living on the stamp rather than being derived from the event.
 */
export const stamps: Stamp[] = [
  {
    id: 'stp-run-club',
    serverId: 'srv-hermes',
    issuer: 'Hermes Labs',
    eventId: 'evt-run-club',
    name: 'Hermes Run Club',
    place: 'Victoria Park, London',
    glyph: '5K',
    shape: 'oval',
    mark: 'run-club',
    ink: '#d81339',
    inkSoft: '#3a1620',
    issuedOn: '2026-09-04',
  },
  {
    id: 'stp-builder-night',
    serverId: 'srv-hermes',
    issuer: 'Hermes Labs',
    eventId: 'evt-builder-night',
    name: 'AI Builder Night',
    place: 'Kreuzberg, Berlin',
    glyph: '',
    shape: 'hex',
    mark: 'build-night',
    ink: '#4f5fef',
    inkSoft: '#1b2049',
    issuedOn: '2026-09-11',
  },
  {
    id: 'stp-breakfast',
    serverId: 'srv-hermes',
    issuer: 'Hermes Labs',
    eventId: 'evt-breakfast',
    name: 'Developer Breakfast',
    place: 'Arnold Circus, London',
    glyph: '',
    shape: 'round',
    mark: 'breakfast',
    ink: '#f0a202',
    inkSoft: '#2f2326',
    issuedOn: '2026-09-25',
  },
  {
    id: 'stp-coworking',
    serverId: 'srv-hermes',
    issuer: 'Hermes Labs',
    eventId: 'evt-coworking',
    name: 'Thursday Coworking',
    place: 'Spitalfields, London',
    glyph: '',
    shape: 'diamond',
    mark: 'coworking',
    ink: '#12b886',
    inkSoft: '#0e2b2b',
    issuedOn: '2026-09-17',
  },
  {
    id: 'stp-release-talk',
    serverId: 'srv-hermes',
    issuer: 'Hermes Labs',
    eventId: 'evt-release-talk',
    name: 'Release Walkthrough 0.9',
    place: 'Main Stage',
    glyph: '0.9',
    shape: 'shield',
    mark: 'talk',
    ink: '#8b5cf6',
    inkSoft: '#3a1620',
    issuedOn: '2026-09-09',
  },

  /* ------------------------------------------------- nights already spent */

  {
    id: 'stp-hermes-summit',
    serverId: 'srv-hermes',
    issuer: 'Hermes Labs',
    name: 'Hermes Summit 2026',
    place: 'Lisbon',
    glyph: 'HS26',
    shape: 'round',
    mark: 'seal',
    ink: '#ef143e',
    inkSoft: '#4a0715',
    issuedOn: '2026-05-14',
  },
  {
    id: 'stp-hermes-dayone',
    serverId: 'srv-hermes',
    issuer: 'Hermes Labs',
    name: 'Hermes Day One',
    place: 'Shoreditch, London',
    glyph: 'I',
    shape: 'diamond',
    mark: 'seal',
    ink: '#f0a202',
    inkSoft: '#3b2a06',
    issuedOn: '2025-02-19',
  },
  {
    id: 'stp-halyard-founders',
    serverId: 'srv-halyard',
    issuer: 'Halyard',
    name: 'Halyard Founders Night',
    place: 'San Francisco',
    glyph: 'SF',
    shape: 'shield',
    mark: 'talk',
    ink: '#1d29ff',
    inkSoft: '#080d3a',
    issuedOn: '2026-03-06',
  },
  {
    id: 'stp-tessel-typecrawl',
    serverId: 'srv-tessel',
    issuer: 'Tessel Type',
    name: 'Tessel Type Crawl',
    place: 'Amsterdam',
    glyph: 'AB',
    shape: 'oval',
    mark: 'seal',
    ink: '#e07a5f',
    inkSoft: '#2b1410',
    issuedOn: '2026-01-23',
  },
  {
    id: 'stp-bramble-harvest',
    serverId: 'srv-bramble',
    issuer: 'Bramble',
    name: 'Bramble Harvest Hack',
    place: 'Porto',
    glyph: '',
    shape: 'hex',
    mark: 'build-night',
    ink: '#2bc48a',
    inkSoft: '#08251a',
    issuedOn: '2025-10-11',
  },
];

/** Awarded stamps, keyed by member. Nobody stamps themselves. */
export const passport: Record<ID, PassportEntry[]> = {
  'm-priya': [
    entry('stp-hermes-dayone', 'm-priya', '2025-02-19T20:10:00Z', 'm-marguerite'),
    entry('stp-halyard-founders', 'm-priya', '2026-03-06T03:40:00Z', 'm-elias'),
    entry('stp-tessel-typecrawl', 'm-priya', '2026-01-23T21:15:00Z', 'm-hana'),
    entry('stp-hermes-summit', 'm-priya', '2026-05-14T09:20:00Z', 'm-marguerite'),
    entry('stp-bramble-harvest', 'm-priya', '2025-10-11T10:05:00Z', 'm-aoife'),
    entry('stp-run-club', 'm-priya', '2026-08-25T06:35:00Z', 'm-nnamdi', 'evt-run-club'),
    entry('stp-breakfast', 'm-priya', '2026-07-31T07:35:00Z', 'm-nnamdi'),
  ],
  'm-marguerite': [
    entry('stp-hermes-dayone', 'm-marguerite', '2025-02-19T20:10:00Z', 'm-priya'),
    entry('stp-hermes-summit', 'm-marguerite', '2026-05-14T09:20:00Z', 'm-priya'),
    entry('stp-halyard-founders', 'm-marguerite', '2026-03-06T03:40:00Z', 'm-elias'),
  ],
  'm-nnamdi': [
    entry('stp-run-club', 'm-nnamdi', '2026-09-04T07:45:00Z', 'm-kwame', 'evt-run-club'),
    entry('stp-breakfast', 'm-nnamdi', '2026-07-31T07:35:00Z', 'm-kwame'),
    entry('stp-hermes-summit', 'm-nnamdi', '2026-05-14T09:20:00Z', 'm-marguerite'),
  ],
  'm-kwame': [
    entry('stp-run-club', 'm-kwame', '2026-09-04T07:45:00Z', 'm-nnamdi', 'evt-run-club'),
    entry('stp-breakfast', 'm-kwame', '2026-07-31T07:35:00Z', 'm-nnamdi'),
  ],
  'm-mira': [
    entry('stp-run-club', 'm-mira', '2026-09-04T07:45:00Z', 'm-nnamdi', 'evt-run-club'),
    entry('stp-bramble-harvest', 'm-mira', '2025-10-11T10:05:00Z', 'm-aoife'),
  ],
  'm-lucia': [entry('stp-run-club', 'm-lucia', '2026-09-04T07:45:00Z', 'm-nnamdi', 'evt-run-club')],
  'm-sena': [entry('stp-hermes-summit', 'm-sena', '2026-05-14T09:20:00Z', 'm-marguerite')],
  'm-elias': [
    entry('stp-halyard-founders', 'm-elias', '2026-03-06T03:40:00Z', 'm-marguerite'),
    entry('stp-hermes-summit', 'm-elias', '2026-05-14T09:20:00Z', 'm-marguerite'),
  ],
};

function entry(
  stampId: ID,
  memberId: ID,
  awardedAt: string,
  awardedById: ID,
  eventId?: ID,
): PassportEntry {
  return { stampId, memberId, awardedAt, awardedById, eventId };
}

export function replaceStamps(next: Stamp[]) {
  stamps.length = 0;
  stamps.push(...next);
}

export const stampById = (id: ID | undefined | null): Stamp | undefined =>
  id ? stamps.find((stamp) => stamp.id === id) : undefined;

export const stampForEvent = (eventId: ID | undefined | null): Stamp | undefined =>
  eventId ? stamps.find((stamp) => stamp.eventId === eventId) : undefined;
