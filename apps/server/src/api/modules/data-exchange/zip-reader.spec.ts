import { describe, expect, it } from "vitest"
import { zipSync, strToU8 } from "fflate"
import { readZip, safeEntryName, ZIP_LIMITS } from "./zip-reader.js"
import { buildMigrationPackage, verifyManifest } from "./migration-package.js"
import { zipStore } from "./export-xlsx.js"

const zip = (files: Record<string, string | Uint8Array>) =>
  zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? strToU8(v) : v])))
const code = (b: Uint8Array) => {
  const r = readZip(b)
  return r.ok ? "ok" : r.code
}

describe("readZip", () => {
  it("reads a normal archive and our own package round trip", () => {
    const built = buildMigrationPackage("MASTER_DATA", [{ entity: "unit", csv: Buffer.from("id\n1\n"), rowCount: 1 }])
    if (!built.ok) throw new Error("build")
    const r = readZip(built.zip)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const manifest = JSON.parse(r.files.get("manifest.json")!.toString("utf8"))
    expect(verifyManifest(manifest, r.files)).toEqual({ ok: true })
  })
  it("reads deflated entries", () => {
    const r = readZip(zip({ "a.csv": "x,y\n1,2\n".repeat(100) }))
    expect(r.ok && r.files.get("a.csv")!.length).toBe(800)
  })
  it("refuses path traversal, absolute paths, folders, backslashes and hidden names", () => {
    for (const name of ["../evil.csv", "/etc/passwd", "dir/a.csv", "..\\evil.csv", ".hidden", "a:b.csv"]) {
      expect(code(zipStore([{ name, data: Buffer.from("x") }]))).toBe("ZIP_UNSAFE_PATH")
    }
  })
  it("refuses duplicate names", () => {
    expect(code(zipStore([{ name: "a.csv", data: Buffer.from("1") }, { name: "A.csv", data: Buffer.from("2") }]))).toBe("ZIP_DUPLICATE_ENTRY")
  })
  it("refuses too many entries", () => {
    const many = Array.from({ length: ZIP_LIMITS.entries + 1 }, (_, i) => ({ name: `f${i}.csv`, data: Buffer.from("x") }))
    expect(code(zipStore(many))).toBe("ZIP_TOO_MANY_ENTRIES")
  })
  it("refuses a compression bomb by ratio before inflating", () => {
    expect(code(zip({ "bomb.csv": new Uint8Array(6 * 1024 * 1024) }))).toBe("ZIP_BOMB")
  })
  it("refuses entries and totals over the limits", () => {
    const small = { ...ZIP_LIMITS, entryBytes: 10, totalBytes: 15 }
    expect(readZip(zip({ "a.csv": "0123456789ab" }), small)).toMatchObject({ code: "ZIP_BOMB" })
    expect(readZip(zip({ "a.csv": "012345678", "b.csv": "012345678" }), small)).toMatchObject({ code: "ZIP_BOMB" })
    expect(readZip(zip({ "a.csv": "1" }), { ...ZIP_LIMITS, compressedBytes: 10 })).toMatchObject({ code: "ZIP_TOO_LARGE" })
  })
  it("refuses an entry whose real size differs from the header", () => {
    const z = Buffer.from(zipStore([{ name: "a.csv", data: Buffer.from("hello world") }]))
    const cd = z.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
    z.writeUInt32LE(5, cd + 24) // declared size smaller than the data
    expect(code(z)).not.toBe("ok")
  })
  it("refuses garbage and truncated files", () => {
    expect(code(new Uint8Array(100))).toBe("ZIP_UNREADABLE")
    expect(code(new Uint8Array([1, 2, 3]))).toBe("ZIP_UNREADABLE")
    const z = zip({ "a.csv": "hello".repeat(50) })
    expect(code(z.subarray(0, z.length - 10))).toBe("ZIP_UNREADABLE")
  })
  it("names", () => {
    expect(safeEntryName("manifest.json")).toBe(true)
    expect(safeEntryName("x".repeat(121))).toBe(false)
    expect(safeEntryName("a\u0000b")).toBe(false)
  })
})
