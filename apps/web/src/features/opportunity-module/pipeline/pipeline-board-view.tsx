import type { DragEvent } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { isOpenStage } from "../lib/opportunity-transitions.js"
import type { OpportunityOpenStage, OpportunityStage } from "../types.js"
import {
  OpportunityCard,
  type OpportunityCardProps,
} from "./opportunity-card.js"

export interface PipelineBoardColumn {
  stage: OpportunityStage
  label: string
  count: number
  /** Already formatted per-currency totals joined with " · "; "" when none. */
  totalLabel: string
  cards: OpportunityCardProps[]
}

export type PipelineBoardViewCopy = {
  title: string
  description: string
  backLabel: string
  emptyStage: string
  totalLabel: string
}

export interface PipelineBoardViewProps {
  columns: PipelineBoardColumn[]
  isLoading: boolean
  /** Already localized. Shown instead of the board when loading failed. */
  errorMessage?: string | null
  copy: PipelineBoardViewCopy
  onBack: () => void
  onDropCard: (opportunityId: string, targetStage: OpportunityOpenStage) => void
}

// UI only. No i18n, API, auth or navigation knowledge.
// Only open-stage columns accept drops; WON/LOST columns are not drop
// targets. Cards carry their own drag start (the card sets the dragged
// opportunity id on the dataTransfer); this view only handles the drop.
export function PipelineBoardView({
  columns,
  isLoading,
  errorMessage,
  copy,
  onBack,
  onDropCard,
}: PipelineBoardViewProps) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
          {copy.backLabel}
        </Button>
      </div>
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">{copy.title}</h1>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </div>

      {isLoading ? (
        <div className="flex gap-4 overflow-x-auto pb-4" aria-busy="true">
          {columns.length > 0
            ? columns.map((column) => (
                <div
                  key={column.stage}
                  className="w-72 shrink-0 space-y-2 sm:w-80"
                >
                  <Skeleton className="h-5 w-1/2" />
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ))
            : null}
        </div>
      ) : errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {columns.map((column) => (
            <PipelineBoardColumnView
              key={column.stage}
              column={column}
              copy={copy}
              onDropCard={onDropCard}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function PipelineBoardColumnView({
  column,
  copy,
  onDropCard,
}: {
  column: PipelineBoardColumn
  copy: PipelineBoardViewCopy
  onDropCard: PipelineBoardViewProps["onDropCard"]
}) {
  const isDropTarget = isOpenStage(column.stage)

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = "move"
  }

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    const opportunityId = event.dataTransfer.getData("text/plain")
    if (!opportunityId) return
    onDropCard(opportunityId, column.stage as OpportunityOpenStage)
  }

  return (
    <section
      aria-label={column.label}
      className="w-72 shrink-0 rounded-lg border border-border bg-muted/50 p-3 sm:w-80"
      onDragOver={isDropTarget ? handleDragOver : undefined}
      onDrop={isDropTarget ? handleDrop : undefined}
    >
      <header className="mb-3 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            {column.label}
          </h2>
          <span className="text-sm text-muted-foreground tabular-nums">
            {column.count}
          </span>
        </div>
        {column.totalLabel ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            {copy.totalLabel}: {column.totalLabel}
          </p>
        ) : null}
      </header>
      <div className="flex flex-col gap-2">
        {column.cards.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {copy.emptyStage}
          </p>
        ) : (
          column.cards.map((card) => (
            <OpportunityCard key={card.opportunity.id} {...card} />
          ))
        )}
      </div>
    </section>
  )
}
