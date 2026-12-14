import { describe, expect, it } from "vitest"
import { analyzeRows } from "./import-analysis.js"

describe("analyzeRows", () => {
  it("infers types and samples", () => {
    const a = analyzeRows(
      ["name", "qty", "price", "since", "active", "note"],
      [
        ["Pen", "3", "1.50", "2026-01-02", "yes", ""],
        ["Ink", "10", "2", "2026-02-03", "no", ""],
      ],
      2
    )
    expect(a.columns.map((c) => c.type)).toEqual(["text", "integer", "decimal", "date", "boolean", "empty"])
    expect(a.columns[0]!.samples).toEqual(["Pen", "Ink"])
    expect(a.warnings.map((w) => w.code)).toEqual(["IMPORT_COLUMN_EMPTY"])
  })
  it("treats 0 and 1 as integers, not booleans", () => {
    expect(analyzeRows(["a"], [["0"], ["1"]], 2).columns[0]!.type).toBe("integer")
  })
  it("mixed types fall back to text", () => {
    expect(analyzeRows(["a"], [["1"], ["x"]], 2).columns[0]!.type).toBe("text")
  })
  it("flags duplicate and empty headers and ragged rows", () => {
    const a = analyzeRows(["A", "a", ""], [["1", "2"], ["1", "2", "3", "4"]], 2)
    const codes = a.warnings.map((w) => w.code)
    expect(codes).toContain("IMPORT_HEADER_DUPLICATE")
    expect(codes).toContain("IMPORT_HEADER_EMPTY")
    expect(codes).toContain("IMPORT_ROW_SHORT")
    expect(codes).toContain("IMPORT_ROW_LONG")
  })
  it("keeps leading zeros as text-like integers without altering samples", () => {
    expect(analyzeRows(["sku"], [["00123"]], 1).columns[0]!.samples).toEqual(["00123"])
  })
})
