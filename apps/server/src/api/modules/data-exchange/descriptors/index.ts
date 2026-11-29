import type { TargetField } from "@avuny/contracts"
import { accountsDescriptor, categoriesDescriptor, locationsDescriptor, paymentTermsDescriptor, warehousesDescriptor } from "./simple.js"
import type { EntityDescriptor } from "./types.js"
import { unitsDescriptor } from "./units.js"

/** Keys match the permission registry module keys (import:<resource>). */
export const DESCRIPTORS: readonly EntityDescriptor[] = [
  unitsDescriptor,
  categoriesDescriptor,
  paymentTermsDescriptor,
  accountsDescriptor,
  warehousesDescriptor,
  locationsDescriptor,
]

const byKey = new Map(DESCRIPTORS.map((d) => [d.key, d]))

export const getDescriptor = (key: string): EntityDescriptor | undefined => byKey.get(key)
export const descriptorTargets = (key: string): readonly TargetField[] => byKey.get(key)?.targets ?? []

export type { EntityDescriptor } from "./types.js"
