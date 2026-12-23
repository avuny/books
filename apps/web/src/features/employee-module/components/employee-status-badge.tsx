import { Badge } from "@workspace/ui/components/badge"

import type { EmployeeStatus } from "../types.js"

export interface EmployeeStatusBadgeProps {
  status: EmployeeStatus
  /** Already-translated label. */
  label: string
}

const STATUS_VARIANT: Record<
  EmployeeStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  DRAFT: "outline",
  ACTIVE: "default",
  ON_LEAVE: "secondary",
  SUSPENDED: "secondary",
  TERMINATED: "destructive",
}

export function EmployeeStatusBadge({
  status,
  label,
}: EmployeeStatusBadgeProps) {
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>
}
