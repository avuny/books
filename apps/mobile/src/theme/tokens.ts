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
 */
export const tokens = {
  background: 'background',
  border: 'border',
  card: 'card',
  foreground: 'foreground',
} as const;
