import { describe, expect, it } from "vitest"

import { moveItem } from "./site-settings-order"

describe("moveItem", () => {
  const items = ["a", "b", "c"]

  it("moves an item up and down", () => {
    expect(moveItem(items, 2, 0)).toEqual(["c", "a", "b"])
    expect(moveItem(items, 0, 2)).toEqual(["b", "c", "a"])
    expect(moveItem(items, 1, 2)).toEqual(["a", "c", "b"])
  })

  it("leaves the list alone for a no-op or an out-of-range move", () => {
    expect(moveItem(items, 1, 1)).toEqual(items)
    expect(moveItem(items, 0, -1)).toEqual(items)
    expect(moveItem(items, 2, 3)).toEqual(items)
    expect(moveItem(items, 5, 0)).toEqual(items)
  })

  it("never mutates the list it was given", () => {
    const original = [...items]
    moveItem(original, 0, 2)
    expect(original).toEqual(items)
  })
})
