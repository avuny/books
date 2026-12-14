import { Badge } from "@workspace/ui/components/badge"

import type { OpportunityStage } from "../types.js"

export interface OpportunityStageBadgeProps {
  stage: OpportunityStage
  /** Already-translated label. */
  label: string
}

const STAGE_VARIANT: Record<
  OpportunityStage,
  "default" | "secondary" | "outline" | "destructive"
> = {
  PROSPECTING: "outline",
  QUALIFICATION: "secondary",
  PROPOSAL: "secondary",
  NEGOTIATION: "default",
  WON: "default",
  LOST: "destructive",
}

export function OpportunityStageBadge({
  stage,
  label,
}: OpportunityStageBadgeProps) {
  return <Badge variant={STAGE_VARIANT[stage]}>{label}</Badge>
}
