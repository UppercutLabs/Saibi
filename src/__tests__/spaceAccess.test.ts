import { describe, expect, it } from 'vitest';

import { accessFor, isRestricted, rolesWithAccess, withAccess } from '../state/spaceAccess';
import { initialState } from '../state/appState';
import { resolvePermissions } from '../state/permissions';
import { visibleSpaces } from '../state/selectors';
import { roles as roleFixtures } from '../data/roles';
import type {
  PermissionKey,
  PermissionOverride,
  Role,
  Server,
  ServerMembership,
  Space,
} from '../types/domain';

const role = (over: Partial<Role> = {}): Role => ({
  id: 'r-member',
  serverId: 'srv',
  name: 'Member',
  color: null,
  rank: 5,
  permissions: ['space.view', 'message.send'] as PermissionKey[],
  hoisted: false,
  ...over,
});

const space = (overrides: PermissionOverride[] = []): Space => ({
  id: 'sp-1',
  serverId: 'srv',
  type: 'chat',
  name: 'general',
  permissionOverrides: overrides,
  unread: { hasUnread: false, mentions: 0, count: 0 },
});

describe('accessFor', () => {
  it('inherits the role’s server permissions when the space says nothing', () => {
    expect(accessFor(space(), role())).toBe('write');
    expect(accessFor(space(), role({ permissions: ['space.view'] }))).toBe('read');
    expect(accessFor(space(), role({ permissions: [] }))).toBe('none');
  });

  it('reads an explicit deny on view as no access', () => {
    const denied = space([{ permission: 'space.view', roleId: 'r-member', effect: 'deny' }]);
    expect(accessFor(denied, role())).toBe('none');
  });

  it('reads view-allowed but send-denied as read only', () => {
    const readonly = space([
      { permission: 'space.view', roleId: 'r-member', effect: 'allow' },
      { permission: 'message.send', roleId: 'r-member', effect: 'deny' },
    ]);
    expect(accessFor(readonly, role())).toBe('read');
  });

  it('applies an everyone deny before a specific role allow', () => {
    const locked = space([{ permission: 'space.view', roleId: null, effect: 'deny' }]);
    expect(accessFor(locked, role())).toBe('none');
    expect(accessFor(space(withAccess(locked, role(), 'read')), role())).toBe('read');
  });

  it('ignores an override aimed at a different role', () => {
    const other = space([{ permission: 'space.view', roleId: 'r-other', effect: 'deny' }]);
    expect(accessFor(other, role())).toBe('write');
  });
});

describe('withAccess', () => {
  it('round-trips through accessFor for all three states', () => {
    for (const access of ['none', 'read', 'write'] as const) {
      const next = space(withAccess(space(), role(), access));
      expect(accessFor(next, role())).toBe(access);
    }
  });

  it('replaces this role’s rules rather than piling them up', () => {
    let current = space();
    for (const access of ['none', 'write', 'read', 'none'] as const) {
      current = space(withAccess(current, role(), access));
    }
    const mine = current.permissionOverrides.filter((o) => o.roleId === 'r-member');
    expect(mine).toHaveLength(1);
    expect(accessFor(current, role())).toBe('none');
  });

  it('leaves other roles and other permissions untouched', () => {
    const start = space([
      { permission: 'space.view', roleId: 'r-other', effect: 'deny' },
      { permission: 'message.pin', roleId: 'r-member', effect: 'allow' },
    ]);
    const next = withAccess(start, role(), 'read');
    expect(next).toContainEqual({ permission: 'space.view', roleId: 'r-other', effect: 'deny' });
    expect(next).toContainEqual({ permission: 'message.pin', roleId: 'r-member', effect: 'allow' });
  });

  /**
   * "Read only" should mean read only tomorrow as well, even if somebody grants
   * the role message.send at server level in the meantime.
   */
  it('is explicit, so it survives the role’s server permissions changing', () => {
    const readonly = space(withAccess(space(), role({ permissions: [] }), 'read'));
    expect(accessFor(readonly, role({ permissions: ['space.view', 'message.send'] }))).toBe('read');
  });
});

describe('isRestricted', () => {
  it('is false for a space nobody has locked down', () => {
    expect(isRestricted(space())).toBe(false);
    expect(
      isRestricted(space([{ permission: 'message.send', roleId: null, effect: 'deny' }])),
    ).toBe(false);
  });

  it('is true once anybody is denied the view', () => {
    expect(isRestricted(space([{ permission: 'space.view', roleId: null, effect: 'deny' }]))).toBe(
      true,
    );
  });
});

