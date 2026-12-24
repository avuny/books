import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { ApplicationStageBadge, OfferStatusBadge } from "../components/index.js"
import { canEditOfferTerms } from "../lib/recruitment-transitions.js"
import { useRecruitmentLabels } from "../lib/use-recruitment-labels.js"
import {
  useApplicant,
  useApplicationListQuery,
  useApproveOfferMutation,
  useDeleteInterviewMutation,
  useDeleteOfferMutation,
  useInterviewFeedbackListQuery,
  useInterviewListQuery,
  useJobOpening,
  useOffer,
  useOfferListQuery,
  usePositionNames,
  useRecruitmentAbilities,
} from "../recruitment-api.js"
import type { ApplicationDto, InterviewDto, OfferDto } from "../types.js"
import {
  InterviewButton,
  InterviewFeedbackDialog,
  OfferButton,
  RecordOfferOutcomeDialog,
} from "../forms/index.js"

export type ApplicantDetailsProps = {
  orgId: string
  applicantId: string
}

type ApplicantTab = "applications" | "interviews" | "offers"

const TABS: readonly ApplicantTab[] = ["applications", "interviews", "offers"]

/**
 * Applicant detail (`/hr/applicants/$applicantId`, SPEC §7): the applicant
 * header plus tabs for applications, interviews and offers. Feedback is
 * visible only to listed interviewers or HR (D-REC-5); offer terms only
 * with read_sensitive:hr-offer (D-REC-4) — both enforced by the server.
 */
export function ApplicantDetails({
  orgId,
  applicantId,
}: ApplicantDetailsProps) {
  const { t } = useTranslation("recruitment")
  const [tab, setTab] = useState<ApplicantTab>("applications")

  const { applicant, isLoading, isError } = useApplicant(orgId, applicantId)

  if (isLoading) return null
  if (isError || !applicant) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("applicant.details.notFound")}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {applicant.fullName ?? t("table.unknownName")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {[applicant.email, applicant.phone].filter(Boolean).join(" · ") ||
            t("applicant.details.noContact")}
        </p>
      </div>

      <div
        role="tablist"
        aria-label={t("applicant.details.tabs.aria")}
        className="flex flex-wrap gap-1"
      >
        {TABS.map((item) => (
          <Button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            variant={tab === item ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab(item)}
          >
            {t(`applicant.details.tabs.${item}`)}
          </Button>
        ))}
      </div>

      {tab === "applications" ? (
        <ApplicationTab orgId={orgId} applicantId={applicantId} />
      ) : tab === "interviews" ? (
        <InterviewTab orgId={orgId} applicantId={applicantId} />
      ) : (
        <OfferTab orgId={orgId} applicantId={applicantId} />
      )}
    </div>
  )
}

