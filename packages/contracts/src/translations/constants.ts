/**
 * Translation-map foundation constants (Phase 0, #1946).
 *
 * The approved v2 contract: the base column is canonical English, and a
 * `<field>_translations` JSONB map holds the other locales only. There is no
 * mirroring, so `en` never appears as a key inside a stored map.
 */
export const BASE_LOCALE = "en"

/** Suffix of the JSONB column that holds the non-base locales of a field. */
export const TRANSLATION_MAP_SUFFIX = "_translations"
