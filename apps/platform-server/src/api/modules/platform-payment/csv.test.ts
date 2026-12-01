import { describe, expect, it } from "vitest"
import { buildCsv, csvCell } from "./csv.js"

describe("csv", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""')
    expect(csvCell("x\ny")).toBe('"x\ny"')
    expect(csvCell(null)).toBe("")
    expect(csvCell(12)).toBe("12")
  })
  it("neutralizes formula cells", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)")
    expect(csvCell("-1+2")).toBe("'-1+2")
    expect(csvCell("@x")).toBe("'@x")
  })
  it("joins rows with CRLF", () => {
    expect(buildCsv(["a", "b"], [[1, "x"]])).toBe("a,b\r\n1,x\r\n")
  })
})
