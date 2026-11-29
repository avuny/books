/** Neutralizes spreadsheet formulas: a cell starting with = + - @ tab or CR gets a leading apostrophe. */
export function safeCell(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
}

const quote = (v: string, delimiter: string) =>
  v.includes('"') || v.includes("\n") || v.includes("\r") || v.includes(delimiter) ? `"${v.replace(/"/g, '""')}"` : v

export interface ReportRow {
  cells: readonly string[]
  issues: readonly { field: string | null; code: string; params?: Record<string, unknown> }[]
}

/**
 * Rejected rows as CSV: the original columns plus error_code, error_message and field, so the
 * file can be fixed and imported again (import.md section 9). Same delimiter as the upload.
 */
export function buildRejectedCsv(headers: readonly string[], rows: readonly ReportRow[], delimiter = ","): string {
  const line = (cells: readonly string[]) => cells.map((c) => quote(c, delimiter)).join(delimiter)
  const out = [line([...headers, "error_code", "error_message", "field"])]
  for (const r of rows) {
    const errs = r.issues
    const message = errs.map((i) => (typeof i.params?.message === "string" ? i.params.message : i.code)).join("; ")
    out.push(
      line([
        ...headers.map((_, i) => safeCell(r.cells[i] ?? "")),
        errs.map((i) => i.code).join(";"),
        message,
        errs.map((i) => i.field ?? "").filter(Boolean).join(";"),
      ])
    )
  }
  return out.join("\r\n") + "\r\n"
}
