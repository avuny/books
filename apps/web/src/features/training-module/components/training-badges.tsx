
import { Badge } from "@workspace/ui/components/badge"

import type {
  CertificationReminderStatus,
  CertificationValidity,
  CourseStatus,
  EnrollmentResult,
  EnrollmentStatus,
  TrainingSessionStatus,
} from "../types.js"

type Variant = "default" | "secondary" | "outline" | "destructive"

const COURSE_VARIANT: Record<CourseStatus, Variant> = {
  ACTIVE: "default",
  ARCHIVED: "outline",
}

export function CourseStatusBadge({
  status,
  label,
}: {
  status: CourseStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={COURSE_VARIANT[status]}>{label}</Badge>
}

const SESSION_VARIANT: Record<TrainingSessionStatus, Variant> = {
  DRAFT: "outline",
  SCHEDULED: "default",
  COMPLETED: "secondary",
  CANCELLED: "outline",
}

export function SessionStatusBadge({
  status,
  label,
}: {
  status: TrainingSessionStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={SESSION_VARIANT[status]}>{label}</Badge>
}

const ENROLLMENT_VARIANT: Record<EnrollmentStatus, Variant> = {
  ENROLLED: "default",
  ATTENDED: "secondary",
  ABSENT: "destructive",
  CANCELLED: "outline",
}

export function EnrollmentStatusBadge({
  status,
  label,
}: {
  status: EnrollmentStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={ENROLLMENT_VARIANT[status]}>{label}</Badge>
}

const RESULT_VARIANT: Record<EnrollmentResult, Variant> = {
  PASSED: "default",
  FAILED: "destructive",
}

export function EnrollmentResultBadge({
  result,
  label,
}: {
  result: EnrollmentResult
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={RESULT_VARIANT[result]}>{label}</Badge>
}

const VALIDITY_VARIANT: Record<CertificationValidity, Variant> = {
  REVOKED: "destructive",
  EXPIRED: "destructive",
  EXPIRING: "secondary",
  VALID: "default",
  NO_EXPIRY: "outline",
}

export function CertificationValidityBadge({
  validity,
  label,
}: {
  validity: CertificationValidity
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={VALIDITY_VARIANT[validity]}>{label}</Badge>
}

const REMINDER_VARIANT: Record<CertificationReminderStatus, Variant> = {
  PENDING: "outline",
  SENT: "default",
  CANCELLED: "secondary",
}

export function ReminderStatusBadge({
  status,
  label,
}: {
  status: CertificationReminderStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={REMINDER_VARIANT[status]}>{label}</Badge>
}

export function MandatoryBadge({
  mandatory,
  label,
}: {
  mandatory: boolean
  /** Already-translated label. */
  label: string
}) {
  return (
    <Badge variant={mandatory ? "default" : "outline"}>{label}</Badge>
  )
}
