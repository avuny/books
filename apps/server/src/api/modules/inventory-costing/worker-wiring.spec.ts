import { describe, expect, it, vi } from "vitest"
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

  it("a crash leaves a recorded crashed line and still throws (#1640)", async () => {
    const lines: string[] = []
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => lines.push(line))
    try {
      const scheduled = createCostingScheduled(async () => {
        throw new Error("Too many subrequests by single Worker invocation.")
      })
      await expect(scheduled({ cron: COSTING_RECONCILIATION_CRON })).rejects.toThrow("Too many subrequests")
    } finally {
      spy.mockRestore()
    }
    expect(lines.map((l) => JSON.parse(l))).toEqual([
      {
        event: "inventory-costing.reconciliation.crashed",
        error: "Too many subrequests by single Worker invocation.",
      },
    ])
  })
})
