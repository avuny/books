import { describe, expect, it } from "vitest"
import { RECONCILIATION_MAX_ROWS } from "@avuny/contracts"
import { createStockReconciliationMethods } from "./stock-reconciliation.service.js"

const make = (createdCount: number) => {
  const inserted: unknown[] = []
  let listed = 0
  const methods = createStockReconciliationMethods({
    repo: { listRowsAfter: async () => { listed++; return [] } } as never,
    can: async () => true,
    loadVisible: async () => ({ ok: true, job: { entity: "item_opening_stock", status: "COMPLETED", createdCount } }) as never,
    postedOpening: async () => new Map(),
    reconciliation: {
      insertRun: async (run) => { inserted.push(run); return { id: "r", ...run, lines: [] } as never },
      latestRun: async () => null,
    },
  })
  return { methods, inserted, listed: () => listed }
}

describe("verifyImportReconciliation row cap", () => {
  it("stores NOT_VERIFIED with ROWS_OVER_LIMIT above the cap and reads no rows", async () => {
    const t = make(RECONCILIATION_MAX_ROWS + 1)
    const r = await t.methods.verifyImportReconciliation("u", "o", "j")
    expect(r.success).toBe(true)
    expect(t.listed()).toBe(0)
    expect(t.inserted).toHaveLength(1)
    expect(t.inserted[0]).toMatchObject({ status: "NOT_VERIFIED", rowsChecked: 0, lines: [{ state: "NOT_VERIFIED", reason: "ROWS_OVER_LIMIT" }] })
  })
  it("checks normally at the cap", async () => {
    const t = make(RECONCILIATION_MAX_ROWS)
    await t.methods.verifyImportReconciliation("u", "o", "j")
    expect(t.listed()).toBe(1)
  })
})
