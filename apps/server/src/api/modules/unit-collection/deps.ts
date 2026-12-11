import { getEntitlementSnapshot, isFeatureEffective } from "@avuny/entitlements"

import { db } from "../../db.js"
import { config } from "../../index.js"
import { activityLogService } from "../activity-log/index.js"
import { itemHasAnyTransaction, itemsHaveAnyTransaction } from "../item/item-transactions.js"
import { permissionChecker } from "../role/index.js"
import { createUnitCollectionRepository } from "./unit-collection.repository.js"
import { createUnitCollectionService } from "./unit-collection.service.js"
import type {
  UnitCollectionPlanFeatures,
  UnitCollectionRepository,
  UnitCollectionService,
} from "./unit-collection.types.js"

export const MULTI_UNIT_FEATURE = "feature.multi_unit"

/**
 * Extra units follow the organization's `feature.multi_unit` switch (FEATURES-SPEC 5.3). With the
 * module gate off (tests, local) the rule is not applied, like the other entitlement gates.
 */
const features: UnitCollectionPlanFeatures = {
  async has(orgId) {
    if (config.API_MODULE_GATE === "off") return true
    const snapshot = await getEntitlementSnapshot(db, orgId)
    return isFeatureEffective(snapshot, MULTI_UNIT_FEATURE).effective
  },
}

let repoInstance: UnitCollectionRepository | undefined
let serviceInstance: UnitCollectionService | undefined

export const getUnitCollectionRepository = (): UnitCollectionRepository =>
  (repoInstance ??= createUnitCollectionRepository({ db }))

export const getUnitCollectionService = (): UnitCollectionService =>
  (serviceInstance ??= createUnitCollectionService({
    repository: getUnitCollectionRepository(),
    activityLog: activityLogService,
    permissions: permissionChecker,
    features,
    items: { hasAnyTransaction: itemHasAnyTransaction, hasAnyTransactionForItems: itemsHaveAnyTransaction },
  }))

export const unitCollectionRepository = new Proxy(
  {} as UnitCollectionRepository,
  {
    get: (_t, prop) => (getUnitCollectionRepository() as any)[prop],
  }
)

export const unitCollectionService = new Proxy({} as UnitCollectionService, {
  get: (_t, prop) => (getUnitCollectionService() as any)[prop],
})
