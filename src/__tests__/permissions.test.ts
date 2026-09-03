import { describe, expect, it } from 'vitest';

import { roles as allRoles, memberships } from '../data/roles';
import { serverById, spaceById } from '../data/servers';
import {
  displayRole,
  effectiveRoleIds,
  hoistedRole,
  nextRoleUnlock,
  resolvePermissions,
} from '../state/permissions';

const hermes = serverById('srv-hermes');
const hermesRoles = allRoles.filter((r) => r.serverId === 'srv-hermes');
const membership = (memberId: string, serverId = 'srv-hermes') =>
  memberships.find((m) => m.memberId === memberId && m.serverId === serverId);

const general = spaceById('sp-general');
const welcome = spaceById('sp-welcome');
const pairing = spaceById('sp-pairing');

describe('effectiveRoleIds', () => {
  it('grants a threshold role once reputation reaches it, without it being stored', () => {
    const zainab = membership('m-zainab');
    expect(zainab?.roleIds).toEqual(['role-member']);

    expect(effectiveRoleIds(zainab, hermesRoles, 12)).toEqual(['role-member']);
    expect(effectiveRoleIds(zainab, hermesRoles, 300)).toContain('role-contributor');
    expect(effectiveRoleIds(zainab, hermesRoles, 800)).toContain('role-helper');
  });

  it('does not remove explicitly granted roles when reputation is low', () => {
    const granted = effectiveRoleIds(membership('m-sena'), hermesRoles, 0);
    expect(granted).toContain('role-ambassador');
  });

  it('returns nothing for someone who is not a member', () => {
    expect(effectiveRoleIds(undefined, hermesRoles, 9999)).toEqual([]);
  });
});

describe('displayRole', () => {
  it('picks the single highest-ranked role, which is all that shows beside a name', () => {
    const held = effectiveRoleIds(membership('m-priya'), hermesRoles, 3145);
    expect(held).toContain('role-maintainer');
    expect(held).toContain('role-helper');
    expect(displayRole(held, hermesRoles)?.name).toBe('Core Maintainer');
  });

  it('groups a member under their highest hoisted role only', () => {
    // Contributor is not hoisted, so a contributor groups with plain members.
    const held = effectiveRoleIds(membership('m-camille'), hermesRoles, 388);
    expect(displayRole(held, hermesRoles)?.name).toBe('Contributor');
    expect(hoistedRole(held, hermesRoles)).toBeUndefined();
  });
});

describe('resolvePermissions', () => {
  it('inherits from the server when a space declares no overrides', () => {
    const ctx = {
      memberId: 'm-kwame',
      server: hermes,
      roles: hermesRoles,
      membership: membership('m-kwame'),
      reputation: 186,
    };
    const withoutSpace = resolvePermissions(ctx);
    const withSpace = resolvePermissions({ ...ctx, space: general });

    expect([...withSpace.granted].sort()).toEqual([...withoutSpace.granted].sort());
    expect(withSpace.overridden).toEqual([]);
  });

  it('applies a space-level deny for everyone', () => {
    const result = resolvePermissions({
      memberId: 'm-kwame',
      server: hermes,
      space: welcome,
      roles: hermesRoles,
      membership: membership('m-kwame'),
      reputation: 186,
    });
    expect(result.granted.has('message.send')).toBe(false);
    expect(result.overridden).toContain('message.send');
  });

  it('lets a higher role win over the everyone-level deny', () => {
    const result = resolvePermissions({
      memberId: 'm-priya',
      server: hermes,
      space: welcome,
      roles: hermesRoles,
      membership: membership('m-priya'),
      reputation: 3145,
    });
    expect(result.granted.has('message.send')).toBe(true);
  });

  it('applies a space-level allow that widens the server default', () => {
    // Contributors cannot open rooms at server level, but the pairing room
    // grants it. That is the "override the inherited default" case.
    const server = resolvePermissions({
      memberId: 'm-camille',
      server: hermes,
      roles: hermesRoles,
      membership: membership('m-camille'),
      reputation: 388,
    });
    expect(server.granted.has('live.openRoom')).toBe(false);

    const space = resolvePermissions({
      memberId: 'm-camille',
      server: hermes,
      space: pairing,
      roles: hermesRoles,
      membership: membership('m-camille'),
      reputation: 388,
    });
    expect(space.granted.has('live.openRoom')).toBe(true);
    expect(space.overridden).toContain('live.openRoom');
  });

  it('gives the owner every permission and ignores space overrides for them', () => {
    const result = resolvePermissions({
      memberId: hermes.ownerId,
      server: hermes,
      space: welcome,
      roles: hermesRoles,
      membership: membership(hermes.ownerId),
      reputation: 4820,
    });
    expect(result.granted.has('manage.server')).toBe(true);
    expect(result.granted.has('message.send')).toBe(true);
  });

  it('still lets an owner post when the server has no roles defined', () => {
    const result = resolvePermissions({
      memberId: 'owner-live',
      server: { ...hermes, id: 'srv-live', ownerId: 'owner-live' },
      space: welcome,
      roles: [],
      membership: { memberId: 'owner-live', serverId: 'srv-live', roleIds: [], reputation: 0, joinedOn: '2026-09-03' },
      reputation: 0,
    });
    expect(result.granted.has('message.send')).toBe(true);
    expect(result.granted.has('manage.server')).toBe(true);
  });

  it('grants nothing to someone with no membership', () => {
    const result = resolvePermissions({
      memberId: 'm-nobody',
      server: hermes,
      space: general,
      roles: hermesRoles,
      membership: undefined,
      reputation: 0,
    });
    expect(result.granted.size).toBe(0);
  });
});

describe('nextRoleUnlock', () => {
  it('reports the nearest reputation threshold and the gap to it', () => {
    const unlock = nextRoleUnlock(hermesRoles, 'srv-hermes', 726);
    expect(unlock?.role.name).toBe('Trusted Helper');
    expect(unlock?.remaining).toBe(24);
  });

  it('returns nothing once every threshold has been passed', () => {
    expect(nextRoleUnlock(hermesRoles, 'srv-hermes', 5000)).toBeUndefined();
  });

  it('is scoped to one server, since reputation never crosses servers', () => {
    expect(nextRoleUnlock(hermesRoles, 'srv-halyard', 0)).toBeUndefined();
  });
});
