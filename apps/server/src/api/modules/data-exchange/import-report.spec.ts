import { describe, expect, it } from "vitest"
import { buildRejectedCsv, safeCell } from "./import-report.js"

describe("rejected rows CSV", () => {
  it("keeps the original columns and adds the error columns", () => {
    const csv = buildRejectedCsv(["name", "symbol"], [
      { cells: ["Kilogram", "kg"], issues: [{ field: "symbol", code: "IMPORT_DUPLICATE_IN_FILE" }] },
    ])
    expect(csv).toBe("name,symbol,error_code,error_message,field\r\nKilogram,kg,IMPORT_DUPLICATE_IN_FILE,IMPORT_DUPLICATE_IN_FILE,symbol\r\n")
  })
  it("quotes commas, quotes and newlines and honors the delimiter", () => {
    const csv = buildRejectedCsv(["a"], [{ cells: ['x,"y"\nz'], issues: [{ field: null, code: "C" }] }])
    expect(csv).toContain('"x,""y""\nz"')
    expect(buildRejectedCsv(["a", "b"], [], ";")).toBe("a;b;error_code;error_message;field\r\n")
  })
  it("neutralizes formulas", () => {
    expect(safeCell("=SUM(A1)")).toBe("'=SUM(A1)")
    expect(safeCell("-5")).toBe("'-5")
    expect(safeCell("plain")).toBe("plain")
  })
})
