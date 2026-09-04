import { describe, expect, it } from 'vitest';

import { languageColor, parseRepoRef, repoToRow } from '../adapters/github';

describe('parseRepoRef', () => {
  it('accepts a bare owner/name', () => {
    expect(parseRepoRef('anthropics/claude-code')).toEqual({
      owner: 'anthropics',
      name: 'claude-code',
    });
  });

  it('accepts a browser URL, with or without a trailing path', () => {
    expect(parseRepoRef('https://github.com/vercel/next.js')).toEqual({
      owner: 'vercel',
      name: 'next.js',
    });
    expect(parseRepoRef('https://www.github.com/vercel/next.js/tree/canary')).toEqual({
      owner: 'vercel',
      name: 'next.js',
    });
  });

  it('accepts a git remote and strips the .git suffix', () => {
    expect(parseRepoRef('git@github.com:rust-lang/rust.git')).toEqual({
      owner: 'rust-lang',
      name: 'rust',
    });
  });

  it('rejects anything that is not a repository reference', () => {
    expect(parseRepoRef('')).toBeNull();
    expect(parseRepoRef('just-an-owner')).toBeNull();
    // A search term, not a reference: the modal falls through to search.
    expect(parseRepoRef('typed agent runtime')).toBeNull();
    // Path traversal and query strings never reach the API path.
    expect(parseRepoRef('owner/../../etc')).toBeNull();
    expect(parseRepoRef('owner/name?tab=readme')).toBeNull();
  });
});

describe('languageColor', () => {
  it('knows the languages a developer community links most', () => {
    expect(languageColor('TypeScript')).toBe('#3178c6');
  });

  it('falls back rather than guessing for anything else', () => {
    expect(languageColor('Brainfuck')).toBe(languageColor(null));
  });
});

describe('repoToRow', () => {
  const repo = {
    id: 42,
    name: 'hermes',
    full_name: 'hermes-labs/hermes',
    private: false,
    owner: { login: 'hermes-labs', avatar_url: 'https://example.test/a.png' },
    html_url: 'https://github.com/hermes-labs/hermes',
    description: null,
    homepage: null,
    language: 'Rust',
    default_branch: 'main',
    stargazers_count: 12,
    watchers_count: 12,
    forks_count: 3,
    open_issues_count: 4,
    pushed_at: '2026-09-01T00:00:00.000Z',
  };

  it('maps GitHub’s shape onto the row without leaving nulls in text columns', () => {
    const row = repoToRow(repo);
    expect(row.github_id).toBe(42);
    expect(row.owner).toBe('hermes-labs');
    expect(row.description).toBe('');
    expect(row.homepage).toBe('');
    expect(row.license).toBe('');
    expect(row.topics).toEqual([]);
    expect(row.language_color).toBe(languageColor('Rust'));
    expect(row.synced_at).toBeTruthy();
  });

  it('records a private repository as private whatever visibility says', () => {
    expect(repoToRow({ ...repo, private: true, visibility: 'public' }).visibility).toBe('private');
  });

  it('trusts visibility for anything that is not private', () => {
    expect(repoToRow({ ...repo, visibility: 'internal' }).visibility).toBe('internal');
  });
});
