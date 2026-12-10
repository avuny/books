import { Badge } from "@workspace/ui/components/badge"

import type {
  AssetHandoverStatus,
  ChecklistInstanceItemStatus,
  ChecklistInstanceStatus,
  ChecklistTemplateType,
  FinalSettlementStatus,
} from "../types.js"

const TEMPLATE_TYPE_VARIANT: Record<
  ChecklistTemplateType,
  "default" | "secondary" | "outline" | "destructive"
> = {
  ONBOARDING: "default",
  OFFBOARDING: "secondary",
}

export function ChecklistTemplateTypeBadge({
  type,
  label,
}: {
  type: ChecklistTemplateType
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={TEMPLATE_TYPE_VARIANT[type]}>{label}</Badge>
}

const INSTANCE_VARIANT: Record<
  ChecklistInstanceStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  NOT_STARTED: "outline",
  IN_PROGRESS: "default",
  COMPLETED: "secondary",
  CANCELLED: "outline",
}

export function ChecklistInstanceStatusBadge({
  status,
  label,
}: {
  status: ChecklistInstanceStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={INSTANCE_VARIANT[status]}>{label}</Badge>
}

const INSTANCE_ITEM_VARIANT: Record<
  ChecklistInstanceItemStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  PENDING: "outline",
  COMPLETED: "default",
  SKIPPED: "secondary",
}

export function ChecklistInstanceItemStatusBadge({
  status,
  label,
}: {
  status: ChecklistInstanceItemStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={INSTANCE_ITEM_VARIANT[status]}>{label}</Badge>
}

const HANDOVER_VARIANT: Record<
  AssetHandoverStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  PENDING: "outline",
  HANDED_OVER: "default",
}

export function AssetHandoverStatusBadge({
  status,
  label,
}: {
  status: AssetHandoverStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={HANDOVER_VARIANT[status]}>{label}</Badge>
}

const SETTLEMENT_VARIANT: Record<
  FinalSettlementStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  DRAFT: "outline",
  REVIEWED: "secondary",
  APPROVED: "default",
  POSTED: "default",
}

export function FinalSettlementStatusBadge({
  status,
  label,
}: {
  status: FinalSettlementStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={SETTLEMENT_VARIANT[status]}>{label}</Badge>
}
