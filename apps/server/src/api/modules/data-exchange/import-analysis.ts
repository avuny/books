import type { ImportAnalysis, ImportColumnType } from "@avuny/contracts"

const TYPE_SAMPLE = 200
const SAMPLE_ROWS = 20
const SAMPLES_PER_COLUMN = 3

const INT = /^[+-]?\d+$/
const DECIMAL = /^[+-]?(\d+([.,]\d+)?|[.,]\d+)$|^[+-]?\d{1,3}([.,]\d{3})+([.,]\d+)?$/
const DATE = /^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})$/
const BOOL = /^(true|false|yes|no|y|n|0|1|نعم|لا)$/i

function cellType(v: string): ImportColumnType {
  if (BOOL.test(v) && v !== "0" && v !== "1") return "boolean"
  if (INT.test(v)) return "integer"
  if (DECIMAL.test(v)) return "decimal"
  if (DATE.test(v)) return "date"
  return "text"
}

/** Combine the types seen in a column: the narrowest type that covers all of them. */
function merge(a: ImportColumnType | null, b: ImportColumnType): ImportColumnType {
  if (a === null || a === b) return b
  const num = new Set<ImportColumnType>(["integer", "decimal"])
  if (num.has(a) && num.has(b)) return "decimal"
  return "text"
}

/**
 * Describes staged rows for the preview step: inferred column types (a proposal only, R23),
 * sample rows and warnings. Pure: no IO.
 */
export function analyzeRows(headers: string[], rows: string[][], totalRows: number): ImportAnalysis {
  const width = headers.length
  const cols = headers.map((name, index) => ({
    index,
    name,
    type: null as ImportColumnType | null,
    nonEmpty: 0,
    samples: [] as string[],
  }))
  let short = 0
  let long = 0
  for (const row of rows) {
    if (row.length < width) short++
    if (row.length > width) long++
    for (let i = 0; i < width; i++) {
      const v = (row[i] ?? "").trim()
      if (v === "") continue
      const c = cols[i]!
      c.nonEmpty++
      if (c.nonEmpty <= TYPE_SAMPLE) c.type = merge(c.type, cellType(v))
      if (c.samples.length < SAMPLES_PER_COLUMN && !c.samples.includes(v)) c.samples.push(v)
    }
  }
  const warnings: ImportAnalysis["warnings"] = []
  const seen = new Map<string, number[]>()
  headers.forEach((h, i) => {
    const key = h.trim().toLowerCase()
    if (key === "") return
    seen.set(key, [...(seen.get(key) ?? []), i])
  })
  const dup = [...seen.values()].filter((l) => l.length > 1).flat()
  if (dup.length) warnings.push({ code: "IMPORT_HEADER_DUPLICATE", columns: dup })
  const blank = headers.flatMap((h, i) => (h.trim() === "" ? [i] : []))
  if (blank.length) warnings.push({ code: "IMPORT_HEADER_EMPTY", columns: blank })
  const empty = cols.filter((c) => c.nonEmpty === 0).map((c) => c.index)
  if (empty.length && rows.length > 0) warnings.push({ code: "IMPORT_COLUMN_EMPTY", columns: empty })
  if (short) warnings.push({ code: "IMPORT_ROW_SHORT", count: short })
  if (long) warnings.push({ code: "IMPORT_ROW_LONG", count: long })
  return {
    headers,
    totalRows,
    columns: cols.map((c) => ({
      index: c.index,
      name: c.name,
      type: c.type ?? "empty",
      nonEmpty: c.nonEmpty,
      samples: c.samples,
    })),
    sampleRows: rows.slice(0, SAMPLE_ROWS),
    warnings,
  }
}
