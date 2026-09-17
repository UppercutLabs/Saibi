import { describe, expect, it } from 'vitest';

import {
  customSpaceBootstrapPrompt,
  customSpaceMcpUrl,
  DEFAULT_CUSTOM_SPACE_MANIFEST,
  normaliseCustomSpaceManifest,
} from '../adapters/customSpaces';

describe('custom spaces', () => {
  it('scopes the MCP endpoint to one server and space', () => {
    expect(customSpaceMcpUrl('https://saibi.pages.dev', 'server-1', 'space-2')).toBe(
      'https://iihhokxuotokipksmqvw.supabase.co/functions/v1/custom-spaces-mcp?server_id=server-1&space_id=space-2',
    );
  });

  it('generates a credential-free, target-specific bootstrap prompt', () => {
    const prompt = customSpaceBootstrapPrompt({
      origin: 'https://saibi.pages.dev',
      serverId: 'server-1',
      serverName: 'Saibi',
      spaceId: 'space-2',
      spaceName: 'component-requests',
      topic: 'Plan UI work.',
      agentInstructions: 'Use one request per record.',
    });

    expect(prompt).toContain('codex mcp add saibi');
    expect(prompt).toContain('server-1');
    expect(prompt).toContain('space-2');
    expect(prompt).toContain('saibi_get_space_context');
    expect(prompt).toContain('saibi_publish_space');
    expect(prompt).toContain('saibi_unpublish_space');
    expect(prompt).toContain('unpublished');
    expect(prompt).toContain('schemaVersion 2');
    expect(prompt).toContain('every interaction in Saibi');
    expect(prompt).toContain('Use one request per record.');
    expect(prompt).not.toContain('Authorization: Bearer');
  });

  it('falls back safely when a manifest is malformed', () => {
    expect(normaliseCustomSpaceManifest({ schemaVersion: 99 })).toEqual(
      DEFAULT_CUSTOM_SPACE_MANIFEST,
    );
  });

  it('keeps a valid sandboxed app manifest intact', () => {
    const manifest = {
      schemaVersion: 2,
      app: {
        kind: 'sandboxed-app',
        bridgeVersion: 1,
        document: '<!doctype html><button>Vote</button>',
        permissions: ['records.read', 'records.write.own', 'not-real'],
      },
      recordTypes: [{
        name: 'vote',
        label: 'Vote',
        fields: [{ name: 'choice', type: 'text', required: true }],
      }],
      capabilities: ['records.read', 'records.write'],
    };

    expect(normaliseCustomSpaceManifest(manifest)).toEqual({
      ...manifest,
      app: { ...manifest.app, permissions: ['records.read', 'records.write.own'] },
    });
  });
});
