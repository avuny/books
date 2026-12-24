/**
 * Write-side validation for translation maps (#1946 Phase 0).
 *
 * The approved v2 contract fixes the rules:
 *   - `en` in a write map means the canonical English base, not a stored locale.
 *   - a disabled locale is refused (422 semantics) and the stored map is kept.
 *   - a value must be a non-empty string.
 *
 * Nothing here writes. A refused write returns no patch at all, which is what
 * keeps the stored data intact: the caller has nothing to apply.
 */
import { BASE_LOCALE } from "./constants.js"
import { TranslationErrorCode } from "./errors.js"
import { normalizeLocaleTag } from "./resolver.js"

export interface TranslationIssue {
  code: TranslationErrorCode
  /** Dotted path of the offending field, e.g. `translations.ar`. */
  path: string
  locale?: string
  message: string
}

export interface ValidateTranslationWriteOptions {
  /**
   * Locales this field accepts, as enabled by the product. The caller passes the
   * single source of truth for enabled locales; this module never guesses one.
   */
  enabledLocales: readonly string[]
  /** Optional per-field length limit. Omitted means no limit is invented here. */
  maxLength?: number
}

export interface ValidatedTranslationWrite {
  ok: true
  /** Present only when the write carried `en`. */
  base?: string
  /** Canonical locale tag to text, base excluded. */
  translations: Record<string, string>
}

export interface RefusedTranslationWrite {
  ok: false
  issues: TranslationIssue[]
}

export type TranslationWriteResult = ValidatedTranslationWrite | RefusedTranslationWrite

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== ""

/**
 * Validate one write payload against one field's enabled locales.
 *
 * Returns every issue it finds rather than stopping at the first, so a client can
 * fix a form in one pass.
 */
export const validateTranslationWrite = (
  input: unknown,
  options: ValidateTranslationWriteOptions
): TranslationWriteResult => {
  const issues: TranslationIssue[] = []
  const enabled = new Set<string>()
  for (const locale of options.enabledLocales) {
    const normalized = normalizeLocaleTag(locale)
    if (normalized !== null && normalized !== BASE_LOCALE) enabled.add(normalized)
  }

  if (!isPlainObject(input)) {
    return {
      ok: false,
      issues: [
        {
          code: TranslationErrorCode.TRANSLATION_MAP_INVALID,
          path: "translations",
          message: "A translation map must be an object of locale to text",
        },
      ],
    }
  }

  const translations: Record<string, string> = {}
  let base: string | undefined

  for (const [rawLocale, rawValue] of Object.entries(input)) {
    const normalized = normalizeLocaleTag(rawLocale)
    if (normalized === null) {
      issues.push({
        code: TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED,
        path: `translations.${rawLocale}`,
        locale: rawLocale,
        message: `"${rawLocale}" is not a locale tag this field accepts`,
      })
      continue
    }

    if (normalized === BASE_LOCALE) {
      if (!isNonEmptyString(rawValue)) {
        issues.push({
          code: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
          path: "translations.en",
          locale: BASE_LOCALE,
          message: "The base value must be a non-empty string",
        })
        continue
      }
      if (options.maxLength !== undefined && rawValue.length > options.maxLength) {
        issues.push({
          code: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
          path: "translations.en",
          locale: BASE_LOCALE,
          message: `The base value is longer than ${options.maxLength} characters`,
        })
        continue
      }
      base = rawValue
      continue
    }

    if (!enabled.has(normalized)) {
      issues.push({
        code: TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED,
        path: `translations.${rawLocale}`,
        locale: normalized,
        message: `"${normalized}" is not an enabled locale for this field`,
      })
      continue
    }

    if (!isNonEmptyString(rawValue)) {
      issues.push({
        code: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
        path: `translations.${rawLocale}`,
        locale: normalized,
        message: "A translation must be a non-empty string",
      })
      continue
    }

    if (options.maxLength !== undefined && rawValue.length > options.maxLength) {
      issues.push({
        code: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
        path: `translations.${rawLocale}`,
        locale: normalized,
        message: `The translation is longer than ${options.maxLength} characters`,
      })
      continue
    }

    if (Object.hasOwn(translations, normalized)) {
      issues.push({
        code: TranslationErrorCode.TRANSLATION_MAP_INVALID,
        path: `translations.${rawLocale}`,
        locale: normalized,
        message: `"${normalized}" appears twice under different spellings`,
      })
      continue
    }

    translations[normalized] = rawValue
  }

  if (issues.length > 0) return { ok: false, issues }
  return base === undefined ? { ok: true, translations } : { ok: true, base, translations }
}
