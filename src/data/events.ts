import type { Chapter, CommunityEvent, Project } from '../types/domain';

export const chapters: Chapter[] = [
  {
    id: 'ch-london',
    serverId: 'srv-hermes',
    name: 'Hermes London',
    city: 'London',
    country: 'United Kingdom',
    memberCount: 412,
    ambassadorIds: ['m-nnamdi'],
    spaceId: 'sp-london',
    foundedOn: '2025-03-08',
  },
  {
    id: 'ch-berlin',
    serverId: 'srv-hermes',
    name: 'Hermes Berlin',
    city: 'Berlin',
    country: 'Germany',
    memberCount: 287,
    ambassadorIds: ['m-sena'],
    spaceId: 'sp-berlin',
    foundedOn: '2025-06-21',
  },
];

/**
 * Events. `proposalStatus` is the important field: members may propose, but an
 * event only reaches the calendar once someone holding `events.approve` has
 * approved it. `evt-coworking` is left awaiting approval so that state is
 * visible without editing data.
 */
export const events: CommunityEvent[] = [
  {
    id: 'evt-run-club',
    serverId: 'srv-hermes',
    chapterId: 'ch-london',
    title: 'Hermes Run Club',
    summary:
      'Five kilometres around the park, then coffee. No pace requirement and nobody is left behind. The long route runs on the first Tuesday of the month.',
    blueprint: 'run-club',
    hostId: 'm-nnamdi',
    ambassadorIds: ['m-nnamdi'],
    startsAt: '2026-09-04T06:30:00Z',
    durationMinutes: 75,
    venue: 'Victoria Park, Bonner Gate',
    address: 'Grove Road, London E3 5TB',
    capacity: 30,
    attendeeIds: ['m-nnamdi', 'm-kwame', 'm-mira', 'm-theo', 'm-marguerite', 'm-lucia'],
    waitlistIds: [],
    attendedIds: ['m-nnamdi', 'm-kwame', 'm-mira', 'm-lucia'],
    proposalStatus: 'approved',
    proposedById: 'm-nnamdi',
    approvedById: 'm-marguerite',
    recurrence: { rule: 'Every Tuesday at 06:30', occurrences: 62 },
    coverGradient: ['#3a1620', '#d81339'],
  },
  {
    id: 'evt-builder-night',
    serverId: 'srv-hermes',
    chapterId: 'ch-berlin',
    title: 'AI Builder Night',
    summary:
      'Three hours, one table, whatever you are building. Two short demos at the end, strictly five minutes each. Bring a laptop and an extension cable if you have one.',
    blueprint: 'build-night',
    hostId: 'm-sena',
    ambassadorIds: ['m-sena'],
    startsAt: '2026-09-11T17:00:00Z',
    durationMinutes: 180,
    venue: 'Studio Kreuzberg, second floor',
    address: 'Ohlauer Straße 43, 10999 Berlin',
    capacity: 45,
    attendeeIds: ['m-sena', 'm-mira', 'm-bea', 'm-camille', 'm-wojciech', 'm-dilnoza', 'm-joonho'],
    waitlistIds: ['m-zainab'],
    attendedIds: [],
    proposalStatus: 'approved',
    proposedById: 'm-sena',
    approvedById: 'm-marguerite',
    recurrence: { rule: 'Second Friday of the month', occurrences: 12 },
    linkedProjectId: 'proj-eval',
    coverGradient: ['#1b2049', '#4f5fef'],
  },
  {
    id: 'evt-breakfast',
    serverId: 'srv-hermes',
    chapterId: 'ch-london',
    title: 'Developer breakfast',
    summary:
      'An hour before work. No talks, no agenda, just people who build with Hermes and eggs. The back room is ours this time.',
    blueprint: 'breakfast',
    hostId: 'm-nnamdi',
    ambassadorIds: ['m-nnamdi', 'm-kwame'],
    startsAt: '2026-09-25T07:30:00Z',
    durationMinutes: 90,
    venue: 'Rochelle Canteen, back room',
    address: 'Arnold Circus, London E2 7ES',
    capacity: 24,
    attendeeIds: ['m-nnamdi', 'm-kwame', 'm-theo', 'm-mira'],
    waitlistIds: [],
    attendedIds: [],
    proposalStatus: 'approved',
    proposedById: 'm-nnamdi',
    approvedById: 'm-priya',
    recurrence: { rule: 'Last Friday of the month', occurrences: 9 },
    coverGradient: ['#2f2326', '#f0a202'],
  },
  {
    id: 'evt-coworking',
    serverId: 'srv-hermes',
    chapterId: 'ch-london',
    title: 'Thursday coworking',
    summary:
      'A quiet table from ten until four. Headphones on by default, lunch together at one. I have asked the venue for the mezzanine so we are out of the way.',
    blueprint: 'coworking',
    hostId: 'm-kwame',
    ambassadorIds: [],
    startsAt: '2026-09-17T09:00:00Z',
    durationMinutes: 360,
    venue: 'Second Home Spitalfields',
    address: '68 Hanbury Street, London E1 5JL',
    capacity: 16,
    attendeeIds: ['m-kwame'],
    waitlistIds: [],
    attendedIds: [],
    proposalStatus: 'awaiting-approval',
    proposedById: 'm-kwame',
    recurrence: { rule: 'Every Thursday', occurrences: 0 },
    coverGradient: ['#0e2b2b', '#12b886'],
  },
  {
    id: 'evt-release-talk',
    serverId: 'srv-hermes',
    title: 'Release walkthrough: what changed in 0.9',
    summary:
      'Priya walks through the schema freezing work and the scheduler changes, then answers whatever comes up. Recorded and posted afterwards.',
    blueprint: 'talk',
    hostId: 'm-priya',
    ambassadorIds: [],
    startsAt: '2026-09-09T16:00:00Z',
    durationMinutes: 60,
    venue: 'Main Stage',
    address: 'Online, in this server',
    capacity: 250,
    attendeeIds: ['m-priya', 'm-marguerite', 'm-theo', 'm-zainab', 'm-kwame', 'm-lucia', 'm-mira', 'm-dilnoza'],
    waitlistIds: [],
    attendedIds: [],
    proposalStatus: 'approved',
    proposedById: 'm-priya',
    approvedById: 'm-marguerite',
    linkedRepositoryId: 'repo-hermes-core',
    coverGradient: ['#3a1620', '#8b5cf6'],
  },
];

