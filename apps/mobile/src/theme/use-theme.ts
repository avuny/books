import { Uniwind, useUniwind } from 'uniwind';

/**
 * Theme preference. 'system' follows the OS colour scheme (Uniwind's
 * adaptive themes); 'light' / 'dark' pin one theme. Default is 'system'.
 * No ThemeProvider is needed — Uniwind owns the theme (see tokens.ts).
 * API verified against the installed Uniwind 1.5 copy:
 * Uniwind.setTheme('light' | 'dark' | 'system'),
 * useUniwind() returns { theme, hasAdaptiveThemes }.
 */
export type ThemePreference = 'light' | 'dark' | 'system';

export type ThemeName = 'light' | 'dark';

export function setTheme(preference: ThemePreference): void {
  Uniwind.setTheme(preference);
}

export function getTheme(): ThemeName {
  return Uniwind.currentTheme;
}

export function useTheme(): {
  /** The theme actually rendered right now. */
  theme: ThemeName;
  /** The stored preference: 'system' while adaptive, else the pinned theme. */
  preference: ThemePreference;
  setTheme: (preference: ThemePreference) => void;
} {
  const { theme, hasAdaptiveThemes } = useUniwind();
  return {
    theme,
    preference: hasAdaptiveThemes ? 'system' : theme,
    setTheme,
  };
}
