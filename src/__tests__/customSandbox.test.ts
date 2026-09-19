import { describe, expect, it } from 'vitest';
import { CUSTOM_APP_CSP, sandboxDocument } from '../lib/custom-sandbox';

describe('custom app document boundary', () => {
  for (const markup of [
    '<!-- <head> --><html><head><title>App</title></head><body>Works</body></html>',
    '<script>window.example = true</script><p>Works</p>',
    '<html><head><meta http-equiv="refresh" content="0;url=https://example.com"><base href="https://example.com"></head><body>Works</body></html>',
    '<html><head><meta http-equiv="Content-Security-Policy" content="default-src *"></head><body>Works</body></html>',
  ]) {
    it(`puts the host policy first for ${markup.slice(0, 35)}`, () => {
      const result = new DOMParser().parseFromString(sandboxDocument(markup), 'text/html');
      expect(result.head.firstElementChild?.getAttribute('content')).toBe(CUSTOM_APP_CSP);
      expect(result.querySelectorAll('meta[http-equiv]')).toHaveLength(1);
      expect(result.querySelector('base')).toBeNull();
      expect(result.body.textContent).toContain('Works');
    });
  }
  it('does not grant outbound image, font or media traffic by default', () => {
    expect(CUSTOM_APP_CSP).not.toContain('https:');
    expect(CUSTOM_APP_CSP).toContain("connect-src 'none'");
  });
});
