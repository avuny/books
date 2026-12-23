import { describe, expect, it } from "vitest"
import { ITEMS_XLSX_BASE64 } from "./fixtures/items-xlsx.js"
import { inspectXlsxPackage, XLSX_GUARD } from "./xlsx-guard.js"
import { parseXlsx, readXlsxSheetNames } from "./xlsx.js"

const file = () =>
  new Blob([Uint8Array.from(atob(ITEMS_XLSX_BASE64), (c) => c.charCodeAt(0))])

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
    await expect(
      parseXlsx(new Blob([new Uint8Array([1, 2, 3])]))
    ).rejects.toThrow(/UNREADABLE/)
  })
})

/** Minimal ZIP central directory with chosen names and sizes (no data; the guard never inflates). */
function fakeZip(
  entries: { name: string; size: number; compressed: number }[]
): Uint8Array {
  const parts: number[][] = []
  for (const e of entries) {
    const n = Array.from(new TextEncoder().encode(e.name))
    const c = new Array(46).fill(0)
    const dv = new DataView(new ArrayBuffer(46))
    dv.setUint32(0, 0x02014b50, true)
    dv.setUint32(20, e.compressed, true)
    dv.setUint32(24, e.size, true)
    dv.setUint16(28, n.length, true)
    parts.push([...new Uint8Array(dv.buffer), ...n])
    void c
  }
  const cd = parts.flat()
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(10, entries.length, true)
  end.setUint32(12, cd.length, true)
  end.setUint32(16, 0, true)
  return Uint8Array.from([...cd, ...new Uint8Array(end.buffer)])
}

describe("xlsx guard", () => {
  const reason = (z: Uint8Array) => {
    try {
      inspectXlsxPackage(z)
    } catch (e) {
      return (
        (e as { detail?: { reason?: string }; message: string }).detail
          ?.reason ?? (e as Error).message
      )
    }
    return "ok"
  }
  it("accepts a normal package", () => {
    expect(
      reason(
        fakeZip([{ name: "xl/workbook.xml", size: 5000, compressed: 900 }])
      )
    ).toBe("ok")
  })
  it("rejects a compression bomb by ratio and by total size", () => {
    expect(
      reason(
        fakeZip([
          {
            name: "xl/worksheets/sheet1.xml",
            size: (200 * 1024 * 1024) / 5,
            compressed: 1000,
          },
        ])
      )
    ).toBe("ratio")
    const big = XLSX_GUARD.uncompressedBytes / 2 + 1
    expect(
      reason(
        fakeZip([
          { name: "a.xml", size: big, compressed: big },
          { name: "b.xml", size: big, compressed: big },
        ])
      )
    ).toBe("uncompressed-size")
  })
  it("rejects macros, external links, embedded objects and odd paths", () => {
    for (const name of [
      "xl/vbaProject.bin",
      "xl/externalLinks/externalLink1.xml",
      "xl/embeddings/o.bin",
      "../evil.xml",
    ]) {
      expect(reason(fakeZip([{ name, size: 10, compressed: 10 }]))).not.toBe(
        "ok"
      )
    }
  })
  it("rejects a file that is not a zip, and the guard runs before parsing", async () => {
    await expect(parseXlsx(new Blob([new Uint8Array(40)]))).rejects.toThrow(
      /UNREADABLE/
    )
    const bomb = fakeZip([
      {
        name: "xl/workbook.xml",
        size: 60 * 1024 * 1024,
        compressed: 60 * 1024 * 1024,
      },
    ])
    await expect(parseXlsx(new Blob([bomb as BlobPart]))).rejects.toThrow(
      /UNSAFE_FILE/
    )
  })
})
