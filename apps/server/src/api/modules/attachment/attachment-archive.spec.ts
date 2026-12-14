import { describe, expect, it } from "vitest"

import { packParts, safePathPart, uniquePath } from "./attachment-archive.js"

describe("archive helpers", () => {
  it("makes safe path parts", () => {
    expect(safePathPart("a/b\\c:d*e?f", "x")).toBe("a_b_c_d_e_f")
    expect(safePathPart("  ..hidden  ", "x")).toBe("hidden")
    expect(safePathPart("\u0000\u0001", "fallback")).toBe("fallback")
    expect(safePathPart("x".repeat(200), "x", 80)).toHaveLength(80)
  })
  it("keeps paths unique without changing the first one", () => {
    const used = new Set<string>()
    expect(uniquePath("Items/A/scan.pdf", used)).toBe("Items/A/scan.pdf")
    expect(uniquePath("Items/A/Scan.pdf", used)).toBe("Items/A/Scan (2).pdf")
    expect(uniquePath("Items/A/scan.pdf", used)).toBe("Items/A/scan (3).pdf")
    expect(uniquePath("Items/A/noext", used)).toBe("Items/A/noext")
    expect(uniquePath("Items/A/noext", used)).toBe("Items/A/noext (2)")
  })
  it("packs sizes into parts, in order, and gives a big file its own part", () => {
    expect(packParts([])).toEqual([])
    expect(packParts([5, 5, 5, 5], 10)).toEqual([
      { start: 0, end: 2, bytes: 10 },
      { start: 2, end: 4, bytes: 10 },
    ])
    expect(packParts([30, 1, 1], 10)).toEqual([
      { start: 0, end: 1, bytes: 30 },
      { start: 1, end: 3, bytes: 2 },
    ])
    expect(packParts([1, 30], 10)).toEqual([
      { start: 0, end: 1, bytes: 1 },
      { start: 1, end: 2, bytes: 30 },
    ])
  })
})
