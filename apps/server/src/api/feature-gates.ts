import { EntitlementErrorCode } from "@avuny/contracts/entitlement"
import { warehouses, and, eq } from "@avuny/db"
import { getEntitlementSnapshot, isFeatureEffective } from "@avuny/entitlements"
import { count } from "drizzle-orm"
import type { MiddlewareHandler } from "hono"

import { db as defaultDb } from "./db.js"

/**
 * Multi-warehouse (FEATURES-SPEC 5.1). Without `feature.multi_warehouse` an organization has its one
 * physical warehouse. Creating another physical one is refused: `FEATURE_NOT_IN_PLAN` when the plan
 * lacks the feature, `FEATURE_OFF` when the owner has not switched it on. Reads, the existing
 * warehouses and virtual warehouses are untouched. No warehouse service change: this is a route
 * middleware, like the documents limit.
 */
export const MULTI_WAREHOUSE_KEY = "feature.multi_warehouse"

const CREATE_ROUTE =
  /\/warehouse\/organizations\/([0-9a-f-]{36})\/warehouses\/?$/i

export function matchWarehouseCreate(
  method: string,
  path: string
): string | null {
  if (method !== "POST") return null
  return CREATE_ROUTE.exec(path)?.[1] ?? null
}

export function createMultiWarehouseGate(
  db: typeof defaultDb = defaultDb
): MiddlewareHandler {
  return async (c, next) => {
    const orgId = matchWarehouseCreate(c.req.method, c.req.path)
    if (!orgId) return next()

    let type: unknown
    try {
      type = ((await c.req.json()) as { type?: unknown }).type
    } catch {
      return next()
    }
    // Only a physical warehouse counts. The route validates the body itself.
    if (type === "virtual") return next()

    let refuse: "FEATURE_NOT_IN_PLAN" | "FEATURE_OFF" | null = null
    try {
      const snapshot = await getEntitlementSnapshot(db, orgId)
      const state = isFeatureEffective(snapshot, MULTI_WAREHOUSE_KEY)
      if (!state.effective) {
        const [row] = await db
          .select({ n: count() })
          .from(warehouses)
          .where(
            and(
              eq(warehouses.orgId, orgId),
              eq(warehouses.type, "physical"),
              eq(warehouses.isSystem, false)
            )
          )
        // The first physical warehouse is always allowed.
        if ((row?.n ?? 0) >= 1)
          refuse =
            state.reason === "off"
              ? EntitlementErrorCode.FEATURE_OFF
              : EntitlementErrorCode.FEATURE_NOT_IN_PLAN
      }
    } catch {
      return next()
    }
    if (refuse) {
      return c.json(
        {
          success: false as const,
          type: "domain",
          code: refuse,
          message:
            refuse === "FEATURE_OFF"
              ? "Multiple warehouses are switched off. Switch the feature on in Settings."
              : "Multiple warehouses are not part of your plan.",
        },
        403
      )
    }
    return next()
  }
}
