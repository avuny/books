import { describe, expect, it } from "vitest"
import { seedStage } from "./seed-stage.js"

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe("seedStage (#1031)", () => {
  it("fails deterministically, naming the stage, when a seed stage is slower than its budget", async () => {
    await expect(
      seedStage("backfillStarterFeatures", () => sleep(60), 20)
    ).rejects.toThrow(
      /Seed stage "backfillStarterFeatures" took \d+ ms, over its 20 ms budget/
    )
  })

  it("passes a stage inside its budget and returns what the stage returned", async () => {
    await expect(seedStage("syncSystemPlans", async () => 42, 1_000)).resolves.toBe(
      42
    )
  })

  it("does not swallow a stage that throws", async () => {
    await expect(
      seedStage("syncSystemPlans", async () => {
        throw new Error("seed exploded")
      })
    ).rejects.toThrow("seed exploded")
  })
})
