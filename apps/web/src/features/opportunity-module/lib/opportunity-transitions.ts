import {
  isClosableStage,
  isOpenStage,
  resolveStage,
  type OpportunityStage,
} from "@avuny/contracts/opportunity"

/** Which lifecycle actions the UI may offer for a deal in this stage. */
export interface AllowedOpportunityActions {
  /** Move to another open stage (advance endpoint). */
  canAdvance: boolean
  /** Mark won (NEGOTIATION + converted party). */
  canWin: boolean
  /** Mark lost (NEGOTIATION + reason). */
  canLose: boolean
  /** Reopen to NEGOTIATION (LOST only; WON never reopens). */
  canReopen: boolean
  /** NEGOTIATION without a converted party: Win is offered but blocked. */
  winNeedsParty: boolean
}

/**
 * Stage-kind check from the canonical contracts resolver (pipeline
 * PIP-P3). Re-exported so the board and detail views keep importing it
 * from this feature module.
 */
export { isOpenStage }

/**
 * Pure mirror of the server lifecycle (deal SPEC §3.1, DEAL-R5). The server
 * still enforces every transition; this only decides what the UI offers.
 * Stage moves go through advance / win / lose / reopen — never a generic
 * PATCH stage (DEAL-R6). An unknown stage offers no actions.
 */
export function allowedOpportunityActions(
  stage: OpportunityStage,
  hasParty: boolean
): AllowedOpportunityActions {
  const open = isOpenStage(stage)
  const closable = isClosableStage(stage)
  return {
    canAdvance: open,
    canWin: closable && hasParty,
    canLose: closable,
    canReopen: resolveStage(stage)?.stage === "LOST",
    winNeedsParty: closable && !hasParty,
  }
}
