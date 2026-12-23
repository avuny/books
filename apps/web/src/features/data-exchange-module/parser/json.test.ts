import { describe, expect, it } from "vitest"
import { parseJsonBytes } from "./json.js"

const settings = {
  format: "json",
  encoding: "utf-8",
  delimiter: ",",
  quote: '"',
  headerRow: 1,
} as never
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v))

describe("parseJsonBytes", () => {
  it("reads an array of flat objects", () => {
    const p = parseJsonBytes(
      bytes([
        { sku: "A", price: 5 },
        { sku: "B", note: null },
      ]),
      settings
    )
    expect(p.headers).toEqual(["sku", "price", "note"])
    expect(p.rows).toEqual([
      ["A", "5", ""],
      ["B", "", ""],
    ])
  })
  it("repeats the header on each nested line", () => {
    const p = parseJsonBytes(
      bytes([
        {
          documentKey: "SO-1",
          orderDate: "2026-01-05",
          lines: [
            { itemId: "i1", orderedQty: 2 },
            { itemId: "i2", orderedQty: 1 },
          ],
        },
      ]),
      settings
    )
    expect(p.headers).toEqual([
      "documentKey",
      "orderDate",
      "itemId",
      "orderedQty",
    ])
    expect(p.rows).toEqual([
      ["SO-1", "2026-01-05", "i1", "2"],
      ["SO-1", "2026-01-05", "i2", "1"],
    ])
  })
  it("accepts an object that holds one array", () => {
    expect(
      parseJsonBytes(bytes({ orders: [{ a: 1 }] }), settings).rows
    ).toEqual([["1"]])
  })
  it("refuses bad JSON, scalars and empty files", () => {
    expect(() =>
      parseJsonBytes(new TextEncoder().encode("{nope"), settings)
    ).toThrow()
    expect(() => parseJsonBytes(bytes([1, 2]), settings)).toThrow()
    expect(() => parseJsonBytes(bytes([]), settings)).toThrow()
  })
})
