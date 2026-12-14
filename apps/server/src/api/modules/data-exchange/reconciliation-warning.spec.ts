import { describe, expect, it } from "vitest"
import type { ReconciliationRun } from "@avuny/contracts"
import { reconciliationJobWarnings } from "./reconciliation-warning.js"

const run = (status: ReconciliationRun["status"], mismatchCount = 0, notVerifiedCount = 0): ReconciliationRun =>
  ({ id: "r1", status, checkedAt: "2026-12-02T00:00:00.000Z", mismatchCount, notVerifiedCount }) as ReconciliationRun

describe("reconciliationJobWarnings", () => {
  it("no run, no warning", () => expect(reconciliationJobWarnings(null)).toEqual([]))
  it("passed gives no warning", () => expect(reconciliationJobWarnings(run("PASSED"))).toEqual([]))
  it("mismatch is a warning with counts", () => {
    const w = reconciliationJobWarnings(run("MISMATCH", 2, 1))
    expect(w).toHaveLength(1)
    expect(w[0]).toMatchObject({ code: "RECONCILIATION_MISMATCH", severity: "warning", params: { mismatch: 2, notVerified: 1, runId: "r1" } })
  })
  it("not verified is info only", () => {
    expect(reconciliationJobWarnings(run("NOT_VERIFIED", 0, 3))[0]).toMatchObject({ code: "RECONCILIATION_NOT_VERIFIED", severity: "info" })
  })
})
