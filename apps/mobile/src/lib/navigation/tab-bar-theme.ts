/**
 * Tab-bar colours from the Uniwind semantic tokens.
 *
 * The tints alone are not enough (#1280): react-navigation's default
 * tab bar background is white regardless of the Uniwind theme, so in
 * dark mode the correctly-resolved near-white active tint
 * (`--color-primary` #fafafa) rendered on a white bar and the active
 * tab was invisible. The bar background and top border must follow
 * the same tokens as the tints.
 *
 * Values arrive from `useCSSVariable`, which returns
 * `string | number | undefined`. Anything that is not a string
 * resolves to `undefined`, which leaves the navigator's default in
 * place — the bar never crashes on a missing token.
 */
export interface TabBarTokenValues {
  primary: string | number | undefined
  mutedForeground: string | number | undefined
  background: string | number | undefined
  border: string | number | undefined
}

export interface TabBarTheme {
  activeTint: string | undefined
  inactiveTint: string | undefined
  backgroundColor: string | undefined
  borderTopColor: string | undefined
}

const asColour = (value: string | number | undefined): string | undefined =>
  typeof value === "string" ? value : undefined

export function resolveTabBarTheme(values: TabBarTokenValues): TabBarTheme {
  return {
    activeTint: asColour(values.primary),
    inactiveTint: asColour(values.mutedForeground),
    backgroundColor: asColour(values.background),
    borderTopColor: asColour(values.border),
  }
}
