import { useEffect } from 'react';

import { themeById } from '../data/themes';
import { useStore } from '../state/store';
import { THEME_TOKEN_KEYS, type ServerTheme } from '../types/domain';

/**
 * Applies the active server theme to the document.
 *
 * Only the keys in `THEME_TOKEN_KEYS` are written, and each value is checked
 * against a colour pattern before it reaches the document. A theme cannot
 * introduce a new property, so it cannot change layout, hide a control, or
 * inject a URL. That constraint is the reason theming is safe to hand to server
 * owners at all.
 */
const COLOR = /^#[0-9a-f]{3,8}$/i;

export function applyTheme(theme: ServerTheme, root: HTMLElement = document.documentElement) {
  for (const key of THEME_TOKEN_KEYS) {
    const value = theme.tokens[key];
    if (typeof value === 'string' && COLOR.test(value)) {
      root.style.setProperty(`--${key}`, value);
    }
  }
  root.dataset.appearance = theme.appearance;
  root.dataset.theme = theme.id;
}

export function useTheme(): ServerTheme {
  const { state } = useStore();
  const themeId = state.activeThemeByServer[state.activeServerId];
  const theme = themeById(themeId);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return theme;
}
