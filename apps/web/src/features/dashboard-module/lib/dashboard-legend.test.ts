import { describe, expect, it } from "vitest"
import {
  legendMoveForKey,
  legendTargetIndex,
  toggleHiddenSeries,
} from "./dashboard-legend"

describe("legend keyboard rules", () => {
  it("maps arrows by visual direction", () => {
    expect(legendMoveForKey("ArrowRight", false)).toBe("next")
    expect(legendMoveForKey("ArrowLeft", false)).toBe("prev")
    expect(legendMoveForKey("ArrowRight", true)).toBe("prev")
    expect(legendMoveForKey("ArrowLeft", true)).toBe("next")
    expect(legendMoveForKey("Home", true)).toBe("first")
    expect(legendMoveForKey("End", false)).toBe("last")
    expect(legendMoveForKey("a", false)).toBeNull()
  })
  it("wraps focus", () => {
    expect(legendTargetIndex("next", 2, 3)).toBe(0)
    expect(legendTargetIndex("prev", 0, 3)).toBe(2)
    expect(legendTargetIndex("first", 2, 3)).toBe(0)
    expect(legendTargetIndex("last", 0, 3)).toBe(2)
  })
  it("toggles series and never hides the last one", () => {
    const all = ["a", "b"]
    expect(toggleHiddenSeries([], "a", all)).toEqual(["a"])
    expect(toggleHiddenSeries(["a"], "a", all)).toEqual([])
    expect(toggleHiddenSeries(["a"], "b", all)).toEqual(["a"])
  })
})
