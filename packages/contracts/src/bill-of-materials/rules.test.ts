import { describe, expect, it } from "vitest"
import { expectedCostLineAmountMinor, findBomCycle } from "./rules.js"

const graph = (entries: Record<string, string[]>) => new Map(Object.entries(entries))

describe("findBomCycle", () => {
  it("finds no cycle in a linear chain", () => {
    expect(findBomCycle(graph({ A: ["B"], B: ["C"] }), "A")).toBeNull()
    expect(findBomCycle(graph({}), "A")).toBeNull()
  })

  it("rejects a direct self component", () => {
    expect(findBomCycle(graph({ A: ["A"] }), "A")).toEqual(["A", "A"])
  })

  it("rejects a two-level cycle A uses B uses A", () => {
    expect(findBomCycle(graph({ A: ["B"], B: ["A"] }), "A")).toEqual(["A", "B", "A"])
  })

  it("rejects a three-level cycle A uses B uses C uses A", () => {
    expect(findBomCycle(graph({ A: ["B"], B: ["C"], C: ["A"] }), "A")).toEqual(["A", "B", "C", "A"])
  })

  it("walks every active BOM of a component item, not just the default", () => {
    // B has two active BOMs: components [X] (default) and [A] (non-default). The cycle comes through the second.
    expect(findBomCycle(graph({ A: ["B"], B: ["X", "A"] }), "A")).toEqual(["A", "B", "A"])
  })

  it("stops at the depth limit without reporting a deeper cycle", () => {
    const g: Record<string, string[]> = {}
    for (let i = 0; i < 12; i++) g[`I${i}`] = [`I${i + 1}`]
    g["I12"] = ["I0"]
    expect(findBomCycle(graph(g), "I0", 10)).toBeNull()
  })

  it("does not report a cycle that does not reach the output item", () => {
    expect(findBomCycle(graph({ A: ["B"], B: ["C"], C: ["D"] }), "A")).toBeNull()
  })
})

describe("expectedCostLineAmountMinor", () => {
  it("multiplies quantity and rate", () => {
    expect(expectedCostLineAmountMinor("2", "1500")).toBe("3000")
    expect(expectedCostLineAmountMinor("0.5", "1000")).toBe("500")
  })

  it("rounds half up to whole minor units", () => {
    expect(expectedCostLineAmountMinor("0.333333", "100")).toBe("33") // 33.3333 -> 33
    expect(expectedCostLineAmountMinor("0.005", "100")).toBe("1") // 0.5 -> 1
    expect(expectedCostLineAmountMinor("0.004", "100")).toBe("0") // 0.4 -> 0
  })

  it("returns null for malformed input", () => {
    expect(expectedCostLineAmountMinor("abc", "100")).toBeNull()
    expect(expectedCostLineAmountMinor("1", "-5")).toBeNull()
  })
})
