import { describe, expect, it } from "vitest"

import { publishGateState } from "./publish-gate"

const clean = {
  issues: [],
  contentHash: "a".repeat(64),
  pageCount: 4,
}

describe("publishGateState", () => {
  it("refuses to confirm a draft the rules reject, and carries the issues", () => {
    const state = publishGateState(
      {
        ...clean,
        issues: [{ rule: "LR1", path: "pages.home.blocks[0].headline.ar", message: "missing" }],
      },
      "b".repeat(64)
    )
    expect(state.kind).toBe("issues")
    if (state.kind === "issues") expect(state.issues).toHaveLength(1)
  })

  it("asks for a confirmation naming the page count and both hashes", () => {
    const state = publishGateState(clean, "b".repeat(64))
    expect(state).toEqual({
      kind: "confirm",
      contentHash: "a".repeat(64),
      pageCount: 4,
      liveHash: "b".repeat(64),
    })
  })

  it("names a first publish as such rather than inventing a live hash", () => {
    const state = publishGateState(clean, null)
    expect(state.kind).toBe("confirm")
    if (state.kind === "confirm") expect(state.liveHash).toBeNull()
  })
})
