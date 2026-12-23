import { EntitlementErrorCode } from "@avuny/contracts/entitlement"
import type { ProductModuleKey } from "@avuny/contracts/modules"
import {
  createEntitlementPort,
  type EntitlementPort,
} from "@avuny/entitlements"
import type { MiddlewareHandler } from "hono"

import { db } from "./db.js"
import { entitlementRefusalMessage } from "./entitlement-refusal.js"
import { verifyAccessToken } from "./modules/auth/core/auth.crypto.js"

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
  attendance: ["hr_attendance"],
  assemblyOrder: ["inventory"],
  attachment: ["sales", "purchasing", "inventory", "hr_training"],
  batch: ["inventory_advanced"],
  campaign: ["crm"],
  billOfMaterials: ["inventory"],
  customerPayment: ["sales"],
  dataExchange: ["inventory", "sales", "purchasing", "accounting"],
  employee: ["hr_core"],
  expenses: ["hr_expenses"],
  inventoryAdjustment: ["inventory"],
  leave: ["hr_leave"],
  onboarding: ["hr_onboarding"],
  performance: ["hr_performance"],
  inventoryCosting: ["inventory_costing"],
  inventoryTransfer: ["inventory_advanced"],
  item: ["inventory"],
  itemCategory: ["inventory"],
  orgStructure: ["hr_core"],
  party: ["sales", "purchasing"],
  paymentAccount: ["accounting", "sales", "purchasing"],
  paymentTerm: ["purchasing", "sales"],
  tax: ["tax"],
  posSale: ["sales"],
  purchaseOrder: ["purchasing"],
  purchaseReceipt: ["purchasing"],
  purchaseReturn: ["purchasing"],
  purchaseShipment: ["purchasing"],
  recruitment: ["hr_recruitment"],
  reports: ["hr_reports"],
  training: ["hr_training"],
  salesCreditNote: ["sales"],
  salesDelivery: ["sales"],
  salesInvoice: ["sales"],
  salesOrder: ["sales"],
  salesReturn: ["sales"],
  stockMovement: ["inventory"],
  supplierCreditNote: ["purchasing"],
  unit: ["inventory"],
  unitCollection: ["inventory"],
  unitConversion: ["inventory"],
  vendorBill: ["purchasing"],
  vendorPayment: ["purchasing"],
  warehouse: ["inventory"],
  warehouseLocation: ["inventory"],
}

/**
 * Route groups that list more than one suite. Each one needs a reason here, and the reason has to
 * say why the group is genuinely shared rather than a proxy for one entity's suite (issue #689,
 * P0 finding F-D1). A new multi-suite group fails the unit test until it is listed.
 *
 * The rule: the gate can only see the request path. When a group serves several entities and the
 * entity is not in the path, the gate cannot pick the right suite, so the owning service must check
 * the entity's suite itself with `isModuleEnabled` below. This list is the audit of where that is
 * still owed.
 */
export const SHARED_ROUTE_GROUPS: Readonly<Record<string, string>> = {
  attachment:
    "Attachments hang off any parent document, so the file routes are shared by sales, purchasing, inventory and hr_training (certification documents, #475 D-TRN-7). The parent route already enforced its own suite; the attachment service checks the target permission before existence. HR expense-claim and applicant targets predate this entry and still rely on a sales/purchasing/inventory module being effective — adding hr_expenses/hr_recruitment here is flagged for the coordinator, not silently widened.",
  dataExchange:
    "The import/export job routes serve every entity and the entity is in the request body, not the path, so any of inventory, sales, purchasing or accounting may use the surface. The data-exchange service checks the entity's own suite with `isModuleEnabled` before it creates an import job, an export or a sync export, and leaves out package entities of a suite that is off (issue #725).",
  party:
    "Customers (sales) and vendors (purchasing) share one table and one route prefix; the role is in the body, not the path, so the gate cannot tell which of the two suites applies. The party service is the only place that can.",
  paymentAccount:
    "A payment account can be used by sales, purchasing and accounting, so the account routes are shared on purpose.",
  paymentTerm:
    "Payment terms live in the purchasing product but sales documents carry one too: a sales order and an invoice both reference a term (SPEC 2.4, the sales soft dependency on purchasing). The gate sees only the path, so it cannot tell whether the caller is a purchasing or a sales organization, and a sales-only organization must still be able to read the terms its own orders reference.",
}

const ORG_PATH = /\/organizations\/([0-9a-f-]{36})(?:\/|$)/i

// Unanchored at the start like ORG_PATH and the access-gate matchers: `c.req.path` carries the
// `/api` base path, so the accounting segment is matched at a path-segment boundary, not at ^.
const JOURNAL_READ_PATH =
  /(?:^|\/)accounting\/organizations\/[0-9a-f-]{36}\/journal-entries(?:\/[0-9a-f-]{36})?$/i

