import { describe, expect, it } from 'vitest';

import { highlightLines, languageLabel, splitHighlightedLines } from '../lib/highlight';

describe('highlightLines', () => {
  it('produces one entry per source line', () => {
    const code = 'const a = 1;\nconst b = 2;\nconst c = a + b;';
    expect(highlightLines(code, 'typescript')).toHaveLength(3);
  });

  it('emits prism token classes rather than inline colours', () => {
    const html = highlightLines('const total = 42;', 'typescript').join('');
    expect(html).toContain('class="token keyword"');
    expect(html).toContain('token number');
    expect(html).not.toContain('style=');
  });

  it('highlights python and rust as well as typescript', () => {
    expect(highlightLines('def run(x): return x', 'python').join('')).toContain('token keyword');
    expect(highlightLines('fn main() {}', 'rust').join('')).toContain('token keyword');
  });

  it('falls back to escaped plain text for an unknown language', () => {
    expect(highlightLines('<script>alert(1)</script>', 'brainfuck')).toEqual([
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    ]);
  });

  it('resolves aliases when labelling', () => {
    expect(languageLabel('ts')).toBe('TypeScript');
    expect(languageLabel('py')).toBe('Python');
  });
});

describe('splitHighlightedLines', () => {
  it('reopens spans that straddle a newline so each line stands alone', () => {
    const lines = splitHighlightedLines('<span class="token comment">/* one\ntwo */</span>');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('<span class="token comment">/* one</span>');
    expect(lines[1]).toBe('<span class="token comment">two */</span>');
  });
});
