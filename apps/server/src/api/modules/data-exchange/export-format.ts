import { safeCell } from "./import-report.js"

/** Serialization of export rows (export.md section 1). Pure functions, no I/O. */

export type ExportColumnType = "text" | "integer" | "decimal" | "date" | "datetime" | "boolean" | "enum"

export interface ExportColumn {
  /** Field path in the row object. */
  key: string
  /** Header text in the file. */
  header: string
  type: ExportColumnType
}

export interface CsvOptions {
  delimiter: "," | ";" | "\t"
  bom: boolean
  lineEnding: "crlf" | "lf"
  quoteAll: boolean
}

export interface FormatOptions {
  booleans: "true_false" | "one_zero" | "yes_no"
  dates: "iso" | "dmy" | "mdy" | "ymd_slash"
  decimalComma: boolean
}

export const DEFAULT_CSV_OPTIONS: CsvOptions = { delimiter: ",", bom: true, lineEnding: "crlf", quoteAll: false }
export const DEFAULT_FORMAT_OPTIONS: FormatOptions = { booleans: "true_false", dates: "iso", decimalComma: false }

const pad = (n: number) => String(n).padStart(2, "0")

function formatDate(d: Date, style: FormatOptions["dates"]): string {
  const y = d.getUTCFullYear()
  const m = pad(d.getUTCMonth() + 1)
  const day = pad(d.getUTCDate())
  if (style === "dmy") return `${day}/${m}/${y}`
  if (style === "mdy") return `${m}/${day}/${y}`
  if (style === "ymd_slash") return `${y}/${m}/${day}`
  return `${y}-${m}-${day}`
}

/**
 * Text form of one value for CSV and XLSX-like outputs. Null and undefined are empty. Numbers are
 * formatted from their decimal string, never through float arithmetic.
 */
export function formatValue(value: unknown, type: ExportColumnType, o: FormatOptions = DEFAULT_FORMAT_OPTIONS): string {
  if (value === null || value === undefined) return ""
  if (type === "boolean") {
    const b = value === true || value === "true" || value === 1 || value === "1"
    return o.booleans === "one_zero" ? (b ? "1" : "0") : o.booleans === "yes_no" ? (b ? "yes" : "no") : String(b)
  }
  if (type === "date" || type === "datetime") {
    const d = value instanceof Date ? value : new Date(String(value))
    if (Number.isNaN(d.getTime())) return String(value)
    if (type === "datetime") return d.toISOString()
    return formatDate(d, o.dates)
  }
  if (type === "integer" || type === "decimal") {
    const s = String(value)
    return o.decimalComma ? s.replace(".", ",") : s
  }
  return String(value)
}

const isNumeric = (t: ExportColumnType) => t === "integer" || t === "decimal"

function quoteCell(v: string, o: CsvOptions): string {
  const needs = o.quoteAll || v.includes('"') || v.includes("\n") || v.includes("\r") || v.includes(o.delimiter)
  return needs ? `"${v.replace(/"/g, '""')}"` : v
}

/** One CSV line, no line ending. Text cells that start with a formula character get a leading apostrophe (AC8). */
export function csvLine(
  columns: readonly ExportColumn[],
  row: Record<string, unknown>,
  csv: CsvOptions = DEFAULT_CSV_OPTIONS,
  fmt: FormatOptions = DEFAULT_FORMAT_OPTIONS
): string {
  return columns
    .map((c) => {
      const text = formatValue(row[c.key], c.type, fmt)
      // Real numbers stay numbers: "-5" in a numeric column is data, not a formula.
      return quoteCell(isNumeric(c.type) ? text : safeCell(text), csv)
    })
    .join(csv.delimiter)
}

export function csvHeader(columns: readonly ExportColumn[], csv: CsvOptions = DEFAULT_CSV_OPTIONS): string {
  return columns.map((c) => quoteCell(safeCell(c.header), csv)).join(csv.delimiter)
}

export const lineEnd = (o: CsvOptions) => (o.lineEnding === "crlf" ? "\r\n" : "\n")

/** The whole file as text. The BOM, when on, is the first character. */
export function buildCsv(
  columns: readonly ExportColumn[],
  rows: readonly Record<string, unknown>[],
  csv: CsvOptions = DEFAULT_CSV_OPTIONS,
  fmt: FormatOptions = DEFAULT_FORMAT_OPTIONS
): string {
  const eol = lineEnd(csv)
  const lines = [csvHeader(columns, csv), ...rows.map((r) => csvLine(columns, r, csv, fmt))]
  return (csv.bom ? "\uFEFF" : "") + lines.join(eol) + eol
}

/** JSON value of one cell: null stays null, dates are ISO, numbers stay decimal strings. */
export function jsonValue(value: unknown, type: ExportColumnType): unknown {
  if (value === null || value === undefined) return null
  if (type === "boolean") return value === true || value === "true" || value === 1 || value === "1"
  if (type === "date") return formatValue(value, "date")
  if (type === "datetime") return formatValue(value, "datetime")
  if (type === "integer") return typeof value === "number" ? value : String(value)
  if (type === "decimal") return String(value)
  return value
}

export function jsonRecord(columns: readonly ExportColumn[], row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const c of columns) out[c.header] = jsonValue(row[c.key], c.type)
  return out
}

/** Array of objects (`application/json`). */
export function buildJson(columns: readonly ExportColumn[], rows: readonly Record<string, unknown>[]): string {
  return JSON.stringify(rows.map((r) => jsonRecord(columns, r)))
}

/** One object per line, for exports over 2,000 rows. */
export function buildNdjson(columns: readonly ExportColumn[], rows: readonly Record<string, unknown>[]): string {
  return rows.map((r) => JSON.stringify(jsonRecord(columns, r)) + "\n").join("")
}

/** Sanitized download name `<entity>-<yyyymmdd-hhmm>.<ext>` (export.md section 6). */
export function exportFileName(entity: string, ext: string, at: Date): string {
  const safe = entity.replace(/[^a-z0-9_-]/gi, "") || "export"
  const stamp = `${at.getUTCFullYear()}${pad(at.getUTCMonth() + 1)}${pad(at.getUTCDate())}-${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}`
  return `${safe}-${stamp}.${ext.replace(/[^a-z0-9]/gi, "")}`
}
