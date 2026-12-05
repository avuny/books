import type { AssemblyCostTypeDto } from "@avuny/contracts"
import type { AssemblyCostTypeRow } from "./assembly-cost-type.types.js"

export const toAssemblyCostTypeDto = (row: AssemblyCostTypeRow): AssemblyCostTypeDto => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  defaultRateMinor: row.defaultRateMinor === null ? null : String(row.defaultRateMinor),
  unitLabel: row.unitLabel,
  isActive: row.isActive,
  isDefault: row.code !== null,
  notes: row.notes,
  expenseAccountId: row.expenseAccountId,
  expenseAccountCode: row.expenseAccountCode,
  expenseAccountName: row.expenseAccountName,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})
