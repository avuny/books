import type { DragEvent, KeyboardEvent } from "react"

import { Button } from "@workspace/ui/components/button"

import { OpportunityStageBadge } from "../components/index.js"
import type { OpportunityListItemDto } from "../types.js"

export interface OpportunityCardProps {
  opportunity: OpportunityListItemDto
  leadName: string
  ownerName: string
  /** Already formatted for the current locale (amount + currency). */
  amountLabel: string
  /** Already formatted for the current locale; "" when no expected close date. */
  expectedCloseDateLabel: string
  /** Already-translated stage label; omit to hide the badge. */
  stageLabel?: string
  /** Only true when the deal's stage is open (the caller decides). */
  draggable: boolean
  onClick: () => void
  /** NEGOTIATION cards only, permission-gated by the caller. */
  onWin?: () => void
  /** NEGOTIATION cards only, permission-gated by the caller. */
  onLose?: () => void
  /** Already-translated label for the Win button. */
  winLabel?: string
  /** Already-translated label for the Lose button. */
  loseLabel?: string
  /** Win is offered but blocked (the deal has no converted party). */
  winDisabled?: boolean
  /** Already-translated hint shown under the buttons when Win is disabled. */
  winHint?: string
}

// UI only. No i18n, API, auth or navigation knowledge.
// Drag is mouse-only: keyboard users open the card and move the deal from
// the detail page, which offers the same move via the Advance dialog.
export function OpportunityCard({
  opportunity,
  leadName,
  ownerName,
  amountLabel,
  expectedCloseDateLabel,
  stageLabel,
  draggable,
  onClick,
  onWin,
  onLose,
  winLabel,
  loseLabel,
  winDisabled,
  winHint,
}: OpportunityCardProps) {
  const handleDragStart = (event: DragEvent<HTMLDivElement>) => {
    if (!draggable) return
    event.dataTransfer.setData("text/plain", opportunity.id)
    event.dataTransfer.effectAllowed = "move"
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      onClick()
    }
  }

  const showActions = onWin !== undefined || onLose !== undefined

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={opportunity.title}
      draggable={draggable}
      onDragStart={handleDragStart}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={
        draggable
          ? "cursor-grab rounded-lg border border-border bg-card p-3 text-card-foreground shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 active:cursor-grabbing"
          : "cursor-pointer rounded-lg border border-border bg-card p-3 text-card-foreground shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-medium text-foreground">
          {opportunity.title}
        </p>
        {stageLabel ? (
          <OpportunityStageBadge stage={opportunity.stage} label={stageLabel} />
        ) : null}
      </div>
      <p className="mt-1 truncate text-sm text-muted-foreground">{leadName}</p>
      <p className="mt-2 text-sm font-semibold text-foreground tabular-nums">
        {amountLabel}
      </p>
      {expectedCloseDateLabel ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {expectedCloseDateLabel}
        </p>
      ) : null}
      <p className="mt-1 truncate text-xs text-muted-foreground">{ownerName}</p>

      {showActions ? (
        <div
          className="mt-3 flex gap-2"
          onClick={(event) => event.stopPropagation()}
        >
          {onWin && winLabel ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={winDisabled}
              onClick={onWin}
            >
              {winLabel}
            </Button>
          ) : null}
          {onLose && loseLabel ? (
            <Button type="button" variant="outline" size="sm" onClick={onLose}>
              {loseLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
      {winDisabled && winHint ? (
        <p className="mt-2 text-xs text-muted-foreground">{winHint}</p>
      ) : null}
    </div>
  )
}
