/**
 * #1702 — the pos-sale routes that take a sale id must name it the same way.
 *
 * `cancel` says `{posSaleId}`; `advance` and `receipt` say `{saleId}`. The parameter name is part of the
 * generated client, so it reaches callers as a type and every call site that touches all three has to
 * switch vocabulary mid-flow. This pins the canonical name by operationId, so the rename lands without
 * editing the test and any later route that drifts from it fails here.
 */
import { describe, expect, it } from "vitest"
import { advancePosSaleRoute } from "./hono-routes/advance-pos-sale.route.js"
import { readPosSaleRoutes } from "./hono-routes/read-pos-sale.routes.js"
import { cancelPosSaleRoute } from "./hono-routes/cancel-pos-sale.route.js"

const noop = (() => undefined) as never
const deps = { service: {} as never, requireAuth: noop, requirePermission: (() => noop) as never }

/** operationId -> the path parameter that carries the sale id. */
function saleParamByOperation(): Map<string, string> {
  const found = new Map<string, string>()
  for (const router of [advancePosSaleRoute(deps), readPosSaleRoutes(deps), cancelPosSaleRoute(deps)]) {
    const doc = router.getOpenAPIDocument({ openapi: "3.0.0", info: { title: "t", version: "1" } }) as unknown as {
      paths: Record<string, Record<string, { operationId?: string }>>
    }
    for (const [path, item] of Object.entries(doc.paths)) {
      const param = /\/pos-sales\/\{([^}]+)\}/.exec(path)?.[1]
      for (const op of Object.values(item)) {
        if (op?.operationId && param) found.set(op.operationId, param)
      }
    }
  }
  return found
}

describe("pos-sale route sale-id parameter (#1702)", () => {
  it("covers exactly the three routes that take a sale id", () => {
    expect([...saleParamByOperation().keys()].sort()).toEqual([
      "advancePosSale",
      "cancelPosSale",
      "getPosSaleReceipt",
    ])
  })

  it("names that parameter posSaleId on all three", () => {
    expect(Object.fromEntries(saleParamByOperation())).toEqual({
      advancePosSale: "posSaleId",
      cancelPosSale: "posSaleId",
      getPosSaleReceipt: "posSaleId",
    })
  })
})
