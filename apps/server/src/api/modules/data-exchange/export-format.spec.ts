import { describe, expect, it } from "vitest"
import { buildCsv, buildJson, buildNdjson, exportFileName, formatValue, type ExportColumn } from "./export-format.js"

const cols: ExportColumn[] = [
  { key: "name", header: "Name", type: "text" },
  { key: "qty", header: "Qty", type: "decimal" },
  { key: "on", header: "Active", type: "boolean" },
  { key: "d", header: "Date", type: "date" },
]

describe("CSV", () => {
  it("writes BOM, header and CRLF by default", () => {
    const out = buildCsv(cols, [{ name: "Box", qty: "1.500000", on: true, d: "2026-11-29T10:00:00Z" }])
    expect(out).toBe("\uFEFFName,Qty,Active,Date\r\nBox,1.500000,true,2026-11-29\r\n")
  })

  it("neutralizes formula characters in text cells (AC8) but keeps real numbers", () => {
    const out = buildCsv(cols, [
      { name: "=1+1", qty: "-5", on: false, d: null },
      { name: "+x", qty: "2", on: false, d: null },
      { name: "-x", qty: "2", on: false, d: null },
      { name: "@x", qty: "2", on: false, d: null },
      { name: "\tx", qty: "2", on: false, d: null },
      { name: "\rx", qty: "2", on: false, d: null },
    ], { delimiter: ",", bom: false, lineEnding: "lf", quoteAll: false })
    const lines = out.split("\n")
    expect(lines[1]).toBe("'=1+1,-5,false,")
    expect(lines[2]).toBe("'+x,2,false,")
    expect(lines[3]).toBe("'-x,2,false,")
    expect(lines[4]).toBe("'@x,2,false,")
    expect(out).toContain("'\tx,2,false,") // tab is not quoted
    expect(out).toContain("\"'\rx\"") // CR forces quoting
  })

  it("neutralizes headers too", () => {
    expect(buildCsv([{ key: "a", header: "=bad", type: "text" }], [], { delimiter: ",", bom: false, lineEnding: "lf", quoteAll: false })).toBe("'=bad\n")
  })

  it("quotes delimiters, quotes and newlines, and supports semicolon, tab and quote-all", () => {
    const c: ExportColumn[] = [{ key: "a", header: "A", type: "text" }]
    expect(buildCsv(c, [{ a: 'x,"y"\nz' }], { delimiter: ",", bom: false, lineEnding: "lf", quoteAll: false })).toBe('A\n"x,""y""\nz"\n')
    expect(buildCsv(c, [{ a: "a;b" }], { delimiter: ";", bom: false, lineEnding: "lf", quoteAll: false })).toBe('A\n"a;b"\n')
    expect(buildCsv(c, [{ a: "q" }], { delimiter: "\t", bom: false, lineEnding: "lf", quoteAll: true })).toBe('"A"\n"q"\n')
  })

  it("keeps Arabic text as is", () => {
    const c: ExportColumn[] = [{ key: "a", header: "الاسم", type: "text" }]
    expect(buildCsv(c, [{ a: "وحدة" }], { delimiter: ",", bom: false, lineEnding: "lf", quoteAll: false })).toBe("الاسم\nوحدة\n")
  })
})

describe("formatValue", () => {
  it("formats booleans, dates and decimals by option", () => {
    expect(formatValue(true, "boolean", { booleans: "yes_no", dates: "iso", decimalComma: false })).toBe("yes")
    expect(formatValue(false, "boolean", { booleans: "one_zero", dates: "iso", decimalComma: false })).toBe("0")
    expect(formatValue("2026-03-04", "date", { booleans: "true_false", dates: "dmy", decimalComma: false })).toBe("04/03/2026")
    expect(formatValue("2026-03-04", "date", { booleans: "true_false", dates: "mdy", decimalComma: false })).toBe("03/04/2026")
    expect(formatValue("12.50", "decimal", { booleans: "true_false", dates: "iso", decimalComma: true })).toBe("12,50")
    expect(formatValue(null, "text")).toBe("")
  })
})

describe("JSON", () => {
  it("uses null, ISO dates and decimal strings", () => {
    const rows = [{ name: "A", qty: "2.5", on: true, d: "2026-11-29T10:00:00Z" }, { name: "B", qty: null, on: false, d: null }]
    expect(JSON.parse(buildJson(cols, rows))).toEqual([
      { Name: "A", Qty: "2.5", Active: true, Date: "2026-11-29" },
      { Name: "B", Qty: null, Active: false, Date: null },
    ])
    expect(buildNdjson(cols, rows).split("\n").filter(Boolean)).toHaveLength(2)
  })

  it("does not neutralize JSON text", () => {
    expect(JSON.parse(buildJson([{ key: "a", header: "a", type: "text" }], [{ a: "=1" }]))).toEqual([{ a: "=1" }])
  })
})

describe("exportFileName", () => {
  it("builds a sanitized name", () => {
    expect(exportFileName("unit/../x", "csv", new Date("2026-11-29T09:05:00Z"))).toBe("unitx-20261129-0905.csv")
  })
})
