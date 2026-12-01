import {
  OPPORTUNITY_STAGE_ORDER,
  type OpportunityListItemDto,
  type OpportunityOpenStage,
  type PipelineStageSummary,
} from "../types.js"
import type { OpportunityCardProps } from "../pipeline/opportunity-card.js"
import type { PipelineBoardColumn } from "../pipeline/pipeline-board-view.js"

export type BuildPipelineColumnsArgs = {
  stages: PipelineStageSummary[]
  items: OpportunityListItemDto[]
  getStageLabel: (stage: string) => string
  /** Already formatted per-currency totals joined with " · "; "" when none. */
  formatTotal: (totals: PipelineStageSummary["totals"]) => string
  buildCardProps: (item: OpportunityListItemDto) => OpportunityCardProps
}

/**
 * Pure column builder for the pipeline board (DEAL-AC5): one column per
 * stage in the canonical `OPPORTUNITY_STAGE_ORDER`, counts and per-currency
 * totals from the server summaries, cards filtered to their own stage. A
 * stage with no summary renders as an empty column (count 0, no total,
 * no cards).
 */
export function buildPipelineColumns({
  stages,
  items,
  getStageLabel,
  formatTotal,
  buildCardProps,
}: BuildPipelineColumnsArgs): PipelineBoardColumn[] {
  return OPPORTUNITY_STAGE_ORDER.map((stage) => {
    const summary = stages.find((item) => item.stage === stage)
    return {
      stage,
      label: getStageLabel(stage),
      count: summary?.count ?? 0,
      totalLabel: formatTotal(summary?.totals ?? []),
      cards: items.filter((item) => item.stage === stage).map(buildCardProps),
    }
  })
}

export type ResolveDropTargetArgs = {
  canUpdate: boolean
  items: OpportunityListItemDto[]
  opportunityId: string
  targetStage: OpportunityOpenStage
}

/**
 * Pure drop-target resolution for the board: a drop opens the advance
 * dialog only when the user may update, the dragged deal exists, and the
 * target stage differs from its current stage. Otherwise there is no move.
 */
export function resolveDropTarget({
  canUpdate,
  items,
  opportunityId,
  targetStage,
}: ResolveDropTargetArgs): {
  opportunity: OpportunityListItemDto
  targetStage: OpportunityOpenStage
} | null {
  if (!canUpdate) return null
  const opportunity = items.find((item) => item.id === opportunityId)
  if (!opportunity || opportunity.stage === targetStage) return null
  return { opportunity, targetStage }
}
