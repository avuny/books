/**
 * Error vocabulary for the shared translations contract (#1946 Phase 0).
 *
 * Every code here is a client error: the request is refused and nothing is
 * written, so the stored map keeps whatever it held before the attempt.
 */
export const TranslationErrorCode = {
  /** The write payload is not a map of locale → string. */
  TRANSLATION_MAP_INVALID: "TRANSLATION_MAP_INVALID",
  /** The locale is not enabled for this field, so the write is refused (422). */
  TRANSLATION_LOCALE_UNSUPPORTED: "TRANSLATION_LOCALE_UNSUPPORTED",
  /** A translation value is not a non-empty string. */
  TRANSLATION_VALUE_INVALID: "TRANSLATION_VALUE_INVALID",
  /** The base locale was used as a translation key instead of the base field. */
  TRANSLATION_BASE_LOCALE_INVALID: "TRANSLATION_BASE_LOCALE_INVALID",
} as const

export type TranslationErrorCode =
  (typeof TranslationErrorCode)[keyof typeof TranslationErrorCode]
