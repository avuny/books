import type { ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import type { AssemblyCostTypeDto } from "../types"

export type AssemblyCostTypeDetailsViewCopy = {
  backLabel: string
  kindLabel: string
  rateLabel: string
  unitLabel: string
  statusLabel: string
  expenseAccountLabel: string
  notesLabel: string
  createdLabel: string
  updatedLabel: string
  /** Explains why a seeded default cannot be deleted. */
  defaultHint: string
}

export interface AssemblyCostTypeDetailsViewProps {
  costType: AssemblyCostTypeDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the cost type when loading failed. */
  errorMessage?: string | null
  copy: AssemblyCostTypeDetailsViewCopy
  /** Already localized: "Labor", "Machine time", ... */
  kindText: string
  /** Already formatted for the organization currency; "—" when no rate. */
  rateText: string
  /** Already localized: "Default" / "Active" / "Inactive". */
  statusText: string
  /** Already formatted "5600 Manufacturing Cost Absorbed"; "—" when the type names no account. */
  expenseAccountText: string
  /** Already formatted for the current locale. */
  createdAt: string
  updatedAt: string
  onBack?: () => void
  /** Usually <AssemblyCostTypeButton />; omit when the user can't edit. */
  editAction?: ReactNode
}

// UI only. No i18n, API, auth or navigation knowledge.
export function AssemblyCostTypeDetailsView({
  costType,
  isLoading,
  errorMessage,
  copy,
  kindText,
  rateText,
  statusText,
  expenseAccountText,
  createdAt,
  updatedAt,
  onBack,
  editAction,
}: AssemblyCostTypeDetailsViewProps) {
  return (
    <div className="flex flex-col gap-6">
      {onBack ? (
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {copy.backLabel}
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4" aria-busy>
          <Skeleton className="h-7 w-1/3" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : !costType ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="min-w-0 text-xl font-semibold text-foreground">
              {costType.name}
            </h1>
            {editAction}
          </div>

          {costType.isDefault ? (
            <p className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
              {copy.defaultHint}
            </p>
          ) : null}

          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.kindLabel}
              </dt>
              <dd className="text-foreground">{kindText}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.rateLabel}
              </dt>
              <dd className="text-foreground tabular-nums">{rateText}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.unitLabel}
              </dt>
              <dd className="text-foreground">{costType.unitLabel ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.statusLabel}
              </dt>
              <dd className="text-foreground">{statusText}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.expenseAccountLabel}
              </dt>
              <dd className="text-foreground">{expenseAccountText}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.createdLabel}
              </dt>
              <dd className="text-foreground">{createdAt}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.updatedLabel}
              </dt>
              <dd className="text-foreground">{updatedAt}</dd>
            </div>
          </dl>

          {costType.notes ? (
            <section className="grid gap-2">
              <h2 className="text-sm font-medium text-foreground">
                {copy.notesLabel}
              </h2>
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                {costType.notes}
              </p>
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}
