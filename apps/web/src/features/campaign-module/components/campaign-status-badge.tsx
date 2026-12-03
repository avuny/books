import { Badge } from "@workspace/ui/components/badge"

import type { CampaignStatus } from "../types.js"

export interface CampaignStatusBadgeProps {
  status: CampaignStatus
  /** Already-translated label. */
  label: string
}

const STATUS_VARIANT: Record<
  CampaignStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  DRAFT: "outline",
  ACTIVE: "default",
  COMPLETED: "secondary",
  CANCELLED: "destructive",
}

export function CampaignStatusBadge({
  status,
  label,
}: CampaignStatusBadgeProps) {
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>
}
