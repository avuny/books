import { resolveTranslation } from "@avuny/contracts"

/** A tax class/group/code name in its three stored forms (#2075). */
export type TaxNameFields = {
  nameEn: string
  nameAr: string
  nameTranslations?: Record<string, string> | null
}

/**
 * The name a reader sees in a locale (#2075), unitDisplayName's order: the
 * translations map for the exact tag, then the language-only tag
 * (`ar-EG` -> `ar`), then the legacy `nameAr` column while it still exists,
 * then the base `nameEn`.
 */
export function taxDisplayName(entity: TaxNameFields, locale?: string): string {
  if (!locale) return entity.nameEn
  const language = locale.toLowerCase().split("-")[0]
  const fallback = language === "ar" && entity.nameAr ? entity.nameAr : entity.nameEn
  return resolveTranslation(entity.nameTranslations, locale, fallback)
}

/** The Arabic form field's starting value: the map wins over the legacy column. */
export function taxNameArDraft(entity: TaxNameFields): string {
  return entity.nameTranslations?.ar ?? entity.nameAr
}

/**
 * Both name surfaces in one write (#2075 dual-write): the legacy columns the
 * contract still requires, plus the map carrying `ar`. `en` is the base
 * `nameEn` and is never a map key, so the two surfaces cannot disagree.
 * Sending only `ar` merge-patches the map server-side, preserving any other
 * stored locale.
 */
export function taxNamePayload(nameEn: string, nameAr: string) {
  const en = nameEn.trim()
  const ar = nameAr.trim()
  return { nameEn: en, nameAr: ar, nameTranslations: { ar } }
}
