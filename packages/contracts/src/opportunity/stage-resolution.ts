import {
  OPPORTUNITY_CLOSABLE_STAGE,
  OPPORTUNITY_OPEN_STAGES,
  OPPORTUNITY_STAGES,
  type OpportunityStage,
} from "./constants.js"

export type OpportunityStageKind = "open" | "terminal"

/**
 * Canonical metadata for one seeded pipeline stage (pipeline SPEC §2.4,
 * D-CRM-1 decided 2026-11-30: fixed seeded stages, no per-organization
 * configurability). This is the single stage-resolution module: the server
 * lifecycle rules and the web board both derive their open / terminal /
 * closable checks from it instead of scattered inline comparisons, so the
 * stage model cannot silently disagree between layers.
 */
export interface OpportunityStageMetadata {
  /** The stage value. */
  stage: OpportunityStage
  /** 1-based position in the seeded order (PROSPECTING 1 … LOST 6). */
  position: number
  /** "open" for the four movable stages, "terminal" for WON / LOST. */
  kind: OpportunityStageKind
  /** True only for NEGOTIATION — the only stage a deal may be won or lost from. */
  isClosable: boolean
}

/**
 * Resolve any value to its stage metadata, or `null` when it is not one of
 * the six seeded stages. Unknown stages are rejected, never defaulted.
 */
export function resolveStage(value: unknown): OpportunityStageMetadata | null {
  if (typeof value !== "string") return null
  const position = (OPPORTUNITY_STAGES as readonly string[]).indexOf(value) + 1
  if (position === 0) return null
  const stage = value as OpportunityStage
  return {
    stage,
    position,
    kind: (OPPORTUNITY_OPEN_STAGES as readonly string[]).includes(value)
      ? "open"
      : "terminal",
    isClosable: stage === OPPORTUNITY_CLOSABLE_STAGE,
  }
}

/** True for the four non-terminal stages (PROSPECTING … NEGOTIATION). */
export function isOpenStage(value: unknown): value is OpportunityStage {
  const resolved = resolveStage(value)
  return resolved !== null && resolved.kind === "open"
}

/** True only for the terminal stages (WON, LOST). */
export function isTerminalStage(value: unknown): value is OpportunityStage {
  const resolved = resolveStage(value)
  return resolved !== null && resolved.kind === "terminal"
}

/** True only for NEGOTIATION — the only stage a deal may be won or lost from. */
export function isClosableStage(value: unknown): value is OpportunityStage {
  const resolved = resolveStage(value)
  return resolved !== null && resolved.isClosable
}

/**
 * The seeded stage order (PROSPECTING → QUALIFICATION → PROPOSAL →
 * NEGOTIATION → WON → LOST). Board column order and stage positions both
 * derive from this single array.
 */
export const OPPORTUNITY_STAGE_ORDER = OPPORTUNITY_STAGES
