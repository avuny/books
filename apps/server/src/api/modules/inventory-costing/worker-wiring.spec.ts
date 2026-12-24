import { describe, expect, it, vi } from "vitest"
import { COSTING_RECONCILIATION_CRON, createCostingScheduled } from "./worker-wiring.js"

describe("inventory costing scheduled reconciliation", () => {
  it("ignores other crons", async () => {
    const scheduled = createCostingScheduled(() => Promise.reject(new Error("must not run")))
    expect(await scheduled({ cron: "*/15 * * * *" })).toBe(false)
  })

  it("runs the check on the costing cron and reports ok with the stated state (#1640)", async () => {
    const lines: string[] = []
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => lines.push(line))
    try {
      const scheduled = createCostingScheduled(async () => ({
        state: "all-checked" as const,
        checked: 3,
        remaining: 0,
        failing: [],
        failedInvariants: [],
        skipped: [],
      }))
      expect(await scheduled({ cron: COSTING_RECONCILIATION_CRON })).toBe(true)
    } finally {
      spy.mockRestore()
    }
    expect(lines.map((l) => JSON.parse(l))).toEqual([
      { event: "inventory-costing.reconciliation.ok", state: "all-checked", checked: 3, remaining: 0, skipped: [] },
    ])
  })

  it("runs the check and reports failing organizations without throwing", async () => {
    const scheduled = createCostingScheduled(async () => ({
      state: "all-checked" as const,
      checked: 2,
      remaining: 0,
      failing: [{ orgId: "o1", invariants: ["I5" as const] }],
      failedInvariants: [],
      skipped: [],
    }))
    expect(await scheduled({ cron: COSTING_RECONCILIATION_CRON })).toBe(true)
  })

  it("a partial run logs checked and remaining, then throws (#1640)", async () => {
    const lines: string[] = []
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => lines.push(line))
    try {
      const scheduled = createCostingScheduled(async () => ({
        state: "partial" as const,
        checked: 0,
        remaining: 3,
        failing: [{ orgId: "o1", invariants: ["I2" as const] }],
        failedInvariants: [{ id: "I5" as const, reason: "Too many subrequests by single Worker invocation." }],
        skipped: [],
        reason: "I5: Too many subrequests by single Worker invocation.",
      }))
      await expect(scheduled({ cron: COSTING_RECONCILIATION_CRON })).rejects.toThrow("partial: checked 0, remaining 3")
    } finally {
      spy.mockRestore()
    }
    expect(lines.map((l) => JSON.parse(l))).toEqual([
      {
        event: "inventory-costing.reconciliation.partial",
        state: "partial",
        checked: 0,
        remaining: 3,
        failing: [{ orgId: "o1", invariants: ["I2"] }],
        failedInvariants: [{ id: "I5", reason: "Too many subrequests by single Worker invocation." }],
        skipped: [],
        reason: "I5: Too many subrequests by single Worker invocation.",
      },
    ])
  })

  it("a failed run logs the reason, then throws (#1640)", async () => {
    const lines: string[] = []
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => lines.push(line))
    try {
      const scheduled = createCostingScheduled(async () => ({
        state: "failed" as const,
        checked: 0,
        remaining: null,
        failing: [],
        failedInvariants: [],
        skipped: [],
        reason: "database unavailable",
      }))
      await expect(scheduled({ cron: COSTING_RECONCILIATION_CRON })).rejects.toThrow("failed: database unavailable")
    } finally {
      spy.mockRestore()
    }
    expect(lines.map((l) => JSON.parse(l))).toEqual([
      {
        event: "inventory-costing.reconciliation.crashed",
        state: "failed",
        checked: 0,
        remaining: null,
        failing: [],
        failedInvariants: [],
        skipped: [],
        reason: "database unavailable",
      },
    ])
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
        state: "failed",
        checked: 0,
        remaining: null,
        reason: "Too many subrequests by single Worker invocation.",
      },
    ])
  })
})
