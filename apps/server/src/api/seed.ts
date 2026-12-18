import { db } from "./db.js"
import { syncAccountingDefaults } from "./modules/accounting/accounting.seed.js"
import { seedInventoryAdjustmentReasons } from "./modules/inventory-adjustment/inventory-adjustment.seed.js"
import {
  ENTITLEMENT_FEATURE_CATALOG,
  ENTITLEMENT_LIMIT_CATALOG,
  ENTITLEMENT_MODULE_CATALOG,
} from "@avuny/contracts/entitlement"
import { syncCatalog } from "@avuny/entitlements"
import {
  backfillDefaultPlan,
  backfillStarterFeatures,
  backfillStarterLimits,
  backfillStarterModules,
  seedDevCrmHr,
  syncSystemPlans,
} from "./plan.seed.js"
import { syncSystemRoles } from "./modules/role/role.seed.js"
import { seedSidebar } from "./modules/sidebar/sidebar.seed.js"
import { syncAppCatalogSnapshots } from "./modules/business-applications/app-catalog.seed.js"
import { seedAppTypes } from "./modules/business-applications/app-types.seed.js"
import { seedGeneralBusinessAssignment } from "./modules/business-applications/general-business-assignment.seed.js"
import { seedGeneralBusiness } from "./modules/business-applications/general-business.seed.js"
import { syncSystemUnits } from "./modules/unit/unit.seed.js"
import { syncUnitConversions } from "./modules/unit-conversion/unit-conversion.seed.js"

// Every deploy-time sync in one command. Each one is idempotent and takes its data from
// @avuny/contracts (system roles are validated against the module registry, the sidebar
// is derived from it, units come from SYSTEM_UNITS), so nothing here changes when a
// module is added.
console.log("roles:", await syncSystemRoles(db))
console.log("sidebar:", await seedSidebar({ db }))
console.log("app-catalog:", await syncAppCatalogSnapshots(db))
// After the catalog sync: the seeded composition pins the snapshot that sync just made current.
console.log("general-business:", await seedGeneralBusiness(db))
// After the composition, not before it: the seed classifies the General Business application as the
// ERP application, so on a database where that application does not exist yet it would update no row,
// report false and leave the application untyped for good (#1772). Order is part of the contract here,
// and `app-types.seed.int.test.ts` proves both orders.
console.log("app-types:", await seedAppTypes(db))
// After the composition: the assignment pins the version that seed just published, and without it
// no organization can read the composition at all (#1269).
console.log(
  "general-business-assignment:",
  await seedGeneralBusinessAssignment({ db })
)
console.log("units:", await syncSystemUnits(db))
console.log("unit-conversions:", await syncUnitConversions(db))
console.log(
  "catalog:",
  await syncCatalog(db, {
    modules: ENTITLEMENT_MODULE_CATALOG,
    features: ENTITLEMENT_FEATURE_CATALOG,
    limits: ENTITLEMENT_LIMIT_CATALOG,
  })
)
console.log("plans:", await syncSystemPlans(db))
console.log("default-plan:", await backfillDefaultPlan(db))
console.log("feature-backfill:", await backfillStarterFeatures(db))
console.log("module-backfill:", await backfillStarterModules(db))
console.log("dev-crm-hr:", await seedDevCrmHr(db))
console.log("limit-backfill:", await backfillStarterLimits(db))
console.log("accounting:", await syncAccountingDefaults(db))
console.log(
  "inventory-adjustment-reasons:",
  await seedInventoryAdjustmentReasons({ db })
)
process.exit(0)
