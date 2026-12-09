import { useTranslation } from "react-i18next"

import { SITE_LOCALES, type SiteLocale } from "@avuny/contracts/platform-admin"

/** How each locale is named in the sentence the editor shows. */
const LOCALE_NAMES: Record<SiteLocale, string> = { en: "English", ar: "Arabic" }

/**
 * The locales a localized value has no text in.
 *
 * Publish validation (LR1) refuses a block where any enabled locale is empty, and reports it per
 * field, so the editor counts them the same way: a missing locale and an empty string mean the same
 * thing (`site.ts` says so), and whitespace counts as empty because a space is not a translation.
 */
export function missingLocales(value: unknown): SiteLocale[] {
  const record = (value ?? {}) as Record<string, unknown>
  return SITE_LOCALES.filter((locale) => {
    const text = record[locale]
    return typeof text !== "string" || text.trim().length === 0
  })
}

/** The missing locales as one phrase: "Arabic", or "English and Arabic". */
export function missingLocaleLabel(missing: readonly SiteLocale[]): string {
  return missing.map((locale) => LOCALE_NAMES[locale]).join(" and ")
}

/**
 * Says which locales a field still has no text in, where the operator is typing, rather than only in
 * the publish check's issue path. Renders nothing once every locale has text.
 */
export function MissingLocaleHint({ value }: { value: unknown }) {
  const { t } = useTranslation("platform-admin")
  const missing = missingLocales(value)
  if (missing.length === 0) return null
  return (
    <p className="text-xs text-destructive">
      {t("site.editor.missingLocale", { locales: missingLocaleLabel(missing) })}
    </p>
  )
}
