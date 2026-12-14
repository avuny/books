import { describe, expect, it, vi } from "vitest"
import { ASSEMBLY_RECONCILIATION_CRON, createAssemblyScheduled } from "./worker-wiring.js"

describe("assembly order scheduled reconciliation", () => {
  it("ignores other crons", async () => {
    const scheduled = createAssemblyScheduled(() => Promise.reject(new Error("must not run")))
    expect(await scheduled({ cron: "*/15 * * * *" })).toBe(false)
    expect(await scheduled({ cron: "47 3 * * *" })).toBe(false)
  })

  it("runs the check on its own cron and reports ok", async () => {
    const scheduled = createAssemblyScheduled(async () => ({ checked: 4, failing: [] }))
    expect(await scheduled({ cron: ASSEMBLY_RECONCILIATION_CRON })).toBe(true)
  })

  it("logs a failed run and throws so the alert path sees it", async () => {
    const lines: string[] = []
    const logSpy = vi.spyOn(console, "log").mockImplementation((line: string) => {
      lines.push(line)
    })
    try {
      const scheduled = createAssemblyScheduled(async () => ({
        checked: 2,
        failing: [{ orgId: "o1", invariants: ["I1", "I5"] }],
      }))
      // The ops log pull only looks at Workers outcomes, so a failed run has to leave the invocation
      // unsuccessful; the structured line stays for the organization and invariant ids.
      await expect(scheduled({ cron: ASSEMBLY_RECONCILIATION_CRON })).rejects.toThrow(
        "assembly reconciliation failed: o1 I1,I5 (checked 2)"
      )
      const events = lines.map((line) => JSON.parse(line))
      expect(events).toEqual([
        {
          event: "assembly-order.reconciliation.failed",
          checked: 2,
          failing: [{ orgId: "o1", invariants: ["I1", "I5"] }],
        },
      ])
    } finally {
      logSpy.mockRestore()
    }
  })

  it("does not swallow a check that throws: the worker retries on the next cron", async () => {
    const scheduled = createAssemblyScheduled(async () => {
      throw new Error("database unavailable")
    })
    await expect(scheduled({ cron: ASSEMBLY_RECONCILIATION_CRON })).rejects.toThrow("database unavailable")
  })
})
