import { readSheet } from "read-excel-file/browser"
import { inspectXlsxPackage } from "./xlsx-guard.js"
import { PARSE_LIMITS, ParseError } from "./limits.js"

type Cell = string | number | boolean | Date | null | undefined

function cellToString(v: Cell): string {
  if (v === null || v === undefined) return ""
  if (v instanceof Date)
    return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10)
  if (typeof v === "boolean") return v ? "true" : "false"
  return String(v)
}

/** Sheet names are read from the file; the first sheet is the default. */
export async function readXlsxSheetNames(file: Blob): Promise<string[]> {
  await assertSafe(file)
  try {
    const sheets = (await import("read-excel-file/browser"))
      .default as unknown as (f: Blob) => Promise<{ sheet: string }[]>
    return (await sheets(file)).map((s) => s.sheet)
  } catch {
    throw new ParseError("UNREADABLE")
  }
}

async function assertSafe(file: Blob) {
  if (file.size > PARSE_LIMITS.fileBytes)
    throw new ParseError("FILE_TOO_LARGE", { size: file.size })
  inspectXlsxPackage(new Uint8Array(await file.arrayBuffer()))
}

/** One sheet as text rows, with the same limits as CSV. Dates become ISO dates; leading zeros in text cells stay. */
export async function parseXlsx(
  file: Blob,
  sheet?: string
): Promise<string[][]> {
  await assertSafe(file)
  let data: Cell[][]
  try {
    data = (await readSheet(file, sheet ?? 1)) as Cell[][]
  } catch {
    throw new ParseError("UNREADABLE")
  }
  const rows: string[][] = []
  for (const r of data) {
    if (r.length > PARSE_LIMITS.columns)
      throw new ParseError("TOO_MANY_COLUMNS")
    const cells = r.map(cellToString)
    if (cells.some((c) => c.length > PARSE_LIMITS.cellLength))
      throw new ParseError("CELL_TOO_LONG")
    if (cells.every((c) => c === "")) continue
    rows.push(cells)
    if (rows.length > PARSE_LIMITS.rows + 1)
      throw new ParseError("TOO_MANY_ROWS")
  }
  if (rows.length === 0) throw new ParseError("EMPTY")
  return rows
}
