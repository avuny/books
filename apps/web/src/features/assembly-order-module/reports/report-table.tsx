import type { ReactNode } from "react"
import { cn } from "@workspace/ui/lib/utils"

export type ReportColumn = {
  key: string
  /** Already translated header. */
  header: string
  /** Numbers line up on the end side, which flips with the direction. */
  align?: "start" | "end"
}

export type ReportRow = {
  key: string
  cells: Record<string, ReactNode>
}

export type ReportTableProps = {
  /** Accessible name of the scroll region and the table. */
  label: string
  columns: ReportColumn[]
  rows: ReportRow[]
  emptyLabel: string
}

/** A read-only report table: scrolls inside its own box, never sideways on the page. */
export function ReportTable({
  label,
  columns,
  rows,
  emptyLabel,
}: ReportTableProps) {
  return (
    <div
      className="overflow-x-auto rounded-md border"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  "px-3 py-2 font-medium",
                  column.align === "end" ? "text-end" : "text-start"
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr className="border-t">
              <td
                className="px-3 py-6 text-center text-muted-foreground"
                colSpan={columns.length}
              >
                {emptyLabel}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.key} className="border-t">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      "px-3 py-2",
                      column.align === "end"
                        ? "text-end tabular-nums"
                        : "text-start"
                    )}
                  >
                    {row.cells[column.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
