import { describe, expect, it } from "vitest"
import { DATA_EXCHANGE_LIMITS } from "@avuny/contracts"
import {
  decodeBytes,
  detectCsvSettings,
  detectDelimiter,
  guessHasHeader,
  parseCsv,
  parseCsvBytes,
  ParseError,
  split,
  toPages,
} from "./index.js"

const enc = (s: string) => new TextEncoder().encode(s)
const opts = { delimiter: ",", quote: '"' }

describe("parseCsv", () => {
  it("reads quotes, doubled quotes, embedded newlines and CRLF", () => {
    const r = parseCsv(
      'a,b\r\n"x, y","he said ""hi"""\r\n"line1\nline2",z\r\n',
      opts
    )
    expect(r).toEqual([
      ["a", "b"],
      ["x, y", 'he said "hi"'],
      ["line1\nline2", "z"],
    ])
  })
  it("keeps leading zeros and drops blank lines", () => {
    expect(parseCsv("sku\n\n00123\n", opts)).toEqual([["sku"], ["00123"]])
  })
  it("reads a last row without newline and empty trailing cells", () => {
    expect(parseCsv("a,b,c\n1,,", opts)).toEqual([
      ["a", "b", "c"],
      ["1", "", ""],
    ])
  })
  it("throws on an unterminated quote", () => {
    expect(() => parseCsv('a\n"oops', opts)).toThrow(ParseError)
  })
  it("enforces column, cell and row limits", () => {
    expect(() => parseCsv(Array(201).fill("a").join(",") + "\n", opts)).toThrow(
      /TOO_MANY_COLUMNS/
    )
    expect(() => parseCsv("a".repeat(10_001), opts)).toThrow(/CELL_TOO_LONG/)
    const many =
      "h\n" +
      Array(DATA_EXCHANGE_LIMITS.totalRows + 1)
        .fill("x")
        .join("\n")
    expect(() => parseCsv(many, opts)).toThrow(/TOO_MANY_ROWS/)
    expect(
      parseCsv(
        "h\n" + Array(DATA_EXCHANGE_LIMITS.totalRows).fill("x").join("\n"),
        opts
      )
    ).toHaveLength(5001)
  })
  it("survives random input without throwing anything but ParseError", () => {
    let seed = 7
    const rnd = () =>
      (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    const alphabet = ['"', ",", "\n", "\r", "a", " ", ";", "\t"]
    for (let i = 0; i < 300; i++) {
      const s = Array.from(
        { length: 1 + Math.floor(rnd() * 60) },
        () => alphabet[Math.floor(rnd() * alphabet.length)]
      ).join("")
      try {
        parseCsv(s, opts)
      } catch (e) {
        expect(e).toBeInstanceOf(ParseError)
      }
    }
  })
})

describe("decodeBytes", () => {
  it("strips a UTF-8 BOM", () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...enc("a,b")])
    expect(decodeBytes(bytes)).toMatchObject({
      text: "a,b",
      bom: true,
      encoding: "utf-8",
    })
  })
  it("reads UTF-8 Arabic", () => {
    expect(decodeBytes(enc("الاسم,الكمية")).text).toBe("الاسم,الكمية")
  })
  it("falls back when bytes are not UTF-8 and lets the user force Windows-1256", () => {
    // "اسم" in windows-1256
    const bytes = new Uint8Array([0xc7, 0xd3, 0xe3])
    expect(decodeBytes(bytes).encoding).toBe("windows-1252")
    expect(decodeBytes(bytes, "windows-1256").text).toBe("اسم")
  })
  it("rejects binary and empty input", () => {
    expect(() => decodeBytes(new Uint8Array([1, 2, 0, 3]))).toThrow(/BINARY/)
    expect(() => decodeBytes(new Uint8Array([]))).toThrow(/EMPTY/)
  })
  it("rejects an unknown encoding name", () => {
    expect(() => decodeBytes(enc("a"), "no-such-enc")).toThrow(
      /UNSUPPORTED_ENCODING/
    )
  })
})

describe("detectDelimiter", () => {
  it("detects comma, semicolon, tab and pipe", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",")
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";")
    expect(detectDelimiter("a\tb\tc\n1\t2\t3")).toBe("\t")
    expect(detectDelimiter("a|b|c\n1|2|3")).toBe("|")
  })
  it("ignores delimiters inside quotes", () => {
    expect(detectDelimiter('"a,b";c\n"1,2";3\n"x,y";4')).toBe(";")
  })
})

describe("header and pages", () => {
  it("guesses header", () => {
    expect(guessHasHeader(["name", "qty"])).toBe(true)
    expect(guessHasHeader(["10", "2026-01-01", "3.5"])).toBe(false)
  })
  it("applies the header row and warns about skipped rows", () => {
    const s = {
      format: "csv" as const,
      encoding: "utf-8",
      delimiter: ",",
      quote: '"',
      headerRow: 2,
    }
    const r = split([["title"], [" a ", "b"], ["1", "2"]], s)
    expect(r.headers).toEqual(["a", "b"])
    expect(r.rows).toEqual([["1", "2"]])
    expect(r.warnings).toEqual(["SKIPPED_ROWS_ABOVE_HEADER:1"])
  })
  it("rejects a file with only a header", () => {
    expect(() =>
      split([["a"]], {
        format: "csv",
        encoding: "utf-8",
        delimiter: ",",
        quote: '"',
        headerRow: 1,
      })
    ).toThrow(/EMPTY/)
  })
  it("pages by 500 with 1-based start numbers", () => {
    const p = toPages(Array.from({ length: 1201 }, (_, i) => [String(i)]))
    expect(p.map((x) => [x.startRowNo, x.rows.length])).toEqual([
      [1, 500],
      [501, 500],
      [1001, 201],
    ])
  })
  it("end to end from bytes", () => {
    const bytes = enc("name;qty\nPen;3\n")
    const s = detectCsvSettings(bytes)
    expect(s.delimiter).toBe(";")
    expect(parseCsvBytes(bytes, s)).toMatchObject({
      headers: ["name", "qty"],
      rows: [["Pen", "3"]],
    })
  })
})
