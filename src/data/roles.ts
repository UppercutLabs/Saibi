import type { Role, ServerMembership, ReputationEvent } from '../types/domain';

/**
 * Roles are owner-defined and strictly ordered. `rank` 0 sits at the top of the
 * hierarchy, and only the highest-ranked role a member holds appears beside
 * their name. Roles carry permissions. Reputation does not, except where a role
 * declares a `reputationThreshold`, which is the one bridge between the two.
 */
export const roles: Role[] = [
  {
    id: 'role-founder',
    serverId: 'srv-hermes',
    name: 'Founder',
    color: '#ef143e',
    colorSecondary: '#ffb457',
    style: 'foil',
    rank: 0,
    hoisted: true,
    permissions: [
      'space.view',
      'manage.server',
      'manage.spaces',
      'manage.roles',
      'manage.theme',
      'manage.cosmetics',
      'moderate.messages',
      'moderate.members',
      'knowledge.promote',
      'solution.markAny',
      'events.approve',
      'events.propose',
      'live.openRoom',
      'message.send',
      'message.pin',
    ],
  },
  {
    id: 'role-maintainer',
    serverId: 'srv-hermes',
    name: 'Core Maintainer',
    color: '#4f5fef',
    colorSecondary: '#8be9fd',
    style: 'chrome',
    rank: 1,
    hoisted: true,
    earnedBy: 'Invited by the founder after sustained work on the runtime.',
    permissions: [
      'space.view',
      'manage.spaces',
      'manage.theme',
      'moderate.messages',
      'moderate.members',
      'knowledge.promote',
      'solution.markAny',
      'events.approve',
      'events.propose',
      'live.openRoom',
      'message.send',
      'message.pin',
    ],
  },
  {
    id: 'role-ambassador',
    serverId: 'srv-hermes',
    name: 'Ambassador',
    color: '#f0a202',
    style: 'iridescent',
    rank: 2,
    hoisted: true,
    earnedBy: 'Runs a local chapter. Verified and briefed by the server team.',
    permissions: ['space.view', 'events.approve', 'events.propose', 'live.openRoom', 'message.send', 'message.pin'],
  },
  {
    id: 'role-helper',
    serverId: 'srv-hermes',
    name: 'Trusted Helper',
    color: '#12b886',
    colorSecondary: '#a5f3d0',
    style: 'gradient',
    rank: 3,
    hoisted: true,
    reputationThreshold: 750,
    earnedBy: 'Granted automatically at 750 reputation.',
    permissions: ['space.view', 'solution.markAny', 'message.pin', 'events.propose', 'message.send'],
  },
  {
    id: 'role-contributor',
    serverId: 'srv-hermes',
    name: 'Contributor',
    color: '#8b5cf6',
    rank: 4,
    hoisted: false,
    reputationThreshold: 250,
    earnedBy: 'Granted automatically at 250 reputation.',
    permissions: ['space.view', 'events.propose', 'message.send'],
  },
  {
    id: 'role-member',
    serverId: 'srv-hermes',
    name: 'Member',
    color: null,
    style: 'flat',
    rank: 9,
    hoisted: false,
    isDefault: true,
    earnedBy: 'Everyone who joins the server.',
    permissions: ['space.view', 'message.send', 'message.react', 'live.connect', 'live.speak'],
  },

  /* Halyard runs a deliberately flatter hierarchy, to show that role sets are
   * per-server rather than a platform-wide ladder. */
  {
    id: 'role-hal-owner',
    serverId: 'srv-halyard',
    name: 'Maintainer',
    color: '#4fd6c9',
    colorSecondary: '#c084fc',
    style: 'holographic',
    rank: 0,
    hoisted: true,
    permissions: [
      'space.view',
      'manage.server',
      'manage.spaces',
      'manage.roles',
      'manage.theme',
      'moderate.messages',
      'moderate.members',
      'knowledge.promote',
      'solution.markAny',
      'events.approve',
      'events.propose',
      'live.openRoom',
      'message.send',
      'message.pin',
    ],
  },
  {
    id: 'role-hal-member',
    serverId: 'srv-halyard',
    name: 'Member',
    color: null,
    style: 'flat',
    rank: 9,
    hoisted: false,
    isDefault: true,
    permissions: ['space.view', 'message.send', 'events.propose', 'message.react'],
  },
];

