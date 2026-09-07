import { describe, expect, it } from 'vitest';
import { fencedSnippet, githubLinks } from '../lib/smartShare';

describe('smart sharing', () => {
  it('preserves indentation and source text when converting a fenced snippet', () => {
    expect(fencedSnippet('```ts\nconst answer = {\n  value: 42\n};\n```')).toEqual({ filename: 'snippet.ts', language: 'typescript', code: 'const answer = {\n  value: 42\n};', startLine: 1 });
  });
  it('does not discard prose surrounding code or convert unfinished fences', () => {
    expect(fencedSnippet('Here is why:\n```ts\nconst n = 1;\n```')).toBeUndefined();
    expect(fencedSnippet('```ts\nconst n = 1;')).toBeUndefined();
    expect(fencedSnippet('```\n\n```')).toBeUndefined();
  });
  it('deduplicates GitHub links and rejects lookalike domains', () => {
    expect(githubLinks('See https://github.com/team/product/pull/12. And https://github.com/team/product/pull/12 https://github.com.evil.test/team/product')).toEqual(['https://github.com/team/product/pull/12']);
  });
});
