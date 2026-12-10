import { Badge } from "@workspace/ui/components/badge"

import type {
  ApplicantStatus,
  ApplicationStage,
  JobOpeningStatus,
  OfferStatus,
} from "../types.js"

const OPENING_VARIANT: Record<
  JobOpeningStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  DRAFT: "outline",
  OPEN: "default",
  ON_HOLD: "secondary",
  FILLED: "secondary",
  CLOSED: "outline",
}

export function JobOpeningStatusBadge({
  status,
  label,
}: {
  status: JobOpeningStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={OPENING_VARIANT[status]}>{label}</Badge>
}

const APPLICANT_VARIANT: Record<
  ApplicantStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  ACTIVE: "default",
  WITHDRAWN: "outline",
}

export function ApplicantStatusBadge({
  status,
  label,
}: {
  status: ApplicantStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={APPLICANT_VARIANT[status]}>{label}</Badge>
}

const STAGE_VARIANT: Record<
  ApplicationStage,
  "default" | "secondary" | "outline" | "destructive"
> = {
  APPLIED: "outline",
  SCREENING: "secondary",
  INTERVIEW: "secondary",
  OFFER: "default",
  HIRED: "default",
  REJECTED: "destructive",
}

export function ApplicationStageBadge({
  stage,
  label,
}: {
  stage: ApplicationStage
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={STAGE_VARIANT[stage]}>{label}</Badge>
}

const OFFER_VARIANT: Record<
  OfferStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  DRAFT: "outline",
  SENT: "default",
  ACCEPTED: "default",
  DECLINED: "destructive",
  EXPIRED: "secondary",
}

export function OfferStatusBadge({
  status,
  label,
}: {
  status: OfferStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={OFFER_VARIANT[status]}>{label}</Badge>
}
