import { Button } from "@workspace/ui/components/button"

import { ReportTable, type ReportColumn, type ReportRow } from "./report-table"

export type AssemblyInvariantOffender = {
  ref: string
  /** "key: value" pairs from the server, already flattened for display. */
  detailLabel: string
}

export type AssemblyInvariantView = {
  id: string
  title: string
  status: "pass" | "fail"
  statusLabel: string
  offenderCountLabel: string
  skippedLabel: string | null
  offenders: AssemblyInvariantOffender[]
}

export type AssemblyReconciliationViewCopy = {
  title: string
  description: string
  refresh: string
  checking: string
  ok: string
  failed: string
  noOffenders: string
  ref: string
  detail: string
  error: string
  /** "Checked {when}", filled in by the container. */
  checkedAtLine: string
}

export type AssemblyReconciliationViewProps = {
  copy: AssemblyReconciliationViewCopy
  invariants: AssemblyInvariantView[]
  isLoading: boolean
  isFetching: boolean
  error: string | null
  onRefresh: () => void
}

export function AssemblyReconciliationView(
  props: AssemblyReconciliationViewProps
) {
  const { copy, invariants, isLoading, isFetching, error, onRefresh } = props
  const failed = invariants.filter(
    (invariant) => invariant.status === "fail"
  ).length

  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby="assembly-reconciliation-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="assembly-reconciliation-title"
            className="text-sm font-semibold text-foreground"
          >
            {copy.title}
          </h2>
          <p className="text-xs text-muted-foreground">{copy.description}</p>
          <p className="text-xs text-muted-foreground">{copy.checkedAtLine}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          loading={isFetching}
          onClick={onRefresh}
        >
          {isFetching ? copy.checking : copy.refresh}
        </Button>
      </div>

      {error ? (
        <p className="text-sm text-destructive">{copy.error}</p>
      ) : isLoading ? (
        <div
          className="h-24 animate-pulse rounded-md bg-muted/40"
          aria-hidden
        />
      ) : (
        <>
          <p
            className={
              failed === 0
                ? "text-sm text-foreground"
                : "text-sm text-destructive"
            }
          >
            {failed === 0 ? copy.ok : copy.failed}
          </p>
          <ul className="flex flex-col gap-2">
            {invariants.map((invariant) => {
              const columns: ReportColumn[] = [
                { key: "ref", header: copy.ref },
                { key: "detail", header: copy.detail },
              ]
              const rows: ReportRow[] = invariant.offenders.map(
                (offender, index) => ({
                  key: `${invariant.id}-${index}`,
                  cells: { ref: offender.ref, detail: offender.detailLabel },
                })
              )
              return (
                <li
                  key={invariant.id}
                  className="flex flex-col gap-2 rounded-md border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-foreground">
                      {invariant.id} · {invariant.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={
                          invariant.status === "pass"
                            ? "rounded-full bg-muted px-2 py-0.5 text-muted-foreground"
                            : "rounded-full bg-destructive/10 px-2 py-0.5 text-destructive"
                        }
                      >
                        {invariant.statusLabel}
                      </span>
                      <span className="text-muted-foreground">
                        {invariant.offenderCountLabel}
                      </span>
                      {invariant.skippedLabel ? (
                        <span className="text-muted-foreground">
                          {invariant.skippedLabel}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {invariant.offenders.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {copy.noOffenders}
                    </p>
                  ) : (
                    <ReportTable
                      label={`${invariant.id} ${invariant.offenderCountLabel}`}
                      columns={columns}
                      rows={rows}
                      emptyLabel={copy.noOffenders}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
