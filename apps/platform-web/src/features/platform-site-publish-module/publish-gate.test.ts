import { describe, expect, it } from "vitest"

import { checkOutcome, publishGateState } from "./publish-gate"

const clean = {
  issues: [],
  contentHash: "a".repeat(64),
  pageCount: 4,
  liveContentHash: "b".repeat(64),
}

describe("publishGateState", () => {
  it("refuses to confirm a draft the rules reject, and carries the issues", () => {
    const state = publishGateState({
      ...clean,
      issues: [
        { rule: "LR1", path: "pages.home.slug.ar", message: "missing" },
      ],
    })
    expect(state.kind).toBe("issues")
    if (state.kind === "issues") expect(state.issues).toHaveLength(1)
  })

  it("asks for a confirmation naming the page count and both hashes", () => {
    expect(publishGateState(clean)).toEqual({
      kind: "confirm",
      contentHash: "a".repeat(64),
      pageCount: 4,
      liveHash: "b".repeat(64),
    })
  })

  it("names a first publish as such, from the answer rather than from the version list", () => {
    // The live hash comes in the check's own answer. Reading it from the panel's version list let a
    // confirmation say "nothing is live yet" about a published site while that list was loading.
    const state = publishGateState({ ...clean, liveContentHash: null })
    expect(state.kind).toBe("confirm")
    if (state.kind === "confirm") expect(state.liveHash).toBeNull()
  })
})

describe("checkOutcome", () => {
  it("treats a response with no body as an error, not as an empty confirmation", () => {
    expect(checkOutcome(undefined)).toEqual({ kind: "error" })
  })

  it("passes a real response through to the gate", () => {
    expect(checkOutcome(clean)).toMatchObject({ kind: "confirm", pageCount: 4 })
    expect(
      checkOutcome({
        ...clean,
        issues: [{ rule: "LR1", path: "p", message: "m" }],
      })
    ).toMatchObject({ kind: "issues" })
  })
})