/**
 * #1151: manual journals keep posting while the accounting module is off (the module switch gates
 * screens only), so the two journal reads stay reachable with the module off or no screen can show
 * what was posted. GET only, on the list and detail paths only: create (POST), update (PATCH),
 * delete (DELETE) and post/reverse (POST) share these paths and stay gated. The routes' own
 * `requirePermission("read:accounting")` still runs, so a non-holder is refused with
 * ROLE_PERMISSION_DENIED, never an empty list. Posting is unchanged.
 */
export const isJournalReadExempt = (method: string, path: string): boolean =>
  method === "GET" && JOURNAL_READ_PATH.test(path)

/**
 * Per-group gate exemptions (#1151). A group with no entry behaves exactly as before; an exemption
 * lets one named read through the gate and nothing else — the route's own auth and permission
 * checks still run.
 */
export const MODULE_GATE_EXEMPTIONS: Readonly<
  Record<string, (method: string, path: string) => boolean>
> = {
  accounting: isJournalReadExempt,
}

/**
 * Is one product module effective for an organization? Exported so a service can enforce the suite
 * of the entity it is acting on when the route group is shared and the path cannot say which entity
 * it is (`SHARED_ROUTE_GROUPS`). Same entitlement port, same 403 shape as the gate.
 */
export async function isModuleEnabled(
  orgId: string,
  moduleKey: ProductModuleKey,
  port: EntitlementPort = createEntitlementPort(db)
): Promise<boolean> {
  try {
    return (await port.isModuleEffective(orgId, moduleKey)).effective
  } catch {
    // A failed entitlement read must not become a different error than the route's own checks.
    return true
  }
}

/**
 * The refusal is logged once per refusal with the organisation and the module keys in it (#1736).
 *
 * What it fires on, stated exactly because the comment here used to claim more than the code does:
 * every request where all of a route group's modules are disabled for that organisation. That
 * includes the state this exists for - a snapshot that resolved with no plan at all, which is what a
 * creation path that failed to attach a subscription produces - and it also includes an ordinary
 * organisation whose plan does not carry the module, or whose owner switched it off.
 *
 * So it is a per-refusal record, not an alarm, and the expected volume is the rate of refused
 * requests. The keys are what tell the two cases apart: the no-plan state refuses every key at once
 * on an organisation that has just been created, while a plan or a switch refuses the keys that
 * group gates. Without this line nobody can say which organisation a refusal bit; with it, the count
 * #1780's script takes afterwards has something to be checked against.
 */
export function logModuleRefusal(orgId: string, moduleKeys: readonly string[]): void {
  console.warn(
    JSON.stringify({
      event: "entitlement.module_refused",
      orgId,
      moduleKeys,
    })
  )
}

/** The one 403 body for a disabled module, so the gate and the services cannot drift. */
export function moduleNotEnabled(c: {
  json: (body: unknown, status: 403) => Response
}): Response {
  return c.json(
    {
      success: false as const,
      type: "domain",
      code: EntitlementErrorCode.MODULE_NOT_ENABLED,
      message: entitlementRefusalMessage(
        EntitlementErrorCode.MODULE_NOT_ENABLED,
        "This module is not enabled for this organization."
      ),
    },
    403
  )
}

/**
 * Does the request carry a locally verifiable access token? This mirrors the free half of
 * `requireAuth` (Bearer shape + HS256 verify, no database): a request that fails it is rejected
 * with 401 by the route's own auth before any database work, so the gate must not pay an
 * entitlement read — for a non-existent organization, a failed recompute transaction — in front
 * of that rejection (#2004). A token that verifies here can still be refused by `requireAuth`
 * for a revoked or expired session; that caller holds a signed token and is not the anonymous
 * amplification this guards.
 */
export const hasVerifiableAccessToken = (c: {
  req: { header: (name: string) => string | undefined }
}): boolean => {
  const authHeader = c.req.header("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false
  return verifyAccessToken(authHeader.slice(7).trim()) !== null
}

/**
 * Builds the middleware for one route group. Routes with no organization id in the path are left to
 * their own checks. A request with no verifiable access token is also left to the route's own
 * auth, which answers 401 for free; gating it first would pay an entitlement read (and, for an
 * organization id that does not exist, a failed recompute) on anonymous traffic (#2004). If the
 * entitlement read itself fails (for example an organization id that does not exist), the request
 * continues, because the route's own authentication and organization checks answer it, and the
 * gate must not turn them into a different error.
 */
export function createModuleGate(
  modules: readonly ProductModuleKey[],
  port: EntitlementPort = createEntitlementPort(db),
  isExempt?: (method: string, path: string) => boolean,
  isAuthenticated: (c: {
    req: { header: (name: string) => string | undefined }
  }) => boolean = hasVerifiableAccessToken
): MiddlewareHandler {
  return async (c, next) => {
    const orgId = ORG_PATH.exec(c.req.path)?.[1]
    if (!orgId) return next()
    if (!isAuthenticated(c)) return next()
    if (isExempt?.(c.req.method, c.req.path)) return next()
    for (const key of modules) {
      if (await isModuleEnabled(orgId, key, port)) return next()
    }
    logModuleRefusal(orgId, modules)
    return moduleNotEnabled(c)
  }
}
