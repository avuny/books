import type { AssemblyCostTypeDto } from "@avuny/contracts"
import type { AssemblyCostType } from "@avuny/db"

export const toAssemblyCostTypeDto = (row: AssemblyCostType): AssemblyCostTypeDto => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  defaultRateMinor: row.defaultRateMinor === null ? null : String(row.defaultRateMinor),
  unitLabel: row.unitLabel,
  isActive: row.isActive,
  isDefault: row.code !== null,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})
