import { describe, expect, it } from "vitest"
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

  it("runs the check and reports failing organizations without throwing", async () => {
    const scheduled = createAssemblyScheduled(async () => ({
      checked: 2,
      failing: [{ orgId: "o1", invariants: ["I1", "I5"] }],
    }))
    expect(await scheduled({ cron: ASSEMBLY_RECONCILIATION_CRON })).toBe(true)
  })

  it("does not swallow a check that throws: the worker retries on the next cron", async () => {
    const scheduled = createAssemblyScheduled(async () => {
      throw new Error("database unavailable")
    })
    await expect(scheduled({ cron: ASSEMBLY_RECONCILIATION_CRON })).rejects.toThrow("database unavailable")
  })
})
