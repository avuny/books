import type { UnitDto } from "../types"

/** Name an Arabic reader sees: the Arabic name where stored, else `name` (#1223). */
export function unitDisplayName(
  unit: Pick<UnitDto, "name"> & { nameAr?: string | null },
  locale?: string
): string {
  return locale?.startsWith("ar") && unit.nameAr ? unit.nameAr : unit.name
}

export function unitLabel(
  unit: Pick<UnitDto, "name" | "symbol"> & { nameAr?: string | null },
  locale?: string
): string {
  return `${unitDisplayName(unit, locale)} (${unit.symbol})`
}