export const memberships: ServerMembership[] = [
  { memberId: 'm-marguerite', serverId: 'srv-hermes', roleIds: ['role-founder'], reputation: 4820, joinedOn: '2024-02-11' },
  { memberId: 'm-priya', serverId: 'srv-hermes', roleIds: ['role-maintainer', 'role-helper'], reputation: 3145, joinedOn: '2024-03-04' },
  { memberId: 'm-ilya', serverId: 'srv-hermes', roleIds: ['role-maintainer'], reputation: 2610, joinedOn: '2024-05-22' },
  { memberId: 'm-tobias', serverId: 'srv-hermes', roleIds: ['role-maintainer'], reputation: 1988, joinedOn: '2024-06-09' },
  { memberId: 'm-nnamdi', serverId: 'srv-hermes', roleIds: ['role-ambassador', 'role-contributor'], reputation: 1204, joinedOn: '2024-09-15' },
  { memberId: 'm-sena', serverId: 'srv-hermes', roleIds: ['role-ambassador'], reputation: 962, joinedOn: '2024-11-02' },
  { memberId: 'm-hana', serverId: 'srv-hermes', roleIds: ['role-helper'], reputation: 1876, joinedOn: '2025-01-19' },
  // Deliberately just below the 750 Trusted Helper threshold, so awarding
  // reputation in the help forum visibly unlocks the role.
  { memberId: 'm-rafael', serverId: 'srv-hermes', roleIds: ['role-contributor'], reputation: 726, joinedOn: '2025-02-26' },
  { memberId: 'm-aoife', serverId: 'srv-hermes', roleIds: ['role-contributor'], reputation: 604, joinedOn: '2025-04-07' },
  { memberId: 'm-wojciech', serverId: 'srv-hermes', roleIds: ['role-contributor'], reputation: 512, joinedOn: '2025-05-30' },
  { memberId: 'm-camille', serverId: 'srv-hermes', roleIds: ['role-contributor'], reputation: 388, joinedOn: '2025-06-14' },
  { memberId: 'm-bea', serverId: 'srv-hermes', roleIds: ['role-contributor'], reputation: 271, joinedOn: '2025-07-01' },
  { memberId: 'm-kwame', serverId: 'srv-hermes', roleIds: ['role-member'], reputation: 186, joinedOn: '2025-08-21' },
  { memberId: 'm-mira', serverId: 'srv-hermes', roleIds: ['role-member'], reputation: 143, joinedOn: '2025-10-03' },
  { memberId: 'm-joonho', serverId: 'srv-hermes', roleIds: ['role-member'], reputation: 219, joinedOn: '2025-11-11' },
  { memberId: 'm-lucia', serverId: 'srv-hermes', roleIds: ['role-member'], reputation: 97, joinedOn: '2026-01-16' },
  { memberId: 'm-dilnoza', serverId: 'srv-hermes', roleIds: ['role-member'], reputation: 54, joinedOn: '2026-03-22' },
  { memberId: 'm-theo', serverId: 'srv-hermes', roleIds: ['role-member'], reputation: 31, joinedOn: '2026-05-09' },
  { memberId: 'm-zainab', serverId: 'srv-hermes', roleIds: ['role-member'], reputation: 12, joinedOn: '2026-07-28' },
  { memberId: 'm-elias', serverId: 'srv-hermes', roleIds: ['role-member'], reputation: 402, joinedOn: '2025-09-02' },

  /* The same people, different servers, different scores. Priya is a
   * maintainer with 3145 here and an ordinary member with 128 next door. */
  { memberId: 'm-elias', serverId: 'srv-halyard', roleIds: ['role-hal-owner'], reputation: 5230, joinedOn: '2024-04-18' },
  { memberId: 'm-priya', serverId: 'srv-halyard', roleIds: ['role-hal-member'], reputation: 128, joinedOn: '2025-01-08' },
  { memberId: 'm-wojciech', serverId: 'srv-halyard', roleIds: ['role-hal-member'], reputation: 977, joinedOn: '2024-08-14' },
  { memberId: 'm-priya', serverId: 'srv-bramble', roleIds: [], reputation: 46, joinedOn: '2026-02-01' },
  { memberId: 'm-priya', serverId: 'srv-tessel', roleIds: [], reputation: 8, joinedOn: '2026-06-19' },
];

/**
 * The reputation ledger. Every award has a reason, which is what lets the
 * profile explain a score instead of just printing it. Scores can fall, but
 * there is no public downvote anywhere in the interface.
 */
export function replaceMemberships(next: ServerMembership[]) {
  memberships.splice(0, memberships.length, ...next);
}

/**
 * Live roles replace the fixtures wholesale after hydrate. The array identity is
 * kept so every module that imported it keeps reading the current set; the
 * `revise` action is what tells React the contents moved.
 */
export function replaceRoles(next: Role[]) {
  roles.splice(0, roles.length, ...next);
}

export function upsertRole(role: Role) {
  const index = roles.findIndex((r) => r.id === role.id);
  if (index === -1) roles.push(role);
  else roles[index] = role;
}

export function removeRole(roleId: string) {
  const index = roles.findIndex((r) => r.id === roleId);
  if (index !== -1) roles.splice(index, 1);
}

/** Grant or revoke locally so the member list follows the write immediately. */
export function setMemberRoleIds(memberId: string, serverId: string, roleIds: string[]) {
  const index = memberships.findIndex((m) => m.memberId === memberId && m.serverId === serverId);
  if (index === -1) return;
  memberships[index] = { ...memberships[index], roleIds };
}

export const reputationLedger: ReputationEvent[] = [
  { id: 'rep-1', serverId: 'srv-hermes', memberId: 'm-hana', amount: 45, reason: 'agent-corrected', detail: 'Corrected the streaming backpressure suggestion', at: '2026-09-02T09:12:00Z' },
  { id: 'rep-2', serverId: 'srv-hermes', memberId: 'm-rafael', amount: 30, reason: 'solution-split', detail: 'Shared fix on "Worker pool deadlocks under load"', at: '2026-09-01T16:40:00Z' },
  { id: 'rep-3', serverId: 'srv-hermes', memberId: 'm-priya', amount: 60, reason: 'solution-accepted', detail: 'Accepted fix on "Tool call schema drifts after retry"', at: '2026-08-31T11:05:00Z' },
  { id: 'rep-4', serverId: 'srv-hermes', memberId: 'm-nnamdi', amount: 75, reason: 'event-hosted', detail: 'Hosted the London developer breakfast', at: '2026-08-29T08:30:00Z' },
  { id: 'rep-5', serverId: 'srv-hermes', memberId: 'm-hana', amount: 40, reason: 'knowledge-promoted', detail: 'Answer promoted to "Handling partial tool output"', at: '2026-08-28T14:22:00Z' },
  { id: 'rep-6', serverId: 'srv-hermes', memberId: 'm-camille', amount: 25, reason: 'review-completed', detail: 'Reviewed the eval harness RFC', at: '2026-08-27T10:00:00Z' },
];
