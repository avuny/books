import { PARSE_LIMITS, ParseError } from "./limits.js"

export interface CsvOptions {
  delimiter: string
  quote: string
}

/**
 * RFC 4180 reader with quoted fields, doubled quotes and newlines inside quotes.
 * Handles CRLF, LF and CR. Enforces the row, column and cell limits while reading,
 * so a hostile file stops early. Rows that are completely empty are dropped.
 */
export function parseCsv(
  text: string,
  { delimiter, quote }: CsvOptions
): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let inQuotes = false
  let i = 0
  const n = text.length

  const pushCell = () => {
    if (cell.length > PARSE_LIMITS.cellLength)
      throw new ParseError("CELL_TOO_LONG", { row: rows.length + 1 })
    row.push(cell)
    if (row.length > PARSE_LIMITS.columns)
      throw new ParseError("TOO_MANY_COLUMNS", { row: rows.length + 1 })
    cell = ""
  }
  const pushRow = () => {
    pushCell()
    if (!(row.length === 1 && row[0] === "")) {
      rows.push(row)
      // +1: the header row counts toward the file, the data rows toward the cap.
      if (rows.length > PARSE_LIMITS.rows + 1)
        throw new ParseError("TOO_MANY_ROWS")
    }
    row = []
  }

  while (i < n) {
    const ch = text[i]!
    if (inQuotes) {
      if (ch === quote) {
        if (text[i + 1] === quote) {
          cell += quote
          i += 2
          continue
        }
        inQuotes = false
        i++
        continue
      }
      cell += ch
      if (cell.length > PARSE_LIMITS.cellLength)
        throw new ParseError("CELL_TOO_LONG", { row: rows.length + 1 })
      i++
      continue
    }
    if (ch === quote && cell === "") {
      inQuotes = true
      i++
    } else if (ch === delimiter) {
      pushCell()
      i++
    } else if (ch === "\r" || ch === "\n") {
      pushRow()
      i += ch === "\r" && text[i + 1] === "\n" ? 2 : 1
    } else {
      cell += ch
      i++
    }
  }
  if (inQuotes)
    throw new ParseError("UNREADABLE", { reason: "unterminated quote" })
  if (cell !== "" || row.length > 0) pushRow()
  return rows
}