function ApplicationTab({
  orgId,
  applicantId,
}: {
  orgId: string
  applicantId: string
}) {
  const { t } = useTranslation("recruitment")
  const { getApplicationStageLabel, formatDate } = useRecruitmentLabels()
  const { applications, total } = useApplicationListQuery(orgId, {
    page: 1,
    pageSize: 100,
    scope: "all",
    applicantId,
  })

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        {t("list.applications.count").replace("{count}", String(total))}
      </p>
      <ul className="flex flex-col gap-2">
        {applications.map((application) => (
          <li
            key={application.id}
            className="flex flex-wrap items-center gap-3 rounded-md border p-3"
          >
            <OpeningName orgId={orgId} application={application} />
            <ApplicationStageBadge
              stage={application.stage}
              label={getApplicationStageLabel(application.stage)}
            />
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatDate(application.createdAt)}
            </span>
            {application.rejectionReason ? (
              <span className="text-sm text-muted-foreground">
                {application.rejectionReason}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

function OpeningName({
  orgId,
  application,
}: {
  orgId: string
  application: ApplicationDto
}) {
  const { getPositionName } = usePositionNames(orgId)
  const { opening } = useJobOpening(orgId, application.openingId)
  const { t } = useTranslation("recruitment")
  return (
    <span className="font-medium text-foreground">
      {opening
        ? (getPositionName(opening.positionId) ?? opening.positionId)
        : t("table.unknownPosition")}
    </span>
  )
}

function InterviewTab({
  orgId,
  applicantId,
}: {
  orgId: string
  applicantId: string
}) {
  const abilities = useRecruitmentAbilities(orgId)
  const { applications } = useApplicationListQuery(orgId, {
    page: 1,
    pageSize: 100,
    scope: "all",
    applicantId,
  })
  const [feedbackFor, setFeedbackFor] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const deleteMutation = useDeleteInterviewMutation(orgId)

  const handleDelete = async (interviewId: string) => {
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, interviewId })
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {deleteError ? (
        <p role="alert" className="text-sm text-destructive">
          {deleteError}
        </p>
      ) : null}
      {applications.map((application) => (
        <InterviewList
          key={application.id}
          orgId={orgId}
          application={application}
          onFeedback={(interviewId) => setFeedbackFor(interviewId)}
          onDelete={handleDelete}
          canCreate={abilities.canCreateInterview}
          canDelete={abilities.canDeleteInterview}
          canGiveFeedback={abilities.canCreateFeedback}
        />
      ))}
      {feedbackFor ? (
        <InterviewFeedbackDialog
          orgId={orgId}
          interviewId={feedbackFor}
          open
          onOpenChange={(open) => {
            if (!open) setFeedbackFor(null)
          }}
        />
      ) : null}
    </div>
  )
}

function InterviewList({
  orgId,
  application,
  onFeedback,
  onDelete,
  canCreate,
  canDelete,
  canGiveFeedback,
}: {
  orgId: string
  application: ApplicationDto
  onFeedback: (interviewId: string) => void
  onDelete: (interviewId: string) => Promise<void>
  canCreate: boolean
  canDelete: boolean
  canGiveFeedback: boolean
}) {
  const { t } = useTranslation("recruitment")
  const { formatDateTime } = useRecruitmentLabels()
  const { interviews } = useInterviewListQuery(orgId, application.id)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-medium text-foreground">
          {t("list.interviews.forApplication").replace(
            "{id}",
            application.id.slice(0, 8)
          )}
        </h2>
        {canCreate ? (
          <InterviewButton orgId={orgId} applicationId={application.id} />
        ) : null}
      </div>
      <ul className="flex flex-col gap-2">
        {interviews.map((interview) => (
          <li
            key={interview.id}
            className="flex flex-wrap items-center gap-3 rounded-md border p-3"
          >
            <span className="text-sm tabular-nums">
              {formatDateTime(interview.scheduledAt)}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("list.interviews.interviewers").replace(
                "{count}",
                String(interview.interviewerIds.length)
              )}
            </span>
            <span className="ms-auto flex flex-wrap gap-2">
              {canGiveFeedback ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onFeedback(interview.id)}
                >
                  {t("actions.submitFeedback")}
                </Button>
              ) : null}
              {canDelete ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(interview.id)}
                >
                  {t("actions.delete")}
                </Button>
              ) : null}
            </span>
            <FeedbackList orgId={orgId} interview={interview} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function FeedbackList({
  orgId,
  interview,
}: {
  orgId: string
  interview: InterviewDto
}) {
  const { t } = useTranslation("recruitment")
  const { feedback } = useInterviewFeedbackListQuery(orgId, interview.id)
  if (feedback.length === 0) return null
  return (
    <ul className="flex w-full flex-col gap-1">
      {feedback.map((item) => (
        <li key={item.id} className="text-sm text-muted-foreground">
          {t("interview.feedback.row")
            .replace("{score}", String(item.score ?? "—"))
            .replace("{notes}", item.notes ?? "")}
        </li>
      ))}
    </ul>
  )
}

function OfferTab({
  orgId,
  applicantId,
}: {
  orgId: string
  applicantId: string
}) {
  const abilities = useRecruitmentAbilities(orgId)
  const { applications } = useApplicationListQuery(orgId, {
    page: 1,
    pageSize: 100,
    scope: "all",
    applicantId,
  })
  const [outcomeFor, setOutcomeFor] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const approveMutation = useApproveOfferMutation(orgId)
  const deleteMutation = useDeleteOfferMutation(orgId)

  const handleApprove = async (offerId: string) => {
    setActionError(null)
    try {
      await approveMutation.mutateAsync({ orgId, offerId })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleDelete = async (offerId: string) => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, offerId })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}
      {applications.map((application) => (
        <OfferList
          key={application.id}
          orgId={orgId}
          application={application}
          canCreate={abilities.canCreateOffer}
          canUpdate={abilities.canUpdateOffer}
          canDelete={abilities.canDeleteOffer}
          canApprove={abilities.canApproveOffer}
          canReadSensitive={abilities.canReadSensitiveOffer}
          onApprove={handleApprove}
          onDelete={handleDelete}
          onOutcome={(offerId) => setOutcomeFor(offerId)}
        />
      ))}
      {outcomeFor ? (
        <OfferOutcomeDialog
          orgId={orgId}
          offerId={outcomeFor}
          onClose={() => setOutcomeFor(null)}
        />
      ) : null}
    </div>
  )
}

