import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import { ReportTable, type ReportColumn, type ReportRow } from "./report-table"

export type AssemblyUsageRow = {
  key: string
  itemLabel: string
  actualLabel: string
  plannedLabel: string
  varianceLabel: string
  orders: number
  withoutPlan: number
}

export type AssemblyComponentUsageViewCopy = {
  title: string
  description: string
  item: string
  actual: string
  planned: string
  variance: string
  orders: string
  withoutPlan: string
  empty: string
  fromDate: string
  toDate: string
  /** "Showing {shown} of {total}", filled in by the container. */
  pageLine: string
  previous: string
  next: string
}

export type AssemblyComponentUsageViewProps = {
  copy: AssemblyComponentUsageViewCopy
  period: { from: string; to: string }
  onFromChange: (value: string) => void
  onToChange: (value: string) => void
  rows: AssemblyUsageRow[]
  isLoading: boolean
  error: string | null
  canGoPrevious: boolean
  canGoNext: boolean
  onPrevious: () => void
  onNext: () => void
}

export function AssemblyComponentUsageView(
  props: AssemblyComponentUsageViewProps
) {
  const { copy, period, onFromChange, onToChange, rows, isLoading, error } =
    props
  const { canGoPrevious, canGoNext, onPrevious, onNext } = props

  const columns: ReportColumn[] = [
    { key: "item", header: copy.item },
    { key: "actual", header: copy.actual, align: "end" },
    { key: "planned", header: copy.planned, align: "end" },
    { key: "variance", header: copy.variance, align: "end" },
    { key: "orders", header: copy.orders, align: "end" },
    { key: "withoutPlan", header: copy.withoutPlan, align: "end" },
  ]

  const tableRows: ReportRow[] = rows.map((row) => ({
    key: row.key,
    cells: {
      item: row.itemLabel,
      actual: row.actualLabel,
      planned: row.plannedLabel,
      variance: row.varianceLabel,
      orders: row.orders,
      withoutPlan: row.withoutPlan,
    },
  }))

  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby="assembly-usage-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="assembly-usage-title"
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{copy.pageLine}</p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!canGoPrevious}
            onClick={onPrevious}
          >
            {copy.previous}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!canGoNext}
            onClick={onNext}
          >
            {copy.next}
          </Button>
        </div>
      </div>
    </section>
  )
}
