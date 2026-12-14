import { Badge } from "@workspace/ui/components/badge"

import type { OrgStructureStatus } from "../types.js"

export interface OrgStatusBadgeProps {
  status: OrgStructureStatus
  /** Already-translated label. */
  label: string
}

const STATUS_VARIANT: Record<
  OrgStructureStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  ACTIVE: "default",
  INACTIVE: "secondary",
}

export function OrgStatusBadge({ status, label }: OrgStatusBadgeProps) {
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>
}