function OfferList({
  orgId,
  application,
  canCreate,
  canUpdate,
  canDelete,
  canApprove,
  canReadSensitive,
  onApprove,
  onDelete,
  onOutcome,
}: {
  orgId: string
  application: ApplicationDto
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  canApprove: boolean
  canReadSensitive: boolean
  onApprove: (offerId: string) => Promise<void>
  onDelete: (offerId: string) => Promise<void>
  onOutcome: (offerId: string) => void
}) {
  const { t } = useTranslation("recruitment")
  const { getOfferStatusLabel, formatDate } = useRecruitmentLabels()
  const { offers } = useOfferListQuery(orgId, application.id)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-medium text-foreground">
          {t("list.offers.forApplication").replace(
            "{id}",
            application.id.slice(0, 8)
          )}
        </h2>
        {canCreate ? (
          <OfferButton orgId={orgId} applicationId={application.id} />
        ) : null}
      </div>
      <ul className="flex flex-col gap-2">
        {offers.map((offer) => (
          <li
            key={offer.id}
            className="flex flex-wrap items-center gap-3 rounded-md border p-3"
          >
            <OfferStatusBadge
              status={offer.status}
              label={getOfferStatusLabel(offer.status)}
            />
            <OfferTerms
              orgId={orgId}
              offerId={offer.id}
              canReadSensitive={canReadSensitive}
            />
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatDate(offer.createdAt)}
            </span>
            <span className="ms-auto flex flex-wrap gap-2">
              {canApprove && offer.status === "DRAFT" ? (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => onApprove(offer.id)}
                >
                  {t("actions.approve")}
                </Button>
              ) : null}
              {offer.status === "SENT" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOutcome(offer.id)}
                >
                  {t("actions.recordOutcome")}
                </Button>
              ) : null}
              {canUpdate && canEditOfferTerms(offer.status) ? (
                <OfferButton
                  orgId={orgId}
                  offer={offer as OfferDto}
                  display="icon"
                />
              ) : null}
              {canDelete && offer.status === "DRAFT" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(offer.id)}
                >
                  {t("actions.delete")}
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function OfferTerms({
  orgId,
  offerId,
  canReadSensitive,
}: {
  orgId: string
  offerId: string
  canReadSensitive: boolean
}) {
  const { t } = useTranslation("recruitment")
  const { offer } = useOffer(orgId, offerId)
  if (!canReadSensitive) {
    return (
      <span className="text-sm text-muted-foreground">
        {t("offer.details.sensitiveHidden")}
      </span>
    )
  }
  if (!offer) return null
  return (
    <span className="text-sm tabular-nums">
      {offer.salaryAmount != null
        ? `${offer.salaryAmount} ${offer.salaryCurrency ?? ""}`.trim()
        : t("offer.details.noTerms")}
      {offer.startDate ? ` · ${offer.startDate}` : ""}
    </span>
  )
}

function OfferOutcomeDialog({
  orgId,
  offerId,
  onClose,
}: {
  orgId: string
  offerId: string
  onClose: () => void
}) {
  const { offer } = useOffer(orgId, offerId)
  if (!offer) return null
  return (
    <RecordOfferOutcomeDialog
      orgId={orgId}
      offer={offer}
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    />
  )
}
