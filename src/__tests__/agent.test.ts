import { describe, expect, it } from 'vitest';

import {
  defaultServerAgent,
  mapServerAgent,
  SIB_AVATAR_URL,
  type ServerAgentRow,
} from '../adapters/agent';
import { DEFAULT_SYSTEM_PROMPT, fillPrompt } from '../adapters/agentPrompt';
import { initialState, reducer, type AppState } from '../state/appState';
import { ALL_PERMISSIONS, PERMISSION_LABELS, type PermissionKey } from '../types/domain';

const row = (over: Partial<ServerAgentRow> = {}): ServerAgentRow => ({
  server_id: 'srv-1',
  enabled: true,
  name: 'Hermes Support',
  handle: 'hermes',
  system_prompt: 'You are {agent} for {server}.',
  answer_mode: 'on-request',
  confidence_floor: 'medium',
  hourly_limit: 60,
  updated_at: '2026-09-04T09:00:00.000Z',
  ...over,
});

describe('mapServerAgent', () => {
  it('reads a configured agent', () => {
    expect(mapServerAgent(row())).toEqual({
      serverId: 'srv-1',
      enabled: true,
      name: 'Sib',
      handle: 'sib',
      systemPrompt: 'You are {agent} for {server}.',
      answerMode: 'on-request',
      confidenceFloor: 'medium',
      hourlyLimit: 60,
      updatedAt: '2026-09-04T09:00:00.000Z',
      avatarUrl: SIB_AVATAR_URL,
    });
  });

  it('always surfaces as Sib, ignoring stored custom identity', () => {
    expect(mapServerAgent(row({ name: '' })).name).toBe('Sib');
    expect(mapServerAgent(row({ handle: null })).handle).toBe('sib');
    expect(mapServerAgent(row({ name: 'Custom', handle: 'bot', avatar_url: 'https://x' })).name).toBe(
      'Sib',
    );
    expect(mapServerAgent(row({ name: 'Custom', handle: 'bot', avatar_url: 'https://x' })).handle).toBe(
      'sib',
    );
    expect(
      mapServerAgent(row({ name: 'Custom', handle: 'bot', avatar_url: 'https://x' })).avatarUrl,
    ).toBe(SIB_AVATAR_URL);
  });

  it('falls back to the default prompt rather than to an empty one', () => {
    expect(mapServerAgent(row({ system_prompt: null })).systemPrompt).toBe(DEFAULT_SYSTEM_PROMPT);
  });

  /** An unknown value must not read as "answer freely". */
  it('falls back to the middle floor for an unrecognised one', () => {
    expect(mapServerAgent(row({ confidence_floor: 'certain' })).confidenceFloor).toBe('medium');
  });

  it('treats any answer mode that is not automatic as on-request', () => {
    expect(mapServerAgent(row({ answer_mode: 'whenever' })).answerMode).toBe('on-request');
    expect(mapServerAgent(row({ answer_mode: 'automatic' })).answerMode).toBe('automatic');
  });

  it('uses the same platform avatar before a server has configured Sib', () => {
    expect(defaultServerAgent('srv-new').avatarUrl).toBe(SIB_AVATAR_URL);
  });
});

describe('agents in app state', () => {
  const base: AppState = { ...initialState };

  it('keys agents by server, so two servers cannot share one', () => {
    const withA = reducer(base, {
      type: 'set-server-agent',
      agent: mapServerAgent(row({ server_id: 'srv-a' })),
    });
    const withBoth = reducer(withA, {
      type: 'set-server-agent',
      agent: mapServerAgent(row({ server_id: 'srv-b' })),
    });

    expect(withBoth.agents['srv-a'].serverId).toBe('srv-a');
    expect(withBoth.agents['srv-b'].serverId).toBe('srv-b');
    expect(withBoth.agents['srv-a'].name).toBe('Sib');
    expect(withBoth.agents['srv-b'].name).toBe('Sib');
  });

  it('replaces one server’s agent without touching another’s', () => {
    const seeded = reducer(
      reducer(base, {
        type: 'set-server-agent',
        agent: mapServerAgent(row({ server_id: 'srv-a' })),
      }),
      { type: 'set-server-agent', agent: mapServerAgent(row({ server_id: 'srv-b' })) },
    );
    const updated = reducer(seeded, {
      type: 'set-server-agent',
      agent: mapServerAgent(row({ server_id: 'srv-a', enabled: false })),
    });

    expect(updated.agents['srv-a']).toMatchObject({ name: 'Sib', enabled: false });
    expect(updated.agents['srv-b']).toMatchObject({ name: 'Sib', enabled: true });
  });
});

describe('the agent permissions', () => {
  const keys: PermissionKey[] = ['manage.agent', 'agent.ask'];

  it('are in a group, so the roles editor can actually grant them', () => {
    for (const key of keys) expect(ALL_PERMISSIONS).toContain(key);
  });

  it('are labelled, so nothing renders as a bare key', () => {
    for (const key of keys) expect(PERMISSION_LABELS[key]).toBeTruthy();
  });

  it('every permission in a group has a label', () => {
    for (const key of ALL_PERMISSIONS) expect(PERMISSION_LABELS[key]).toBeTruthy();
  });
});

describe('fillPrompt', () => {
  it('substitutes the agent and server placeholders, every occurrence', () => {
    expect(
      fillPrompt('You are {agent} for {server}. Sign off as {agent}.', {
        agent: 'Saib',
        server: 'Hermes Labs',
      }),
    ).toBe('You are Saib for Hermes Labs. Sign off as Saib.');
  });

  it('leaves a prompt with no placeholders alone', () => {
    expect(fillPrompt('Just be helpful.', { agent: 'A', server: 'B' })).toBe('Just be helpful.');
  });

  it('ships a default that names both placeholders, so the fields are discoverable', () => {
    expect(DEFAULT_SYSTEM_PROMPT).toContain('{agent}');
    expect(DEFAULT_SYSTEM_PROMPT).toContain('{server}');
  });
});
