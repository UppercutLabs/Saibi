import { describe, expect, it } from 'vitest';

import { mapRole, type RoleRow } from '../adapters/communityMap';
import { displayRole, effectiveRoleIds, resolvePermissions } from '../state/permissions';
import { serverById } from '../data/servers';
import {
  ALL_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSION_LABELS,
  ROLE_STYLES,
  type PermissionKey,
  type Role,
} from '../types/domain';

const row = (patch: Partial<RoleRow> = {}): RoleRow => ({
  id: 'r1',
  server_id: 's1',
  name: 'Moderator',
  color: '#4f5fef',
  color_secondary: null,
  style: 'flat',
  rank: 1,
  permissions: ['message.send', 'moderate.messages'],
  reputation_threshold: null,
  earned_by: null,
  hoisted: true,
  is_default: false,
  ...patch,
});

describe('permission catalogue', () => {
  it('labels every permission and lists each exactly once across the groups', () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(PERMISSION_LABELS[permission]).toBeTruthy();
    }
    expect(new Set(ALL_PERMISSIONS).size).toBe(ALL_PERMISSIONS.length);
  });

  it('has no permission that belongs to no group, since the editor renders groups only', () => {
    const grouped = new Set(PERMISSION_GROUPS.flatMap((group) => group.permissions));
    expect([...grouped].sort()).toEqual([...ALL_PERMISSIONS].sort());
  });
});

describe('mapRole', () => {
  it('carries colour, second colour and style through from the row', () => {
    const role = mapRole(row({ color_secondary: '#ffb457', style: 'foil' }));
    expect(role.color).toBe('#4f5fef');
    expect(role.colorSecondary).toBe('#ffb457');
    expect(role.style).toBe('foil');
  });

  it('falls back to flat for a style the client does not know', () => {
    expect(mapRole(row({ style: 'lava-lamp' })).style).toBe('flat');
  });

  it('drops permissions the product no longer has, so retired keys grant nothing', () => {
    const role = mapRole(row({ permissions: ['message.send', 'manage.everything'] }));
    expect(role.permissions).toEqual(['message.send']);
  });

  it('reads an absent threshold as undefined rather than null', () => {
    expect(mapRole(row()).reputationThreshold).toBeUndefined();
    expect(mapRole(row({ reputation_threshold: 500 })).reputationThreshold).toBe(500);
  });

  it('recognises every style the editor offers', () => {
    for (const style of ROLE_STYLES) {
      expect(mapRole(row({ style: style.id })).style).toBe(style.id);
    }
  });
});

/**
 * Before there was a roles table, a live server resolved to "owner holds
 * everything, everybody else holds nothing" — a member who signed in could not
 * even post. The default role is what closes that, so it is worth a test.
 */
describe('the default role as the permission floor', () => {
  const server = { ...serverById('srv-hermes'), id: 'srv-live', ownerId: 'owner' };

  const defaultRole: Role = {
    id: 'role-default',
    serverId: 'srv-live',
    name: 'Member',
    color: null,
    style: 'flat',
    rank: 1000,
    hoisted: false,
    isDefault: true,
    permissions: ['message.send', 'message.react', 'live.connect'],
  };

  it('lets an ordinary member post once they hold it', () => {
    const result = resolvePermissions({
      memberId: 'joiner',
      server,
      roles: [defaultRole],
      membership: {
        memberId: 'joiner',
        serverId: 'srv-live',
        roleIds: ['role-default'],
        reputation: 0,
        joinedOn: '2026-09-03',
      },
      reputation: 0,
    });

    expect(result.granted.has('message.send')).toBe(true);
    expect(result.granted.has('manage.roles')).toBe(false);
  });

  it('still grants nothing to a member holding no role at all', () => {
    const result = resolvePermissions({
      memberId: 'joiner',
      server,
      roles: [defaultRole],
      membership: {
        memberId: 'joiner',
        serverId: 'srv-live',
        roleIds: [],
        reputation: 0,
        joinedOn: '2026-09-03',
      },
      reputation: 0,
    });
    expect(result.granted.size).toBe(0);
  });
});

describe('role hierarchy', () => {
  const make = (id: string, rank: number, permissions: PermissionKey[] = []): Role => ({
    id,
    serverId: 's1',
    name: id,
    color: '#fff',
    style: 'flat',
    rank,
    hoisted: false,
    permissions,
  });

  const roles = [make('top', 0, ['manage.roles']), make('mid', 1), make('low', 2)];

  it('unions permissions across every role held', () => {
    const server = { ...serverById('srv-hermes'), id: 's1', ownerId: 'someone-else' };
    const result = resolvePermissions({
      memberId: 'me',
      server,
      roles: [...roles, make('poster', 3, ['message.send'])],
      membership: {
        memberId: 'me',
        serverId: 's1',
        roleIds: ['top', 'poster'],
        reputation: 0,
        joinedOn: '2026-09-03',
      },
      reputation: 0,
    });
    expect(result.granted.has('manage.roles')).toBe(true);
    expect(result.granted.has('message.send')).toBe(true);
  });

  it('shows only the highest-ranked role beside a name, whatever order they were granted in', () => {
    const held = effectiveRoleIds(
      {
        memberId: 'me',
        serverId: 's1',
        roleIds: ['low', 'top', 'mid'],
        reputation: 0,
        joinedOn: '2026-09-03',
      },
      roles,
      0,
    );
    expect(displayRole(held, roles)?.id).toBe('top');
  });
});
