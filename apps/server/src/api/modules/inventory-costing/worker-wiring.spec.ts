import { describe, expect, it } from "vitest"
import { COSTING_RECONCILIATION_CRON, createCostingScheduled } from "./worker-wiring.js"

describe("inventory costing scheduled reconciliation", () => {
  it("ignores other crons", async () => {
    const scheduled = createCostingScheduled(() => Promise.reject(new Error("must not run")))
    expect(await scheduled({ cron: "*/15 * * * *" })).toBe(false)
  })

  it("runs the check on the costing cron and reports ok", async () => {
    const scheduled = createCostingScheduled(async () => ({ checked: 3, failing: [] }))
    expect(await scheduled({ cron: COSTING_RECONCILIATION_CRON })).toBe(true)
  })

  it("runs the check and reports failing organizations without throwing", async () => {
    const scheduled = createCostingScheduled(async () => ({ checked: 2, failing: [{ orgId: "o1", invariants: ["I5"] }] }))
    expect(await scheduled({ cron: COSTING_RECONCILIATION_CRON })).toBe(true)
  })
})
