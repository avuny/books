import { DATA_EXCHANGE_LIMITS } from "@avuny/contracts"

export const PARSE_LIMITS = {
  rows: DATA_EXCHANGE_LIMITS.totalRows,
  columns: DATA_EXCHANGE_LIMITS.columns,
  cellLength: DATA_EXCHANGE_LIMITS.cellLength,
  /** Raw file size read into memory. */
  fileBytes: 5 * 1024 * 1024,
} as const

export type ParseErrorCode =
  | "FILE_TOO_LARGE"
  | "TOO_MANY_ROWS"
  | "TOO_MANY_COLUMNS"
  | "CELL_TOO_LONG"
  | "EMPTY"
  | "BINARY"
  | "UNREADABLE"
  | "UNSAFE_FILE"
  | "UNSUPPORTED_ENCODING"

export class ParseError extends Error {
  readonly code: ParseErrorCode
  readonly detail?: Record<string, number | string>
  constructor(code: ParseErrorCode, detail?: Record<string, number | string>) {
    super(code)
    this.name = "ParseError"
    this.code = code
    this.detail = detail
  }
}
