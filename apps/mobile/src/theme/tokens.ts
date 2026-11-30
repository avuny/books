/**
 * Semantic tokens. Mirrors the web rule in docs/FRONTEND.md:
 * semantic tokens only (background, foreground, card, border),
 * no hard-coded colours, light and dark modes supported.
 * React Native has no Tailwind here by default — NativeWind is
 * the planned styling route (see README.md). Until it lands,
 * use these tokens, not literal hex values in components.
 */
export const tokens = {
  background: 'background',
  border: 'border',
  card: 'card',
  foreground: 'foreground',
} as const;
