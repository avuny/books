/**
 * Client-side label filter for a Selector's options. Pure (no React
 * Native import) so vitest can test it without native mocks.
 */
import type { SelectorOption } from '../selector';

export function filterSelectorOptions(
  options: readonly SelectorOption[],
  query: string,
): SelectorOption[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...options];
  return options.filter((option) =>
    option.label.toLowerCase().includes(needle),
  );
}
