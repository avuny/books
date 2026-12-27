import { describe, expect, it, vi } from "vitest"

import { createLifecycleScheduled, LIFECYCLE_SWEEP_CRON } from "./worker-wiring.js"

const ok = {
  trialsEnded: 2,
  periodsEnded: 0,
  graceExpired: 1,
  errors: [] as { subscriptionId: string; error: string }[],
}

describe("the books worker runs the lifecycle sweep (#2239)", () => {
  it("runs on the quarter-hour tick and on nothing else", async () => {
    const sweep = vi.fn(async () => ok)
    const scheduled = createLifecycleScheduled(sweep)

    await scheduled({ cron: "47 3 * * *" })
    await scheduled({ cron: "13 4 * * *" })
    await scheduled({ cron: "17 3 * * *" })
    expect(sweep).not.toHaveBeenCalled()

    await scheduled({ cron: LIFECYCLE_SWEEP_CRON })
    expect(sweep).toHaveBeenCalledTimes(1)
  })

  it("never claims the cron, so the data-exchange jobs still run after it", async () => {
    const scheduled = createLifecycleScheduled(async () => ok)
    // `undefined`, not `false`: the Worker chains on the next handler regardless.
    expect(await scheduled({ cron: LIFECYCLE_SWEEP_CRON })).toBeUndefined()
  })

  it("logs one structured line with the counts and does not throw on a clean run", async () => {
    const lines: string[] = []
    const logSpy = vi.spyOn(console, "log").mockImplementation((line: string) => {
      lines.push(line)
    })
    try {
      await createLifecycleScheduled(async () => ok)({ cron: LIFECYCLE_SWEEP_CRON })
    } finally {
      logSpy.mockRestore()
    }
    expect(lines).toHaveLength(1)
    expect(JSON.parse(lines[0]!)).toEqual({
      event: "entitlement.lifecycle_sweep.ok",
      trialsEnded: 2,
      periodsEnded: 0,
      graceExpired: 1,
      failed: 0,
    })
  })

  it("throws after logging when a subscription failed, so the alert path sees it", async () => {
    const lines: string[] = []
    const logSpy = vi.spyOn(console, "log").mockImplementation((line: string) => {
      lines.push(line)
    })
    try {
      await expect(
        createLifecycleScheduled(async () => ({
          ...ok,
          errors: [{ subscriptionId: "sub_1", error: "boom" }],
        }))({ cron: LIFECYCLE_SWEEP_CRON })
      ).rejects.toThrow(/1 subscription\(s\) failed/)
    } finally {
      logSpy.mockRestore()
    }
    expect(JSON.parse(lines[0]!).event).toBe("entitlement.lifecycle_sweep.failed")
    expect(JSON.parse(lines[0]!).failed).toBe(1)
  })

  it("throws when the sweep itself crashes, with a line saying so", async () => {
    const lines: string[] = []
    const logSpy = vi.spyOn(console, "log").mockImplementation((line: string) => {
      lines.push(line)
    })
    try {
      await expect(
        createLifecycleScheduled(async () => {
          throw new Error("db down")
        })({ cron: LIFECYCLE_SWEEP_CRON })
      ).rejects.toThrow("db down")
    } finally {
      logSpy.mockRestore()
    }
    expect(JSON.parse(lines[0]!).event).toBe("entitlement.lifecycle_sweep.crashed")
  })
})
