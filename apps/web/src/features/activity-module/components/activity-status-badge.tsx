import { Badge } from "@workspace/ui/components/badge"

import type { ActivityStatus } from "../types.js"

export interface ActivityStatusBadgeProps {
  status: ActivityStatus
  /** Already-translated label. */
  label: string
}

const STATUS_VARIANT: Record<
  ActivityStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  OPEN: "outline",
  COMPLETED: "secondary",
  CANCELLED: "destructive",
}

export function ActivityStatusBadge({
  status,
  label,
}: ActivityStatusBadgeProps) {
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>
}
