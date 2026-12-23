import type { ParseSettings } from "@avuny/contracts"
import { parseCsv } from "./csv.js"
import { decodeBytes, detectDelimiter } from "./detect.js"
import { PARSE_LIMITS, ParseError } from "./limits.js"
import { parseXlsx } from "./xlsx.js"

export * from "./csv.js"
export * from "./detect.js"
export * from "./limits.js"
export { parseJsonBytes } from "./json.js"
export { parseXlsx, readXlsxSheetNames } from "./xlsx.js"

export interface ParsedFile {
  settings: ParseSettings
  headers: string[]
  /** Data rows after the header row. */
  rows: string[][]
  /** Cleaned-up text preview so wrong encodings are visible. */
  warnings: string[]
}

/** Detects settings for a CSV file; the user can change any of them and call `parseCsvBytes` again. */
export function detectCsvSettings(bytes: Uint8Array): ParseSettings {
  const { encoding, text } = decodeBytes(bytes)
  return {
    format: "csv",
    encoding,
    delimiter: detectDelimiter(text),
    quote: '"',
    headerRow: 1,
  }
}

export function parseCsvBytes(
  bytes: Uint8Array,
  settings: ParseSettings
): ParsedFile {
  if (bytes.length > PARSE_LIMITS.fileBytes)
    throw new ParseError("FILE_TOO_LARGE", { size: bytes.length })
  const { text } = decodeBytes(bytes, settings.encoding)
  return split(
    parseCsv(text, { delimiter: settings.delimiter, quote: settings.quote }),
    settings
  )
}

export async function parseXlsxFile(
  file: Blob,
  settings: ParseSettings
): Promise<ParsedFile> {
  return split(await parseXlsx(file, settings.sheet), settings)
}

/** Applies the header row choice. Rows above the header are dropped and counted as a warning. */
export function split(all: string[][], settings: ParseSettings): ParsedFile {
  const at = settings.headerRow - 1
  const header = all[at]
  if (!header) throw new ParseError("EMPTY")
  const rows = all.slice(at + 1)
  if (rows.length === 0) throw new ParseError("EMPTY")
  if (rows.length > PARSE_LIMITS.rows) throw new ParseError("TOO_MANY_ROWS")
  const warnings = at > 0 ? [`SKIPPED_ROWS_ABOVE_HEADER:${at}`] : []
  return { settings, headers: header.map((h) => h.trim()), rows, warnings }
}

/** Splits rows into pages of at most 500 for `appendImportRows`. */
export function toPages(
  rows: string[][],
  size: number = 500
): { startRowNo: number; rows: string[][] }[] {
  const pages: { startRowNo: number; rows: string[][] }[] = []
  for (let i = 0; i < rows.length; i += size)
    pages.push({ startRowNo: i + 1, rows: rows.slice(i, i + size) })
  return pages
}
