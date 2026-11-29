import { describe, expect, it } from "vitest"
import { nextCronRun, parseCron, validateCron } from "./cron.js"

const at = (s: string) => new Date(`${s}Z`)

describe("cron", () => {
  it("parses and rejects", () => {
    expect(parseCron("*/5 * * * *")).not.toBeNull()
    expect(parseCron("0 3 * * 1-5")).not.toBeNull()
    expect(parseCron("61 * * * *")).toBeNull()
    expect(parseCron("* * *")).toBeNull()
    expect(parseCron("a b c d e")).toBeNull()
  })
  it("finds the next run strictly after", () => {
    expect(nextCronRun("*/5 * * * *", at("2026-11-29T10:00:00"))).toEqual(
      at("2026-11-29T10:05:00")
    )
    expect(nextCronRun("*/5 * * * *", at("2026-11-29T10:03:30"))).toEqual(
      at("2026-11-29T10:05:00")
    )
    expect(nextCronRun("0 3 * * *", at("2026-11-29T10:00:00"))).toEqual(
      at("2026-11-30T03:00:00")
    )
    expect(nextCronRun("30 8 1 * *", at("2026-11-29T10:00:00"))).toEqual(
      at("2026-12-01T08:30:00")
    )
  })
  it("honours day of week", () => {
    // 2026-11-29 is a Sunday; next Monday 09:00 is 2026-11-30.
    expect(nextCronRun("0 9 * * 1", at("2026-11-29T10:00:00"))).toEqual(
      at("2026-11-30T09:00:00")
    )
  })
  it("enforces the minimum interval", () => {
    expect(validateCron("*/5 * * * *")).toBe(true)
    expect(validateCron("*/2 * * * *")).toBe(false)
    expect(validateCron("* * * * *")).toBe(false)
    expect(validateCron("0 * * * *")).toBe(true)
    expect(validateCron("nonsense")).toBe(false)
  })
})
