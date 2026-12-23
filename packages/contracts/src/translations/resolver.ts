/**
 * Locale normalisation and the read-side fallback resolver (#1946 Phase 0).
 *
 * Fallback order is fixed by the approved v2 contract:
 *   exact locale → language-only (BCP-47, `ar-EG` → `ar`) → the English base.
 *
 * This module is pure: no database, no DOM, no Node APIs. The same function
 * serves the API, the web app and the mobile app, so a locale can never fall
 * back differently in two places.
 */

/** A stored translation map: locale tag → translated text. Never contains the base. */
export type TranslationMap = Readonly<Record<string, string>>

/**
 * Canonical form of a locale tag: trimmed, lower-cased, `_` folded to `-`.
 * Returns null when the tag is not a BCP-47-shaped tag, so a caller can reject
 * it instead of storing a key nothing will ever look up.
 */
export const normalizeLocaleTag = (tag: string): string | null => {
  const cleaned = tag.trim().replace(/_/g, "-").toLowerCase()
  if (cleaned === "") return null
  if (!/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/.test(cleaned)) return null
  return cleaned
}

/**
 * The lookup order for one locale: the exact tag first, then its language-only
 * form when it carries a region or script. `ar-EG` → `["ar-eg", "ar"]`.
 */
export const localeFallbackChain = (locale: string): string[] => {
  const normalized = normalizeLocaleTag(locale)
  if (normalized === null) return []
  const [language, ...rest] = normalized.split("-")
  if (language === undefined) return []
  const chain = [normalized]
  if (rest.length > 0) chain.push(language)
  return [...new Set(chain)]
}

/**
 * Resolve one field for one locale.
 *
 * `base` is the canonical English value from the row's base column. An empty or
 * whitespace-only stored translation is treated as absent: a blank string is not
 * a translation, and returning it would show the user an empty field.
 */
export const resolveTranslation = (
  translations: TranslationMap | null | undefined,
  locale: string,
  base: string
): string => {
  if (translations === null || translations === undefined) return base
  for (const candidate of localeFallbackChain(locale)) {
    const value = translations[candidate]
    if (typeof value === "string" && value.trim() !== "") return value
  }
  return base
}

/**
 * Resolve a whole record at once: one translation map and one base map keyed by
 * the same field names. Fields missing from either side are left out rather than
 * invented.
 */
export const resolveTranslationFields = (
  translationsByField: Readonly<Record<string, TranslationMap | null | undefined>>,
  locale: string,
  baseByField: Readonly<Record<string, string>>
): Record<string, string> => {
  const resolved: Record<string, string> = {}
  for (const [field, base] of Object.entries(baseByField)) {
    resolved[field] = resolveTranslation(translationsByField[field], locale, base)
  }
  return resolved
}
