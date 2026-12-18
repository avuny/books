/**
 * Trend direction for MetricCard. Pure (no React Native import) so
 * vitest can test it without native mocks. `delta` is a percent change
 * (e.g. 12.5 means +12.5%); null/undefined/0 means no movement.
 * Whether "up" is good is decided by the caller via `deltaTone` —
 * rising expenses are bad, rising sales are good.
 */
export type TrendDirection = 'up' | 'down' | 'flat';

export function trendDirection(delta: number | null | undefined): TrendDirection {
  if (delta === null || delta === undefined || delta === 0) return 'flat';
  return delta > 0 ? 'up' : 'down';
}

export const trendGlyph: Record<TrendDirection, string> = {
  up: '▲',
  down: '▼',
  flat: '–',
};
