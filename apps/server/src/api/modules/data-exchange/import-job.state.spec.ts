import { describe, expect, it } from "vitest"
import { IMPORT_JOB_STATUSES } from "@avuny/contracts"
import { canTransition, isFinalStatus, statusesAllowingTransitionTo } from "./import-job.state.js"

describe("import job state machine", () => {
  it("follows the happy path", () => {
    const path = ["UPLOADED", "ANALYZED", "MAPPED", "VALIDATING", "READY", "PROCESSING", "COMPLETED"] as const
    for (let i = 0; i < path.length - 1; i++) expect(canTransition(path[i]!, path[i + 1]!)).toBe(true)
  })

  it("goes back to MAPPED after a mapping or option change", () => {
    expect(canTransition("READY", "MAPPED")).toBe(true)
    expect(canTransition("VALIDATING", "MAPPED")).toBe(true)
    expect(canTransition("MAPPED", "MAPPED")).toBe(true)
  })

  it("cannot skip validation or start from an early state", () => {
    expect(canTransition("MAPPED", "PROCESSING")).toBe(false)
    expect(canTransition("ANALYZED", "READY")).toBe(false)
    expect(canTransition("UPLOADED", "PROCESSING")).toBe(false)
  })

  it("lets any open job be cancelled, but never a final one", () => {
    for (const s of IMPORT_JOB_STATUSES) {
      expect(canTransition(s, "CANCELLED")).toBe(!isFinalStatus(s))
    }
    expect(canTransition("CANCELLED", "PROCESSING")).toBe(false)
    expect(canTransition("COMPLETED", "CANCELLED")).toBe(false)
  })

  it("pauses and resumes a processing job", () => {
    expect(canTransition("PROCESSING", "PAUSED")).toBe(true)
    expect(canTransition("PAUSED", "PROCESSING")).toBe(true)
  })

  it("computes the compare-and-set guard for entering PROCESSING", () => {
    expect(statusesAllowingTransitionTo("PROCESSING").sort()).toEqual(
      ["COMPLETED_WITH_ERRORS", "FAILED", "PAUSED", "READY"].sort()
    )
  })
})
