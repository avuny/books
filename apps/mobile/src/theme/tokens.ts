/**
 * Semantic tokens. Mirrors the web rule in docs/FRONTEND.md:
 * semantic tokens only (background, foreground, card, border),
 * no hard-coded colours, light and dark modes supported.
 *
 * Styling is Uniwind (Tailwind v4, CSS-first) — see global.css.
 * Use className="bg-background text-foreground bg-card border-border"
 * on React Native primitives. No ThemeProvider is needed: Uniwind
 * switches themes with Uniwind.setTheme(), and the tokens live
 * in global.css under @layer theme.
 * Do not use NativeWind here — it was replaced by Uniwind in
 * 2026-11-30 because web already uses Tailwind 4, Uniwind needs
 * no Babel preset, and it is faster in the 2026 benchmarks.
 *
 * Token names here must match the --color-* names in global.css.
 * Status tones (success / warning / info / destructive) are used by
 * StatusBadge via src/design-system/lib/status-tone.ts.
 */
export const tokens = {
  background: 'background',
  border: 'border',
  card: 'card',
  cardForeground: 'card-foreground',
  chart1: 'chart-1',
  chart2: 'chart-2',
  destructive: 'destructive',
  destructiveForeground: 'destructive-foreground',
  foreground: 'foreground',
  info: 'info',
  muted: 'muted',
  mutedForeground: 'muted-foreground',
  overlay: 'overlay',
  primary: 'primary',
  primaryForeground: 'primary-foreground',
  secondary: 'secondary',
  secondaryForeground: 'secondary-foreground',
  success: 'success',
  warning: 'warning',
} as const;

export type TokenName = (typeof tokens)[keyof typeof tokens];
