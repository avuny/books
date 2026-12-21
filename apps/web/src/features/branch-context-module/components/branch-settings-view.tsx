// UI only. No i18n, API, auth or navigation knowledge: copy, state and
// callbacks arrive already resolved from the container/provider.
import { Building2Icon } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import type { BranchSettingsViewState } from "../lib"

export type BranchSettingsCopy = {
  title: string
  description: string
  loading: string
  error: string
  retry: string
  permissionDenied: string
  emptyTitle: string
  emptyDescription: string
  create: string
  edit: string
  deactivate: string
  setDefault: string
  defaultLabel: string
  inactiveLabel: string
  warehousesLabel: string
  membersLabel: string
  noneAssigned: string
  blockersLabel: string
  /** Accessible names carrying the branch, e.g. "Edit Main". */
  editAria: (branch: string) => string
  deactivateAria: (branch: string) => string
  setDefaultAria: (branch: string) => string
}

export type BranchSettingsViewProps = {
  copy: BranchSettingsCopy
  state: BranchSettingsViewState
  onCreate?: () => void
  onEdit?: (branchId: string) => void
  onDeactivate?: (branchId: string) => void
  onSetDefault?: (branchId: string) => void
  onRetry?: () => void
}

/**
 * Settings → Operational Branches management seam (#665 slice 2): the list,
 * create/edit entry points, deactivate/default actions, server-resolved
 * blockers and warehouse/member assignment views, behind the typed provider
 * in `../types`. Deliberately unconnected and unmounted until B1 (#658)
 * branch contracts and B3 (#660) member scope land — no endpoint is guessed,
 * and `canManage` only hides UI; the server enforces.
 */
export function BranchSettingsView({
  copy,
  state,
  onCreate,
  onEdit,
  onDeactivate,
  onSetDefault,
  onRetry,
}: BranchSettingsViewProps) {
  const canCreate =
    (state.kind === "ready" || state.kind === "empty") &&
    state.canManage &&
    onCreate !== undefined
  return (
    <section
      data-testid="branch-settings"
      data-state={state.kind}
      aria-label={copy.title}
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-foreground">
            {copy.title}
          </h2>
          <p className="text-sm text-muted-foreground">{copy.description}</p>
        </div>
        {canCreate ? (
          <Button type="button" onClick={onCreate}>
            {copy.create}
          </Button>
        ) : null}
      </div>

      {state.kind === "loading" ? (
        <div className="grid gap-3" aria-busy="true" aria-label={copy.loading}>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : state.kind === "error" ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">
            {copy.error}
          </p>
          {onRetry ? (
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {copy.retry}
            </Button>
          ) : null}
        </div>
      ) : state.kind === "permission-denied" ? (
        <p
          role="alert"
          className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground"
        >
          {copy.permissionDenied}
        </p>
      ) : state.kind === "empty" ? (
        <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-border px-6 py-16 text-center">
          <p className="text-sm font-medium text-foreground">
            {copy.emptyTitle}
          </p>
          <p className="text-sm text-muted-foreground">
            {copy.emptyDescription}
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {state.rows.map(({ branch, canDeactivate, canSetDefault }) => (
            <li
              key={branch.id}
              data-branch-id={branch.id}
              className="min-w-0 rounded-lg border border-border bg-card p-4 text-card-foreground"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Building2Icon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <span className="truncate font-medium">{branch.label}</span>
                  {branch.code ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {branch.code}
                    </span>
                  ) : null}
                  {branch.isDefault ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {copy.defaultLabel}
                    </span>
                  ) : null}
                  {!branch.isActive ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {copy.inactiveLabel}
                    </span>
                  ) : null}
                </div>
                {state.canManage ? (
                  <div className="flex flex-wrap gap-2">
                    {onEdit ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={copy.editAria(branch.label)}
                        onClick={() => onEdit(branch.id)}
                      >
                        {copy.edit}
                      </Button>
                    ) : null}
                    {canSetDefault && onSetDefault ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={copy.setDefaultAria(branch.label)}
                        onClick={() => onSetDefault(branch.id)}
                      >
                        {copy.setDefault}
                      </Button>
                    ) : null}
                    {onDeactivate ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!canDeactivate}
                        aria-label={copy.deactivateAria(branch.label)}
                        onClick={() => onDeactivate(branch.id)}
                      >
                        {copy.deactivate}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">
                    {copy.warehousesLabel}
                  </dt>
                  <dd className="truncate text-foreground">
                    {branch.warehouses.length > 0
                      ? branch.warehouses.join(", ")
                      : copy.noneAssigned}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">
                    {copy.membersLabel}
                  </dt>
                  <dd className="truncate text-foreground">
                    {branch.members.length > 0
                      ? branch.members.join(", ")
                      : copy.noneAssigned}
                  </dd>
                </div>
              </dl>
              {branch.blockers.length > 0 ? (
                <div className="mt-3 text-sm">
                  <p className="text-xs text-muted-foreground">
                    {copy.blockersLabel}
                  </p>
                  <ul className="list-inside list-disc text-destructive">
                    {branch.blockers.map((blocker) => (
                      <li key={blocker}>{blocker}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
