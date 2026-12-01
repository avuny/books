import { describe, expect, it } from "vitest"
import { canDisable } from "./can-disable.js"

const base = {
  key: "feature.x",
  touches: "none" as const,
  enabledDependents: [],
  draftCount: 0,
}

describe("canDisable", () => {
  it("allows a clean feature", () => {
    expect(canDisable(base)).toEqual({ ok: true })
  })
  it("returns every blocker, not just the first", () => {
    const r = canDisable({
      ...base,
      touches: "structural",
      usedCount: 2,
      draftCount: 3,
      enabledDependents: ["feature.y"],
    })
    expect(r.ok).toBe(false)
    if (!r.ok)
      expect(r.blockers.map((b) => b.code)).toEqual([
        "FEATURE_IN_USE",
        "FEATURE_HAS_DRAFTS",
        "FEATURE_HAS_DEPENDENTS",
      ])
  })
  it("never disables an irreversible feature", () => {
    const r = canDisable({ ...base, touches: "irreversible" })
    expect(r.ok).toBe(false)
  })
  it("reports a one-way lock with its reason", () => {
    const r = canDisable({ ...base, lockedReason: "second warehouse exists" })
    expect(r).toEqual({
      ok: false,
      blockers: [
        {
          code: "FEATURE_LOCKED_IN_USE",
          key: "feature.x",
          reason: "second warehouse exists",
        },
      ],
    })
  })
  it("ignores usedCount for non-structural classes", () => {
    expect(
      canDisable({ ...base, touches: "new_documents", usedCount: 5 })
    ).toEqual({ ok: true })
  })
})
