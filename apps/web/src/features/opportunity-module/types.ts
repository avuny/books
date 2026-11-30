import type {
  CreateOpportunityInput,
  LoseOpportunityInput,
  MoveStageInput,
  OpportunityDto,
  OpportunityListItemDto,
  OpportunityOffsetListResponse,
  OpportunityOpenStage,
  OpportunityOptionDto,
  OpportunityStage,
  PipelineReportAgingBucket,
  PipelineReportAgingBucketCount,
  PipelineReportAverageDealSize,
  PipelineReportResponse,
  PipelineReportWinRate,
  PipelineResponse,
  PipelineStageSummary,
  UpdateOpportunityInput,
} from "@avuny/contracts/opportunity"
import {
  OPPORTUNITY_OPEN_STAGES,
  OPPORTUNITY_STAGE_ORDER,
  OPPORTUNITY_STAGES,
} from "@avuny/contracts/opportunity"

export type {
  CreateOpportunityInput,
  LoseOpportunityInput,
  MoveStageInput,
  OpportunityDto,
  OpportunityListItemDto,
  OpportunityOffsetListResponse,
  OpportunityOpenStage,
  OpportunityOptionDto,
  OpportunityStage,
  PipelineReportAgingBucket,
  PipelineReportAgingBucketCount,
  PipelineReportAverageDealSize,
  PipelineReportResponse,
  PipelineReportWinRate,
  PipelineResponse,
  PipelineStageSummary,
  UpdateOpportunityInput,
}
export { OPPORTUNITY_OPEN_STAGES, OPPORTUNITY_STAGE_ORDER, OPPORTUNITY_STAGES }

// UI-only types live here, never in the contracts.

/** List tab scope: every deal, or one stage. */
export type OpportunityScope = "all" | OpportunityStage

/** What the signed-in user may do with deals; used ONLY to show/hide UI. */
export interface OpportunityAbilities {
  canCreate: boolean
  canRead: boolean
  canUpdate: boolean
  canWin: boolean
  canLose: boolean
}

/** One currency total in a pipeline column (never mixed across currencies). */
export type PipelineCurrencyTotal = {
  currencyCode: string
  amountMinor: string
}
