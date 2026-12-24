// UI only. No i18n, API, auth or navigation knowledge: copy, state and
// callbacks arrive already resolved from the container/provider.
import { Building2Icon } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import type { BranchColumnState, BranchFilterViewState } from "../lib"
import type { BranchFilterSelection } from "../types"

export type BranchFilterCopy = {
  label: string
  all: string
  loading: string
  error: string
  retry: string
  permissionDenied: string
  empty: string
  singleAria: (branch: string) => string
  optionAria: (branch: string) => string
}

export type BranchFilterViewProps = {
  copy: BranchFilterCopy
  state: BranchFilterViewState
  onSelect?: (selection: BranchFilterSelection) => void
  onRetry?: () => void
}

/**
 * Per-module branch filter seam (#665 slice 3): all-branches vs
 * single-branch states behind the typed provider in `../types`.
 * Deliberately unconnected and unmounted until B4/B5 per-module reads land
 * — selecting here only reports the choice to the provider; the server
 * scopes the records, this control filters nothing in the browser.
 */
export function BranchFilterView({
  copy,
  state,
  onSelect,
  onRetry,
}: BranchFilterViewProps) {
  return (
    <div
      data-testid="branch-filter"
      data-state={state.kind}
      role="group"
      aria-label={copy.label}
      className="flex min-w-0 flex-wrap items-center gap-2"
    >
      {state.kind === "loading" ? (
        <span aria-busy="true" aria-label={copy.loading}>
          <Skeleton className="h-8 w-40" />
        </span>
      ) : state.kind === "error" ? (
        <>
          <p role="alert" className="text-sm text-destructive">
            {copy.error}
          </p>
          {onRetry ? (
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {copy.retry}
            </Button>
          ) : null}
        </>
      ) : state.kind === "permission-denied" ? (
        <p role="alert" className="text-sm text-muted-foreground">
          {copy.permissionDenied}
        </p>
      ) : state.kind === "empty" ? (
        <p className="text-sm text-muted-foreground">{copy.empty}</p>
      ) : state.kind === "single" ? (
        <span
          aria-label={copy.singleAria(state.branch.label)}
          className="inline-flex min-w-0 items-center gap-1.5 text-sm text-foreground"
        >
          <Building2Icon
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden
          />
          <span className="truncate">{state.branch.label}</span>
          {state.branch.code ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              {state.branch.code}
            </span>
          ) : null}
        </span>
      ) : (
        state.options.map((option) => {
          const selection: BranchFilterSelection =
            option.kind === "all"
              ? { kind: "all" }
              : { kind: "branch", branchId: option.branch.id }
          const current =
            state.selection.kind === selection.kind &&
            (selection.kind === "all" ||
              (state.selection.kind === "branch" &&
                state.selection.branchId === selection.branchId))
          const label = option.kind === "all" ? copy.all : option.branch.label
          return (
            <Button
              key={option.kind === "all" ? "all" : option.branch.id}
              type="button"
              variant={current ? "default" : "outline"}
              size="sm"
              aria-pressed={current}
              aria-label={copy.optionAria(label)}
              disabled={onSelect === undefined}
              onClick={() => onSelect?.(selection)}
            >
              <span className="truncate">{label}</span>
              {option.kind === "branch" && option.branch.code ? (
                <span className="shrink-0 text-xs opacity-70">
                  {option.branch.code}
                </span>
              ) : null}
            </Button>
          )
        })
      )}
    </div>
  )
}

export type BranchColumnCopy = {
  unassigned: string
  viaWarehouse: (warehouse: string) => string
}

/**
 * Branch column/badge for one record (#665 slice 3). The branch — including
 * a warehouse-derived one — arrives resolved by the server/provider; this
 * badge derives nothing and shows the unassigned copy where a record has
 * no branch.
 */
export function BranchColumnBadge({
  copy,
  state,
}: {
  copy: BranchColumnCopy
  state: BranchColumnState
}) {
  if (state.kind === "unassigned") {
    return (
      <span
        data-testid="branch-column"
        data-state="unassigned"
        className="text-sm text-muted-foreground"
      >
        {copy.unassigned}
      </span>
    )
  }
  return (
    <span
      data-testid="branch-column"
      data-state="branch"
      className="inline-flex min-w-0 items-center gap-1.5 text-sm text-foreground"
    >
      <Building2Icon
        className="size-4 shrink-0 text-muted-foreground"
        aria-hidden
      />
      <span className="truncate">{state.label}</span>
      {state.code ? (
        <span className="shrink-0 text-xs text-muted-foreground">
          {state.code}
        </span>
      ) : null}
      {state.viaWarehouse ? (
        <span className="truncate text-xs text-muted-foreground">
          {copy.viaWarehouse(state.viaWarehouse)}
        </span>
      ) : null}
    </span>
  )
}
