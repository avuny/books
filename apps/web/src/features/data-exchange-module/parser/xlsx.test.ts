import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { parseXlsx, readXlsxSheetNames } from "./xlsx.js"

const file = () => new Blob([readFileSync(new URL("./fixtures/items.xlsx", import.meta.url))])

describe("xlsx", () => {
  it("lists sheets and reads the first by default", async () => {
    expect(await readXlsxSheetNames(file())).toEqual(["Items", "Other"])
    const rows = await parseXlsx(file())
    expect(rows[0]).toEqual(["name", "sku", "qty", "since"])
    expect(rows[1]).toEqual(["قلم", "00123", "3", "2026-01-02"])
    expect(rows[2]![2]).toBe("2.5")
  })
  it("reads a named sheet", async () => {
    expect(await parseXlsx(file(), "Other")).toEqual([["x"], ["y"]])
  })
  it("rejects a non-xlsx file", async () => {
    await expect(parseXlsx(new Blob([new Uint8Array([1, 2, 3])]))).rejects.toThrow(/UNREADABLE/)
  })
})
