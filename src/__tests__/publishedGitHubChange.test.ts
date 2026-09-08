import { expect, it } from 'vitest';
import { publishedGitHubChanges } from '../lib/publishedGitHubChange';
it('publishes only reviewed card fields, never source or raw bodies', () => {
  const card = { url: 'https://github.com/UppercutLabs/saibi/pull/1', title: '  Faster onboarding  ', kind: 'pull request', private: true, body: 'private implementation', files: ['secret'] };
  expect(publishedGitHubChanges([card])).toEqual([{ url: card.url, title: 'Faster onboarding', kind: card.kind, private: true }]);
  expect(publishedGitHubChanges(Array(11).fill(card))).toHaveLength(10);
});
it('tolerates malformed stored cards and rejects unsafe links', () => {
  expect(publishedGitHubChanges({})).toEqual([]);
  expect(publishedGitHubChanges([null, { url: 'javascript:alert(1)', title: 'x', kind: 'commit' }, { url: 'https://evil.test/a/b', title: 'x', kind: 'release' }])).toEqual([]);
});
