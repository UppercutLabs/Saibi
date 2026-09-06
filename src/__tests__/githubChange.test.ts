import { describe, expect, it } from 'vitest';

import { parseGitHubChangeUrl } from '../lib/githubChange';

describe('GitHub change links', () => {
  it('recognises product work people commonly share', () => {
    expect(parseGitHubChangeUrl('https://github.com/saibi-app/saibi/commit/abcdef123456')).toMatchObject({ kind: 'commit', ref: 'abcdef1' });
    expect(parseGitHubChangeUrl('https://github.com/saibi-app/saibi/pull/42')).toMatchObject({ kind: 'pull request', ref: '#42' });
    expect(parseGitHubChangeUrl('https://github.com/saibi-app/saibi/releases/tag/v1.4.0')).toMatchObject({ kind: 'release', ref: 'v1.4.0' });
  });

  it('rejects lookalike hosts', () => {
    expect(parseGitHubChangeUrl('https://github.example.com/saibi/app/commit/abc')).toBeNull();
  });
});
