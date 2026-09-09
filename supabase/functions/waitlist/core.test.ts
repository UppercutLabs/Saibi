import { describe, expect, it } from 'vitest';
import { normaliseWaitlistInput, requestFingerprint } from './core.ts';

describe('waitlist input', () => {
  it('normalises a submission and bounds metadata', () => {
    const input = normaliseWaitlistInput({
      email: '  Founder@Example.COM ',
      source: 'hero',
      utmSource: 'x'.repeat(140),
    });
    expect(input.email).toBe('founder@example.com');
    expect(input.source).toBe('hero');
    expect(input.utmSource?.length).toBe(120);
  });

  it('rejects invalid email addresses', () => {
    expect(() => normaliseWaitlistInput({ email: 'not-an-email' })).toThrow();
  });

  it('creates a stable non-reversible request fingerprint', async () => {
    const first = await requestFingerprint('203.0.113.1', 'secret');
    const second = await requestFingerprint('203.0.113.1', 'secret');
    expect(first).toBe(second);
    expect(first).toHaveLength(64);
  });
});
