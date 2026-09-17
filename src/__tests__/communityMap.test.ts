import { describe, expect, it } from 'vitest';

import {
  defaultSpaceId,
  initialsFrom,
  mapMember,
  mapMessage,
  mapServer,
  mapSpace,
} from '../adapters/communityMap';

describe('community mappers', () => {
  it('builds initials from one or two names', () => {
    expect(initialsFrom('Ted Builds')).toBe('TB');
    expect(initialsFrom('Priya')).toBe('PR');
    expect(initialsFrom('  ')).toBe('??');
  });

  it('maps a profile onto the member the UI already renders', () => {
    const member = mapMember(
      {
        id: '53369643-881c-4752-a33d-c161add7ada6',
        handle: 'UppercutLabs',
        display_name: 'Ted Builds',
        avatar_url: null,
        bio: null,
        created_at: '2026-09-03T12:00:00Z',
      },
      ['srv-saibi'],
    );
    expect(member.handle).toBe('UppercutLabs');
    expect(member.initials).toBe('TB');
    expect(member.visibleServerIds).toEqual(['srv-saibi']);
  });

  it('keeps space overrides and groups spaces under their category', () => {
    const space = mapSpace({
      id: 'sp-welcome',
      server_id: 'srv-saibi',
      category_id: 'cat-start',
      type: 'chat',
      name: 'welcome',
      topic: 'Read this first.',
      position: 0,
      permission_overrides: [{ permission: 'message.send', roleId: null, effect: 'deny' }],
    });
    expect(space.permissionOverrides[0]?.effect).toBe('deny');

    const server = mapServer(
      {
        id: 'srv-saibi',
        name: 'Saibi',
        tag: 'SB',
        description: 'The real server',
        icon_color: '#ef143e',
        owner_id: 'owner-1',
        active_theme_id: 'theme-ember',
        terminology: {
          space: 'space',
          spacePlural: 'spaces',
          member: 'member',
          memberPlural: 'members',
          reputation: 'reputation',
        },
      },
      [{ id: 'cat-start', server_id: 'srv-saibi', name: 'Start here', position: 0 }],
      [
        {
          id: 'sp-welcome',
          server_id: 'srv-saibi',
          category_id: 'cat-start',
          type: 'chat',
          name: 'welcome',
          topic: '',
          position: 0,
          permission_overrides: [],
        },
        {
          id: 'sp-general',
          server_id: 'srv-saibi',
          category_id: 'cat-start',
          type: 'chat',
          name: 'general',
          topic: '',
          position: 1,
          permission_overrides: [],
        },
      ],
      1,
    );
    expect(server.categories[0]?.spaceIds).toEqual(['sp-welcome', 'sp-general']);
    expect(server.primaryAction.targetId).toBe('sp-general');
  });

  it('maps a persisted message and prefers #general as the default space', () => {
    const message = mapMessage({
      id: 'msg-1',
      space_id: 'sp-general',
      author_id: 'owner-1',
      body: 'This is the real Saibi server.',
      reply_to_id: null,
      sent_at: '2026-09-03T12:00:00Z',
      edited_at: null,
    });
    expect(message.spaceId).toBe('sp-general');
    expect(message.reactions).toEqual([]);

    expect(
      defaultSpaceId([
        { id: 'sp-welcome', serverId: 's', type: 'chat', name: 'welcome', permissionOverrides: [], unread: { hasUnread: false, mentions: 0, count: 0 } },
        { id: 'sp-general', serverId: 's', type: 'chat', name: 'general', permissionOverrides: [], unread: { hasUnread: false, mentions: 0, count: 0 } },
      ]),
    ).toBe('sp-general');
  });

  it('maps structured code snippets and ignores malformed attachment JSON', () => {
    const base = {
      id: 'msg-code',
      space_id: 'sp-general',
      author_id: 'owner-1',
      body: '',
      reply_to_id: null,
      sent_at: '2026-09-03T12:00:00Z',
      edited_at: null,
    };
    const snippet = mapMessage({
      ...base,
      code: {
        filename: 'server.ts',
        language: 'typescript',
        code: 'export const ready = true;',
        startLine: 42,
      },
    });

    expect(snippet.code).toEqual({
      filename: 'server.ts',
      language: 'typescript',
      code: 'export const ready = true;',
      startLine: 42,
      repositoryId: undefined,
      path: undefined,
    });
    expect(mapMessage({ ...base, code: { language: 'typescript' } }).code).toBeUndefined();
  });

  it('keeps custom spaces as custom instead of falling back to chat', () => {
    expect(
      mapSpace({
        id: 'sp-custom',
        server_id: 'srv-saibi',
        category_id: null,
        type: 'custom',
        name: 'requests',
        topic: '',
        position: 4,
        permission_overrides: [],
      }).type,
    ).toBe('custom');
  });
});
