import { Badge } from "@workspace/ui/components/badge"

import type { BatchListItem } from "../types"

export type BatchCardLabels = {
  manufacturedOn: string
  expiresOn: string
  shelfLife: string
  notes: string
}

type BatchCardProps = {
  batch: BatchListItem
  /** Already localized by the caller: the badge text for this batch's status. */
  statusLabel: string
  /** Already formatted for the viewer's locale and timezone. */
  manufacturedOn: string
  expiresOn: string
  shelfLife: string
  labels: BatchCardLabels
}

/**
 * One batch at phone width (#1740). The table needs six columns and the last
 * three fall outside a 390px viewport, so below `md` the row becomes a card that
 * carries every field the table carries, stacked rather than clipped.
 */
export function BatchCard({
  batch,
  statusLabel,
  manufacturedOn,
  expiresOn,
  shelfLife,
  labels,
}: BatchCardProps) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        {/* A batch number is long and has no spaces: let it wrap rather than push the badge off. */}
        <span className="font-medium break-all">{batch.batchNumber}</span>
        <BatchStatusBadge status={batch.status} label={statusLabel} />
      </div>

      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">{labels.manufacturedOn}</dt>
        <dd className="tabular-nums">{manufacturedOn}</dd>
        <dt className="text-muted-foreground">{labels.expiresOn}</dt>
        <dd className="tabular-nums">{expiresOn}</dd>
        <dt className="text-muted-foreground">{labels.shelfLife}</dt>
        <dd className="tabular-nums">{shelfLife}</dd>
      </dl>

      {batch.notes ? (
        <p className="mt-2 text-sm break-words text-muted-foreground">
          {labels.notes}: {batch.notes}
        </p>
      ) : null}
    </div>
  )
}

/** The status badge. Colour only distinguishes the states an operator acts on. */
export function BatchStatusBadge({
  status,
  label,
}: {
  status: BatchListItem["status"]
  label: string
}) {
  const variant =
    status === "available"
      ? "secondary"
      : status === "quarantined"
        ? "outline"
        : "destructive"
  return <Badge variant={variant}>{label}</Badge>
}
