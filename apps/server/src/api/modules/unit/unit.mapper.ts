import type { UnitDto } from "@avuny/contracts"
import type { Unit } from "@avuny/db"

export function toUnitDto(unit: Unit): UnitDto {
  return {
    id: unit.id,
    orgId: unit.orgId ?? null,
    name: unit.name,
    nameAr: unit.nameAr ?? null,
    nameTranslations: unit.nameTranslations ?? {},
    symbol: unit.symbol,
    type: unit.type,
    isActive: unit.isActive,
    isSystem: unit.orgId === null,
    createdAt: unit.createdAt.toISOString(),
    updatedAt: unit.updatedAt.toISOString(),
  }
}
