// @vitest-environment node
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { positiveId, repositoryPath, safeGitHubPath, verifySignature } from './core';

describe('GitHub trust boundaries', () => {
  it('accepts only positive safe identifiers', () => {
    expect(positiveId('123')).toBe(123);
    for (const value of [true, null, {}, 0, -1, 1.2, '1e4', Number.MAX_SAFE_INTEGER + 1]) expect(() => positiveId(value)).toThrow();
  });
  it('keeps authenticated requests on GitHub API paths', () => {
    expect(repositoryPath('UppercutLabs', 'saibi')).toBe('/repos/UppercutLabs/saibi');
    for (const path of ['https://evil.test', '//evil.test', '/repos/../secrets', '/\\evil.test']) expect(() => safeGitHubPath(path)).toThrow();
    expect(() => repositoryPath('owner/other', 'repo')).toThrow();
  });
  it('rejects forged and modified webhook payloads', async () => {
    const body = '{"action":"deleted"}';
    const signature = `sha256=${createHmac('sha256', 'test-secret').update(body).digest('hex')}`;
    expect(await verifySignature(body, signature, 'test-secret')).toBe(true);
    expect(await verifySignature(body + ' ', signature, 'test-secret')).toBe(false);
    expect(await verifySignature(body, signature, 'wrong-secret')).toBe(false);
    expect(await verifySignature(body, null, 'test-secret')).toBe(false);
  });
});
