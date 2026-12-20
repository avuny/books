import type { TargetField } from "@avuny/contracts"
import { accountsDescriptor, categoriesDescriptor, paymentTermsDescriptor, warehousesDescriptor } from "./simple.js"
import type { EntityDescriptor } from "./types.js"
import { itemsDescriptor } from "./items.js"
import { customersDescriptor, vendorsDescriptor } from "./parties.js"
import { openingBalancesDescriptor } from "./opening-balances.js"
import { inventoryAdjustmentsDescriptor } from "./inventory-adjustments.js"
import { journalEntriesDescriptor } from "./journals.js"
import { purchaseOrdersDescriptor, salesOrdersDescriptor } from "./orders.js"
import { openingStockDescriptor } from "./opening-stock.js"
import { unitConversionsDescriptor } from "./unit-conversions.js"
import { unitsDescriptor } from "./units.js"

/** Keys match the permission registry module keys (import:<resource>). */
/** Warehouse locations are not registered yet: they need a warehouse reference (phase 6). */
export const DESCRIPTORS: readonly EntityDescriptor[] = [
  unitsDescriptor,
  unitConversionsDescriptor,
  categoriesDescriptor,
  paymentTermsDescriptor,
  accountsDescriptor,
  warehousesDescriptor,
  itemsDescriptor,
  customersDescriptor,
  vendorsDescriptor,
  openingBalancesDescriptor,
  salesOrdersDescriptor,
  purchaseOrdersDescriptor,
  journalEntriesDescriptor,
  inventoryAdjustmentsDescriptor,
  openingStockDescriptor,
]

const byKey = new Map(DESCRIPTORS.map((d) => [d.key, d]))

export const getDescriptor = (key: string): EntityDescriptor | undefined => byKey.get(key)
export const descriptorTargets = (key: string): readonly TargetField[] => byKey.get(key)?.targets ?? []

export type { EntityDescriptor } from "./types.js"