describe('rolesWithAccess', () => {
  it('lists only the roles that can still see the space', () => {
    const roles = [role({ id: 'a' }), role({ id: 'b' }), role({ id: 'c' })];
    const locked = space([
      { permission: 'space.view', roleId: 'b', effect: 'deny' },
      { permission: 'space.view', roleId: 'c', effect: 'deny' },
    ]);
    expect(rolesWithAccess(locked, roles).map((r) => r.id)).toEqual(['a']);
  });
});

/**
 * The matrix writes overrides; the resolver reads them. These assert the two
 * agree, because the database enforces the resolver's answer and a disagreement
 * would be either a leak or a control that does nothing.
 */
describe('what the resolver makes of what the matrix writes', () => {
  const server: Server = {
    id: 'srv',
    name: 'Hermes',
    tag: 'HL',
    description: '',
    iconColor: '#000',
    bannerGradient: ['#000', '#111'],
    activeThemeId: 't',
    themeIds: [],
    ownerId: 'owner',
    memberCount: 2,
    onlineCount: 1,
    primaryAction: { label: 'Go', kind: 'space', icon: 'sparkle' },
    terminology: {
      space: 'space',
      spacePlural: 'spaces',
      member: 'member',
      memberPlural: 'members',
      reputation: 'reputation',
    },
    categories: [],
    repositoryIds: [],
  };

  const membership: ServerMembership = {
    memberId: 'm-1',
    serverId: 'srv',
    roleIds: ['r-member'],
    reputation: 0,
    joinedOn: '2026-01-01',
  };

  const resolve = (s: Space, roles: Role[], memberId = 'm-1') =>
    resolvePermissions({ memberId, server, space: s, roles, membership, reputation: 0 });

  it('hides a space the matrix set to no access', () => {
    const roles = [role()];
    const locked = space(withAccess(space(), roles[0], 'none'));
    expect(resolve(locked, roles).granted.has('space.view')).toBe(false);
  });

  it('shows but locks a space the matrix set to read only', () => {
    const roles = [role()];
    const readonly = space(withAccess(space(), roles[0], 'read'));
    const result = resolve(readonly, roles);
    expect(result.granted.has('space.view')).toBe(true);
    expect(result.granted.has('message.send')).toBe(false);
  });

  /**
   * A member holds several roles at once. The highest-ranked one decides, which
   * is what the matrix warns about underneath it.
   */
  it('lets a higher role win over a lower one’s denial', () => {
    const member = role({ id: 'r-member', rank: 5 });
    const staff = role({ id: 'r-staff', rank: 1 });
    const roles = [member, staff];

    let s = space(withAccess(space(), member, 'none'));
    s = space(withAccess(s, staff, 'write'));

    const bothRoles = { ...membership, roleIds: ['r-member', 'r-staff'] };
    const result = resolvePermissions({
      memberId: 'm-1',
      server,
      space: s,
      roles,
      membership: bothRoles,
      reputation: 0,
    });
    expect(result.granted.has('space.view')).toBe(true);
  });

  /** Nobody can lock the owner out of their own server. */
  it('never hides a space from the owner', () => {
    const roles = [role()];
    const locked = space([{ permission: 'space.view', roleId: null, effect: 'deny' }]);
    expect(resolve(locked, roles, 'owner').granted.has('space.view')).toBe(true);
  });
});

/**
 * The bug this guards against did not look like a permission bug from the
 * inside. `space.view` became the permission that decides whether a space
 * exists for you, and every role that existed at the time was granted it — but
 * the role minted for each *new* server was not. The owner saw a complete
 * server and everybody else saw an empty one, which is the hardest kind of
 * fault to be told about.
 */
describe('an ordinary member', () => {
  it('can see the spaces of a server they have just joined', () => {
    const visible = visibleSpaces(initialState, 'srv-hermes');
    expect(visible.length).toBeGreaterThan(0);
  });

  it('holds space.view on the role every member is given', () => {
    // Whatever else a default role grants, without this one it grants nothing
    // anybody can find.
    const defaults = roleFixtures.filter((r) => r.isDefault);
    expect(defaults.length).toBeGreaterThan(0);
    for (const role of defaults) {
      expect(role.permissions).toContain('space.view');
    }
  });
});
