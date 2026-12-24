import type { ItemDto } from "../types"

/**
 * #1839: what the item's Overview says about its tax class.
 *
 * A missing classification is shown as deliberately as a present one — the row is never omitted —
 * because an unclassified item is exactly what an admin is auditing for. The code travels with the
 * name so a value on screen can be matched against the tax classes screen without opening the item.
 */
export function taxClassText(
  taxClass: ItemDto["taxClass"] | null | undefined,
  language: string,
  noneLabel: string
): string {
  if (!taxClass) return noneLabel
  const name = (
    language.toLowerCase().startsWith("ar") ? taxClass.nameAr : taxClass.nameEn
  ).trim()
  if (!name) return taxClass.code
  return `${name} (${taxClass.code})`
}
