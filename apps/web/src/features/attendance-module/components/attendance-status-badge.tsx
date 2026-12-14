import { Badge } from "@workspace/ui/components/badge"

import type {
  AttendanceCorrectionStatus,
  AttendanceRecordStatus,
  AttendanceStatus,
} from "../types.js"

export interface AttendanceStatusBadgeProps {
  status: AttendanceStatus
  /** Already-translated label. */
  label: string
}

const STATUS_VARIANT: Record<
  AttendanceStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  ACTIVE: "default",
  INACTIVE: "secondary",
}

export function AttendanceStatusBadge({
  status,
  label,
}: AttendanceStatusBadgeProps) {
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>
}

export interface AttendanceRecordStatusBadgeProps {
  status: AttendanceRecordStatus
  /** Already-translated label. */
  label: string
}

const RECORD_STATUS_VARIANT: Record<
  AttendanceRecordStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  OPEN: "default",
  CLOSED: "secondary",
  CORRECTED: "outline",
}

export function AttendanceRecordStatusBadge({
  status,
  label,
}: AttendanceRecordStatusBadgeProps) {
  return <Badge variant={RECORD_STATUS_VARIANT[status]}>{label}</Badge>
}

export interface AttendanceCorrectionStatusBadgeProps {
  status: AttendanceCorrectionStatus
  /** Already-translated label. */
  label: string
}

const CORRECTION_STATUS_VARIANT: Record<
  AttendanceCorrectionStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  PENDING: "secondary",
  APPROVED: "default",
  REJECTED: "destructive",
}

export function AttendanceCorrectionStatusBadge({
  status,
  label,
}: AttendanceCorrectionStatusBadgeProps) {
  return <Badge variant={CORRECTION_STATUS_VARIANT[status]}>{label}</Badge>
}
