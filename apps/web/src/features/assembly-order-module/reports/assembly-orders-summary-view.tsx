import { Input } from "@workspace/ui/components/input"

import { ReportTable, type ReportColumn, type ReportRow } from "./report-table"

export type AssemblySummaryRow = {
  key: string
  statusLabel: string
  warehouseLabel: string
  orders: number
  /** Already formatted for the row currency; "—" when the row has no total. */
  totalCostLabel: string
}

export type AssemblyOrdersSummaryViewCopy = {
  title: string
  description: string
  warehouse: string
  status: string
  orders: string
  totalCost: string
  empty: string
  fromDate: string
  toDate: string
  /** "All rows: {count} orders · {cost}", filled in by the container. */
  totalLine: string
}

export type AssemblyOrdersSummaryViewProps = {
  copy: AssemblyOrdersSummaryViewCopy
  period: { from: string; to: string }
  onFromChange: (value: string) => void
  onToChange: (value: string) => void
  rows: AssemblySummaryRow[]
  isLoading: boolean
  error: string | null
}

export function AssemblyOrdersSummaryView(
  props: AssemblyOrdersSummaryViewProps
) {
  const { copy, period, onFromChange, onToChange, rows, isLoading, error } =
    props

  const columns: ReportColumn[] = [
    { key: "status", header: copy.status },
    { key: "warehouse", header: copy.warehouse },
    { key: "orders", header: copy.orders, align: "end" },
    { key: "totalCost", header: copy.totalCost, align: "end" },
  ]

  const tableRows: ReportRow[] = rows.map((row) => ({
    key: row.key,
    cells: {
      status: row.statusLabel,
      warehouse: row.warehouseLabel,
      orders: row.orders,
      totalCost: row.totalCostLabel,
    },
  }))

  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby="assembly-summary-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="assembly-summary-title"
            className="text-sm font-semibold text-foreground"
          >
            {copy.title}
          </h2>
          <p className="text-xs text-muted-foreground">{copy.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Input
            className="w-40"
            type="date"
            value={period.from}
            onChange={(event) => onFromChange(event.target.value)}
            aria-label={copy.fromDate}
          />
          <Input
            className="w-40"
            type="date"
            value={period.to}
            onChange={(event) => onToChange(event.target.value)}
            aria-label={copy.toDate}
          />
        </div>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {isLoading ? (
        <div
          className="h-24 animate-pulse rounded-md bg-muted/40"
          aria-hidden
        />
      ) : (
        <ReportTable
          label={copy.title}
          columns={columns}
          rows={tableRows}
          emptyLabel={copy.empty}
        />
      )}

      <p className="text-xs text-muted-foreground">{copy.totalLine}</p>
    </section>
  )
}
