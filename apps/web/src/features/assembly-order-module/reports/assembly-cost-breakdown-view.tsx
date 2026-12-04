import { Button } from "@workspace/ui/components/button"

import { ReportTable, type ReportColumn, type ReportRow } from "./report-table"

export type AssemblyCostBreakdownData = {
  number: string
  statusLabel: string
  materialCostLabel: string
  additionalCostLabel: string
  totalCostLabel: string
  outputQtyLabel: string
  costPerUnitLabel: string
  components: {
    key: string
    itemLabel: string
    baseQtyLabel: string
    valueLabel: string
  }[]
  additionalCosts: {
    key: string
    costTypeLabel: string
    noteLabel: string
    amountLabel: string
  }[]
}

export type AssemblyCostBreakdownViewCopy = {
  title: string
  description: string
  component: string
  baseQty: string
  value: string
  costType: string
  amount: string
  note: string
  materialCost: string
  additionalCost: string
  totalCost: string
  outputQty: string
  costPerUnit: string
  components: string
  costLines: string
  empty: string
  back: string
}

export type AssemblyCostBreakdownViewProps = {
  copy: AssemblyCostBreakdownViewCopy
  breakdown: AssemblyCostBreakdownData | null
  isLoading: boolean
  error: string | null
  onBack: () => void
}

export function AssemblyCostBreakdownView(
  props: AssemblyCostBreakdownViewProps
) {
  const { copy, breakdown, isLoading, error, onBack } = props

  if (isLoading)
    return (
      <div className="h-24 animate-pulse rounded-md bg-muted/40" aria-hidden />
    )
  if (error) return <p className="text-sm text-destructive">{error}</p>
  if (!breakdown) return null

  const componentColumns: ReportColumn[] = [
    { key: "item", header: copy.component },
    { key: "baseQty", header: copy.baseQty, align: "end" },
    { key: "value", header: copy.value, align: "end" },
  ]
  const componentRows: ReportRow[] = breakdown.components.map((component) => ({
    key: component.key,
    cells: {
      item: component.itemLabel,
      baseQty: component.baseQtyLabel,
      value: component.valueLabel,
    },
  }))

  const costColumns: ReportColumn[] = [
    { key: "costType", header: copy.costType },
    { key: "note", header: copy.note },
    { key: "amount", header: copy.amount, align: "end" },
  ]
  const costRows: ReportRow[] = breakdown.additionalCosts.map((cost) => ({
    key: cost.key,
    cells: {
      costType: cost.costTypeLabel,
      note: cost.noteLabel,
      amount: cost.amountLabel,
    },
  }))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {copy.title} · {breakdown.number}
          </h1>
          <p className="text-sm text-muted-foreground">
            {breakdown.statusLabel} · {copy.description}
          </p>
        </div>
        <Button variant="outline" onClick={onBack}>
          {copy.back}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-md border p-3 text-sm sm:grid-cols-3">
        <Field label={copy.materialCost} value={breakdown.materialCostLabel} />
        <Field
          label={copy.additionalCost}
          value={breakdown.additionalCostLabel}
        />
        <Field label={copy.totalCost} value={breakdown.totalCostLabel} />
        <Field label={copy.outputQty} value={breakdown.outputQtyLabel} />
        <Field label={copy.costPerUnit} value={breakdown.costPerUnitLabel} />
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">
          {copy.components}
        </h2>
        <ReportTable
          label={copy.components}
          columns={componentColumns}
          rows={componentRows}
          emptyLabel={copy.empty}
        />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">
          {copy.costLines}
        </h2>
        <ReportTable
          label={copy.costLines}
          columns={costColumns}
          rows={costRows}
          emptyLabel={copy.empty}
        />
      </section>
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular-nums">{value}</p>
    </div>
  )
}
