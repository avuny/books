import { Badge } from "@workspace/ui/components/badge"

import type { LeaveRequestStatus } from "../types.js"

export interface LeaveStatusBadgeProps {
  status: LeaveRequestStatus
  /** Already-translated label. */
  label: string
}

const STATUS_VARIANT: Record<
  LeaveRequestStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  DRAFT: "outline",
  PENDING: "secondary",
  APPROVED: "default",
  REJECTED: "destructive",
  CANCELLED: "outline",
}

export function LeaveStatusBadge({ status, label }: LeaveStatusBadgeProps) {
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>
}
