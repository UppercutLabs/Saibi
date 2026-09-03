import { beforeEach, describe, expect, it } from 'vitest';

import { themes } from '../data/themes';
import { applyTheme } from '../hooks/useTheme';
import { THEME_TOKEN_KEYS, type ServerTheme } from '../types/domain';

/**
 * The theme sandbox. These are the tests that matter for the safety claim: a
 * theme is data, only the listed tokens reach the document, and nothing that is
 * not a colour reaches it at all.
 */
describe('applyTheme', () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = document.createElement('div');
  });

  it('writes every declared colour token', () => {
    applyTheme(themes[0], root);
    for (const key of THEME_TOKEN_KEYS) {
      expect(root.style.getPropertyValue(`--${key}`)).toBe(themes[0].tokens[key]);
    }
  });

  it('records the appearance so light and dark can differ structurally', () => {
    const light = themes.find((t) => t.appearance === 'light') as ServerTheme;
    applyTheme(light, root);
    expect(root.dataset.appearance).toBe('light');
  });

  it('ignores a token value that is not a colour', () => {
    const hostile = {
      ...themes[0],
      tokens: { ...themes[0].tokens, 'surface-base': 'url(https://example.test/x.png)' },
    } as ServerTheme;

    applyTheme(hostile, root);
    expect(root.style.getPropertyValue('--surface-base')).toBe('');
  });

  it('ignores a value that tries to smuggle a second declaration', () => {
    const hostile = {
      ...themes[0],
      tokens: { ...themes[0].tokens, accent: '#000; display: none' },
    } as ServerTheme;

    applyTheme(hostile, root);
    expect(root.style.getPropertyValue('--accent')).toBe('');
  });

  it('ignores any property the theme contract does not declare', () => {
    const hostile = {
      ...themes[0],
      tokens: { ...themes[0].tokens, display: 'none', position: 'fixed' },
    } as unknown as ServerTheme;

    applyTheme(hostile, root);
    expect(root.style.getPropertyValue('--display')).toBe('');
    expect(root.style.getPropertyValue('--position')).toBe('');
    // Structural properties are never written at all, only custom properties.
    expect(root.style.display).toBe('');
    expect(root.style.position).toBe('');
  });
});

describe('theme library', () => {
  it('every theme declares the complete token set', () => {
    for (const theme of themes) {
      for (const key of THEME_TOKEN_KEYS) {
        expect(theme.tokens[key], `${theme.name} is missing ${key}`).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });

  it('ships at least two themes a server owner can choose between', () => {
    expect(themes.length).toBeGreaterThanOrEqual(2);
    expect(new Set(themes.map((t) => t.appearance)).size).toBe(2);
  });

  /**
   * Contrast is part of the theme contract rather than a review step: a theme
   * that fails here cannot ship, whoever wrote it.
   */
  it('keeps body text, muted text and accent text above WCAG AA on their surfaces', () => {
    for (const theme of themes) {
      const content = theme.tokens['surface-content'];
      expect(contrast(theme.tokens['text-primary'], content), `${theme.name} primary`).toBeGreaterThan(7);
      expect(contrast(theme.tokens['text-secondary'], content), `${theme.name} secondary`).toBeGreaterThan(4.5);
      expect(contrast(theme.tokens['text-muted'], content), `${theme.name} muted`).toBeGreaterThan(4.5);
      expect(contrast(theme.tokens['accent-text'], content), `${theme.name} accent text`).toBeGreaterThan(4.5);
      expect(contrast(theme.tokens['text-muted'], theme.tokens['surface-panel']), `${theme.name} muted on panel`).toBeGreaterThan(4.5);
    }
  });

  it('keeps button labels legible against their own fill', () => {
    for (const theme of themes) {
      expect(
        contrast(theme.tokens['accent-contrast'], theme.tokens.accent),
        `${theme.name} button label`,
      ).toBeGreaterThan(4.5);
    }
  });

  it('keeps every code token readable on the code surface', () => {
    const codeKeys = [
      'code-keyword',
      'code-string',
      'code-function',
      'code-comment',
      'code-number',
      'code-punctuation',
      'code-type',
    ] as const;

    for (const theme of themes) {
      for (const key of codeKeys) {
        expect(
          contrast(theme.tokens[key], theme.tokens['code-bg']),
          `${theme.name} ${key}`,
        ).toBeGreaterThan(4.5);
      }
    }
  });
});

/* WCAG 2.1 relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const channel = (i: number) => {
    const srgb = parseInt(value.slice(i * 2, i * 2 + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
