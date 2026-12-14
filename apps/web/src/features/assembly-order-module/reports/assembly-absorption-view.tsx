import { Input } from "@workspace/ui/components/input"

import { ReportTable, type ReportColumn, type ReportRow } from "./report-table"

export type AssemblyAbsorptionCostTypeRow = {
  key: string
  costTypeLabel: string
  accountLabel: string
  /** Already formatted for the organization currency. */
  absorbedLabel: string
}

export type AssemblyAbsorptionAccountRow = {
  key: string
  accountLabel: string
  /** Already formatted for the organization currency. */
  actualLabel: string
  costTypeCount: number
}

export type AssemblyAbsorptionIncompleteRow = {
  key: string
  costTypeLabel: string
  absorbedLabel: string
}

export type AssemblyAbsorptionViewCopy = {
  title: string
  description: string
  absorbed: string
  actual: string
  difference: string
  /** "Under absorbed", "Over absorbed" or "Fully absorbed". */
  varianceLabel: string
  account: string
  costType: string
  absorbedTitle: string
  actualTitle: string
  incompleteTitle: string
  /** "3 cost types have no expense account...", already pluralized. */
  incompleteBody: string
  fromDate: string
  toDate: string
  empty: string
}

export type AssemblyAbsorptionViewProps = {
  copy: AssemblyAbsorptionViewCopy
  period: { from: string; to: string }
  onFromChange: (value: string) => void
  onToChange: (value: string) => void
  /** Already formatted totals. */
  absorbedLabel: string
  actualLabel: string
  differenceLabel: string
  /** One line per thing the reader must know before trusting the numbers. */
  notices: string[]
  accounts: AssemblyAbsorptionAccountRow[]
  costTypes: AssemblyAbsorptionCostTypeRow[]
  incomplete: AssemblyAbsorptionIncompleteRow[]
  isLoading: boolean
  error: string | null
}

export function AssemblyAbsorptionView(props: AssemblyAbsorptionViewProps) {
  const { copy, period, onFromChange, onToChange, notices } = props

  const cards = [
    { key: "absorbed", label: copy.absorbed, value: props.absorbedLabel },
    { key: "actual", label: copy.actual, value: props.actualLabel },
    {
      key: "difference",
      label: copy.difference,
      value: props.differenceLabel,
      hint: copy.varianceLabel,
    },
  ]

  const costTypeColumns: ReportColumn[] = [
    { key: "costType", header: copy.costType },
    { key: "account", header: copy.account },
    { key: "absorbed", header: copy.absorbed, align: "end" },
  ]
  const costTypeRows: ReportRow[] = props.costTypes.map((row) => ({
    key: row.key,
    cells: {
      costType: row.costTypeLabel,
      account: row.accountLabel,
      absorbed: row.absorbedLabel,
    },
  }))

  const accountColumns: ReportColumn[] = [
    { key: "account", header: copy.account },
    { key: "actual", header: copy.actual, align: "end" },
  ]
  const accountRows: ReportRow[] = props.accounts.map((row) => ({
    key: row.key,
    cells: { account: row.accountLabel, actual: row.actualLabel },
  }))

  const incompleteColumns: ReportColumn[] = [
    { key: "costType", header: copy.costType },
    { key: "absorbed", header: copy.absorbed, align: "end" },
  ]
  const incompleteRows: ReportRow[] = props.incomplete.map((row) => ({
    key: row.key,
    cells: { costType: row.costTypeLabel, absorbed: row.absorbedLabel },
  }))

  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="assembly-absorption-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="assembly-absorption-title"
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

      {props.error ? (
        <p role="alert" className="text-sm text-destructive">
          {props.error}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.key} className="rounded-lg border px-4 py-3">
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <p className="text-lg font-semibold text-foreground tabular-nums">
              {card.value}
            </p>
            {card.hint ? (
              <p className="text-xs text-muted-foreground">{card.hint}</p>
            ) : null}
          </div>
        ))}
      </div>

      {notices.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {notices.map((notice) => (
            <li
              key={notice}
              className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground"
            >
              {notice}
            </li>
          ))}
        </ul>
      ) : null}

      {props.isLoading ? (
        <p className="text-sm text-muted-foreground" aria-busy>
          …
        </p>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="grid gap-2">
              <h3 className="text-xs font-medium text-muted-foreground">
                {copy.absorbedTitle}
              </h3>
              <ReportTable
                label={copy.absorbedTitle}
                columns={costTypeColumns}
                rows={costTypeRows}
                emptyLabel={copy.empty}
              />
            </div>
            <div className="grid gap-2">
              <h3 className="text-xs font-medium text-muted-foreground">
                {copy.actualTitle}
              </h3>
              <ReportTable
                label={copy.actualTitle}
                columns={accountColumns}
                rows={accountRows}
                emptyLabel={copy.empty}
              />
            </div>
          </div>

          {incompleteRows.length > 0 ? (
            <div className="grid gap-2">
              <h3 className="text-xs font-medium text-muted-foreground">
                {copy.incompleteTitle}
              </h3>
              <p className="text-xs text-muted-foreground">
                {copy.incompleteBody}
              </p>
              <ReportTable
                label={copy.incompleteTitle}
                columns={incompleteColumns}
                rows={incompleteRows}
                emptyLabel={copy.empty}
              />
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}
