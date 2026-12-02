import { EntitlementErrorCode } from "@avuny/contracts/entitlement"
import type { ProductModuleKey } from "@avuny/contracts/modules"
import {
  createEntitlementPort,
  type EntitlementPort,
} from "@avuny/entitlements"
import type { MiddlewareHandler } from "hono"

import { db } from "./db.js"

/**
 * API module gate (FEATURES-SPEC section 9, R9, R10). One line per route group: the route prefix and
 * the product module(s) that serve it. A request to an organization route whose module is not
 * effective for that organization is refused with 403 `MODULE_NOT_ENABLED`, so the server stays the
 * authority and a hidden sidebar entry is never the guard. When a group lists several modules, any
 * one effective module lets the request through (customers and vendors share `party`).
 *
 * `core` and infrastructure groups (auth, billing, organization, role, sidebar and so on) are not
 * listed: they are always on. CRM groups (lead, opportunity, activity) keep their own service-level
 * gate and its error code.
 */
export const MODULE_ROUTE_GROUPS: Readonly<
  Record<string, readonly ProductModuleKey[]>
> = {
  accounting: ["accounting"],
  assemblyCostType: ["inventory"],
  assemblyOrder: ["inventory"],
  attachment: ["sales", "purchasing", "inventory"],
  attachment: ["sales", "purchasing", "inventory"],
  batch: ["inventory_advanced"],
  campaign: ["crm"],
  campaign: ["crm"],
  billOfMaterials: ["inventory"],
  customerPayment: ["sales"],
  dataExchange: ["inventory", "sales", "purchasing", "accounting"],
  employee: ["hr_core"],
  dataExchange: ["inventory", "sales", "purchasing", "accounting"],
  employee: ["hr_core"],
  inventoryAdjustment: ["inventory"],
  inventoryCosting: ["inventory_costing"],
  inventoryTransfer: ["inventory_advanced"],
  item: ["inventory"],
  itemCategory: ["inventory"],
  party: ["sales", "purchasing"],
  paymentAccount: ["accounting", "sales", "purchasing"],
  paymentAccount: ["accounting", "sales", "purchasing"],
  paymentTerm: ["purchasing"],
  posSale: ["sales"],
  purchaseOrder: ["purchasing"],
  purchaseReceipt: ["purchasing"],
  purchaseReturn: ["purchasing"],
  purchaseShipment: ["purchasing"],
  salesCreditNote: ["sales"],
  salesDelivery: ["sales"],
  salesInvoice: ["sales"],
  salesOrder: ["sales"],
  stockMovement: ["inventory"],
  supplierCreditNote: ["purchasing"],
  unit: ["inventory"],
  unitCollection: ["inventory"],
  vendorBill: ["purchasing"],
  vendorPayment: ["purchasing"],
  warehouse: ["inventory"],
  warehouseLocation: ["inventory"],
}

const ORG_PATH = /\/organizations\/([0-9a-f-]{36})(?:\/|$)/i

/**
 * Builds the middleware for one route group. Routes with no organization id in the path are left to
 * their own checks. If the entitlement read itself fails (for example an organization id that does
 * not exist), the request continues, because the route's own authentication and organization checks
 * answer it, and the gate must not turn them into a different error.
 */
export function createModuleGate(
  modules: readonly ProductModuleKey[],
  port: EntitlementPort = createEntitlementPort(db)
): MiddlewareHandler {
  return async (c, next) => {
    const orgId = ORG_PATH.exec(c.req.path)?.[1]
    if (!orgId) return next()
    let allowed = false
    try {
      for (const key of modules) {
        if ((await port.isModuleEffective(orgId, key)).effective) {
          allowed = true
          break
        }
      }
    } catch {
      return next()
    }
    if (allowed) return next()
    return c.json(
      {
        success: false as const,
        type: "domain",
        code: EntitlementErrorCode.MODULE_NOT_ENABLED,
        message: "This module is not enabled for this organization.",
      },
      403
    )
  }
}
