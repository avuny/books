import { describe, expect, it } from "vitest"
import { buildWorkbook, buildXlsx, sheetNames, columnName, crc32, excelSerial } from "./export-xlsx.js"
import type { ExportColumn } from "./export-format.js"

/** Reads the stored entries of a ZIP by its central directory. */
function entries(zip: Buffer): Record<string, string> {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  const count = zip.readUInt16LE(end + 10)
  let p = zip.readUInt32LE(end + 16)
  const out: Record<string, string> = {}
  for (let i = 0; i < count; i++) {
    const size = zip.readUInt32LE(p + 24)
    const nameLen = zip.readUInt16LE(p + 28)
    const local = zip.readUInt32LE(p + 42)
    const crc = zip.readUInt32LE(p + 16)
    const name = zip.subarray(p + 46, p + 46 + nameLen).toString("utf8")
    const dataStart = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const data = zip.subarray(dataStart, dataStart + size)
    expect(crc32(data)).toBe(crc)
    out[name] = data.toString("utf8")
    p += 46 + nameLen
  }
  return out
}

const cols: ExportColumn[] = [
  { key: "name", header: "Name", type: "text" },
  { key: "qty", header: "Qty", type: "decimal" },
  { key: "on", header: "Active", type: "boolean" },
  { key: "d", header: "Date", type: "date" },
]

describe("buildXlsx", () => {
  it("writes the package parts, a frozen header, real numbers, booleans and dates", () => {
    const files = entries(buildXlsx(cols, [{ name: "Box", qty: "-1.50", on: true, d: "2026-11-29T10:00:00Z" }]))
    expect(Object.keys(files).sort()).toEqual(
      ["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml"].sort()
    )
    const sheet = files["xl/worksheets/sheet1.xml"]!
    expect(sheet).toContain('state="frozen"')
    expect(sheet).toContain('<c r="B2"><v>-1.50</v></c>')
    expect(sheet).toContain('<c r="C2" t="b"><v>1</v></c>')
    expect(sheet).toContain(`<c r="D2" s="1"><v>${excelSerial(new Date("2026-11-29T00:00:00Z"))}</v></c>`)
    expect(excelSerial(new Date("2026-11-29T00:00:00Z"))).toBe(46355)
  })

  it("neutralizes formulas in text cells (AC8) and escapes XML", () => {
    const sheet = entries(buildXlsx(cols, [{ name: "=SUM(A1)", qty: null, on: false, d: null }, { name: "a<b>&\"c\"", qty: "x", on: false, d: null }]))["xl/worksheets/sheet1.xml"]!
    expect(sheet).toContain("<t xml:space=\"preserve\">'=SUM(A1)</t>")
    expect(sheet).toContain("a&lt;b&gt;&amp;&quot;c&quot;")
    // a number column holding text is text, and a formula-looking one is neutralized
    expect(sheet).toContain('<c r="B3" t="inlineStr"><is><t xml:space="preserve">x</t></is></c>')
  })

  it("keeps Arabic text and names columns past Z", () => {
    const sheet = entries(buildXlsx([{ key: "a", header: "الاسم", type: "text" }], [{ a: "وحدة" }]))["xl/worksheets/sheet1.xml"]!
    expect(sheet).toContain("الاسم")
    expect(sheet).toContain("وحدة")
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"])
  })
})

describe("buildWorkbook", () => {
  it("writes one sheet per entity with unique, valid names and optional right-to-left view", () => {
    const zip = buildWorkbook(
      [
        { name: "Items", columns: cols, rows: [{ name: "قلم", qty: "2", on: false, d: "2026-01-02" }] },
        { name: "items", columns: cols, rows: [{ name: "=cmd", qty: "x", on: true, d: "bad" }] },
      ],
      { rtl: true }
    )
    const files = entries(zip)
    expect(files["xl/workbook.xml"]).toContain('name="Items"')
    expect(files["xl/workbook.xml"]).toContain('name="items_2"')
    expect(files["[Content_Types].xml"]).toContain("sheet2.xml")
    expect(files["xl/worksheets/sheet1.xml"]).toContain("قلم")
    expect(files["xl/worksheets/sheet1.xml"]).toContain('rightToLeft="1"')
    expect(files["xl/worksheets/sheet2.xml"]).toContain("&apos;=cmd".replace("&apos;", "'"))
  })
  it("cleans sheet names", () => {
    expect(sheetNames(["a/b:c", "x".repeat(40), ""])).toEqual(["abc", "x".repeat(31), "Sheet"])
  })
})