export const projects: Project[] = [
  {
    id: 'proj-eval',
    spaceId: 'sp-eval-harness',
    name: 'Reproducible graders',
    summary:
      'Grader results currently vary between runs on the same trace. The goal is a grader whose output depends only on the trace and the case id, so a CI failure means something changed in the run rather than in the weather.',
    status: 'active',
    leadIds: ['m-camille'],
    contributorIds: ['m-aoife', 'm-marguerite', 'm-wojciech', 'm-mira'],
    repositoryIds: ['repo-hermes-eval'],
    milestones: [
      { label: 'Reproduce the variance in a failing test', done: true },
      { label: 'Seed the sampler from the case id', done: true },
      { label: 'Remove wall-clock reads from the graders', done: false },
      { label: 'Run the suite a hundred times in CI and diff', done: false },
      { label: 'Document the determinism contract', done: false },
    ],
    openRoles: ['Someone who enjoys flaky test archaeology', 'A reviewer for the determinism contract'],
    updatedAt: '2026-09-02T22:08:00Z',
  },
];


/* Live data replaces these fixtures at hydrate. The arrays keep their identity
 * so the by-id lookups scattered through the components stay valid. */

export function replaceChapters(next: Chapter[]) {
  chapters.splice(0, chapters.length, ...next);
}

export function replaceEvents(next: CommunityEvent[]) {
  events.splice(0, events.length, ...next);
}

export function replaceProjects(next: Project[]) {
  projects.splice(0, projects.length, ...next);
}

export const eventById = (id: string) => events.find((event) => event.id === id);
export const chapterById = (id: string) => chapters.find((chapter) => chapter.id === id);
