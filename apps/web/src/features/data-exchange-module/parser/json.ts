import type { ParseSettings } from "@avuny/contracts"
import { decodeBytes } from "./detect.js"
import { PARSE_LIMITS, ParseError } from "./limits.js"

type Json = unknown
const isObject = (v: Json): v is Record<string, Json> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

const cell = (v: Json): string => {
  if (v === null || v === undefined) return ""
  if (typeof v === "string") return v
  if (typeof v === "number" || typeof v === "boolean") return String(v)
  return JSON.stringify(v)
}

/** The records of the file: an array, or an object that holds one array (`{ "orders": [...] }`). */
function records(root: Json): Record<string, Json>[] {
  let list: Json = root
  if (isObject(root)) {
    const arrays = Object.values(root).filter(Array.isArray)
    if (arrays.length !== 1) throw new ParseError("UNREADABLE")
    list = arrays[0]
  }
  if (!Array.isArray(list)) throw new ParseError("UNREADABLE")
  if (!list.every(isObject)) throw new ParseError("UNREADABLE")
  return list as Record<string, Json>[]
}

/** A property that is an array of objects is the document's lines. */
const linesKey = (r: Record<string, Json>) =>
  Object.keys(r).find(
    (k) =>
      Array.isArray(r[k]) &&
      (r[k] as Json[]).length > 0 &&
      (r[k] as Json[]).every(isObject)
  )

/**
 * Flattens JSON into the same table the CSV path makes. Nested lines become one row per line with
 * the header fields repeated, so documents are grouped by the document key like any other file.
 */
export function parseJsonBytes(bytes: Uint8Array, settings: ParseSettings) {
  if (bytes.length > PARSE_LIMITS.fileBytes)
    throw new ParseError("FILE_TOO_LARGE", { size: bytes.length })
  const { text } = decodeBytes(bytes, "utf-8")
  let root: Json
  try {
    root = JSON.parse(text)
  } catch {
    throw new ParseError("UNREADABLE")
  }
  const flat: Record<string, string>[] = []
  for (const r of records(root)) {
    const lk = linesKey(r)
    const head: Record<string, string> = {}
    for (const [k, v] of Object.entries(r)) if (k !== lk) head[k] = cell(v)
    if (!lk) {
      flat.push(head)
      continue
    }
    for (const line of r[lk] as Record<string, Json>[]) {
      const row = { ...head }
      for (const [k, v] of Object.entries(line)) row[k] = cell(v)
      flat.push(row)
    }
    if (flat.length > PARSE_LIMITS.rows) throw new ParseError("TOO_MANY_ROWS")
  }
  if (flat.length === 0) throw new ParseError("EMPTY")
  if (flat.length > PARSE_LIMITS.rows) throw new ParseError("TOO_MANY_ROWS")
  const headers: string[] = []
  for (const r of flat)
    for (const k of Object.keys(r)) if (!headers.includes(k)) headers.push(k)
  if (headers.length > PARSE_LIMITS.columns)
    throw new ParseError("TOO_MANY_COLUMNS")
  const rows = flat.map((r) => headers.map((h) => r[h] ?? ""))
  if (rows.some((r) => r.some((c) => c.length > PARSE_LIMITS.cellLength)))
    throw new ParseError("CELL_TOO_LONG")
  return { settings, headers, rows, warnings: [] as string[] }
}
