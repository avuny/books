import { Badge } from "@workspace/ui/components/badge"

import type { LeadStatus } from "../types.js"

export interface LeadStatusBadgeProps {
  status: LeadStatus
  /** Already-translated label. */
  label: string
}

const STATUS_VARIANT: Record<
  LeadStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  NEW: "outline",
  CONTACTED: "secondary",
  QUALIFIED: "default",
  DISQUALIFIED: "destructive",
  CONVERTED: "secondary",
}

export function LeadStatusBadge({ status, label }: LeadStatusBadgeProps) {
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>
}
