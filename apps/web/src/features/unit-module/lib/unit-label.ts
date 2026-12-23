import type { UnitDto } from "../types"

type LocalizableUnit = Pick<UnitDto, "name"> & {
  nameAr?: string | null
  nameTranslations?: Record<string, string> | null
}

/**
 * The name a reader sees in a locale (#2071). Order: the translations map for the
 * exact tag, then the language-only tag (`ar-EG` -> `ar`), then the legacy
 * `nameAr` column while it still exists, then the base `name`.
 */
function localizedName(
  unit: LocalizableUnit,
  locale?: string
): string | undefined {
  if (!locale) return undefined
  const tag = locale.toLowerCase()
  const language = tag.split("-")[0] ?? tag
  const map = unit.nameTranslations ?? {}
  return map[tag] ?? map[language]
}

export function unitDisplayName(
  unit: LocalizableUnit,
  locale?: string
): string {
  const fromMap = localizedName(unit, locale)
  if (fromMap) return fromMap
  const language = locale?.toLowerCase().split("-")[0]
  if (language === "ar" && unit.nameAr) return unit.nameAr
  return unit.name
}

export function unitLabel(
  unit: LocalizableUnit & { symbol: string },
  locale?: string
): string {
  return `${unitDisplayName(unit, locale)} (${unit.symbol})`
}
