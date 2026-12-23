import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { ApplicationStageBadge } from "../components/index.js"
import { allowedApplicationStages } from "../lib/recruitment-transitions.js"
import { useRecruitmentLabels } from "../lib/use-recruitment-labels.js"
import {
  useApplicant,
  useApplicationListQuery,
  useDeleteApplicationMutation,
  useJobOpening,
  usePositionNames,
  useRecruitmentAbilities,
} from "../recruitment-api.js"
import { APPLICATION_STAGES } from "../types.js"
import type { ApplicationStage } from "../types.js"
import {
  CreateApplicationDialog,
  HireApplicationDialog,
  MoveApplicationDialog,
} from "../forms/index.js"

export type OpeningDetailsProps = {
  orgId: string
  jobOpeningId: string
  /** The route decides how to navigate to an applicant page. */
  onViewApplicant: (applicantId: string) => void
}

/**
 * Opening detail (`/hr/recruitment/$jobOpeningId`, SPEC §7): the opening
 * header plus the pipeline board — applications grouped by stage, each
 * row offering move / hire / delete under the caller's permissions.
 */
export function OpeningDetails({
  orgId,
  jobOpeningId,
  onViewApplicant,
}: OpeningDetailsProps) {
  const { t } = useTranslation("recruitment")
  const [stageFilter, setStageFilter] = useState<ApplicationStage | "all">(
    "all"
  )
  const [applicationToMove, setApplicationToMove] = useState<string | null>(
    null
  )
  const [applicationToHire, setApplicationToHire] = useState<string | null>(
    null
  )
  const [addingApplication, setAddingApplication] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const { opening, isLoading, isError } = useJobOpening(orgId, jobOpeningId)
  const { getPositionName } = usePositionNames(orgId)
  const { getApplicationStageLabel, formatDate } = useRecruitmentLabels()
  const abilities = useRecruitmentAbilities(orgId)
  const { applications, total } = useApplicationListQuery(orgId, {
    page: 1,
    pageSize: 100,
    scope: stageFilter,
    openingId: jobOpeningId,
  })
  const deleteMutation = useDeleteApplicationMutation(orgId)

  if (isLoading) return null
  if (isError || !opening) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("jobOpening.details.notFound")}
      </p>
    )
  }

  const handleDelete = async (applicationId: string) => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, applicationId })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const moveApplication =
    applications.find((a) => a.id === applicationToMove) ?? null
  const hireApplication =
    applications.find((a) => a.id === applicationToHire) ?? null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-foreground">
            {getPositionName(opening.positionId) ?? opening.positionId}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("jobOpening.details.headcount")
              .replace("{hired}", String(opening.hiredCount))
              .replace("{headcount}", String(opening.headcount ?? "—"))}
          </p>
        </div>
        {abilities.canCreateApplication ? (
          <Button type="button" onClick={() => setAddingApplication(true)}>
            {t("actions.addApplication")}
          </Button>
        ) : null}
      </div>

      <div
        role="tablist"
        aria-label={t("jobOpening.details.board.aria")}
        className="flex flex-wrap gap-1"
      >
        {(["all", ...APPLICATION_STAGES] as const).map((stage) => (
          <Button
            key={stage}
            type="button"
            role="tab"
            aria-selected={stageFilter === stage}
            variant={stageFilter === stage ? "default" : "ghost"}
            size="sm"
            onClick={() => setStageFilter(stage)}
          >
            {stage === "all"
              ? t("jobOpening.details.board.all")
              : getApplicationStageLabel(stage)}
          </Button>
        ))}
      </div>

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <p className="text-sm text-muted-foreground">
        {t("jobOpening.details.board.count").replace("{count}", String(total))}
      </p>

      <ul className="flex flex-col gap-2">
        {applications.map((application) => (
          <li
            key={application.id}
            className="flex flex-wrap items-center gap-3 rounded-md border p-3"
          >
            <ApplicantName
              orgId={orgId}
              applicantId={application.applicantId}
            />
            <ApplicationStageBadge
              stage={application.stage}
              label={getApplicationStageLabel(application.stage)}
            />
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatDate(application.createdAt)}
            </span>
            <span className="ms-auto flex flex-wrap gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onViewApplicant(application.applicantId)}
              >
                {t("actions.view")}
              </Button>
              {abilities.canUpdateApplication &&
              allowedApplicationStages(application.stage).length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setApplicationToMove(application.id)}
                >
                  {t("actions.move")}
                </Button>
              ) : null}
              {abilities.canHireApplication && application.stage === "OFFER" ? (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => setApplicationToHire(application.id)}
                >
                  {t("actions.hire")}
                </Button>
              ) : null}
              {abilities.canDeleteApplication &&
              application.stage !== "HIRED" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDelete(application.id)}
                >
                  {t("actions.delete")}
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>

      {addingApplication ? (
        <CreateApplicationDialog
          orgId={orgId}
          openingId={jobOpeningId}
          open
          onOpenChange={setAddingApplication}
        />
      ) : null}
      {moveApplication ? (
        <MoveApplicationDialog
          orgId={orgId}
          application={moveApplication}
          open
          onOpenChange={(open) => {
            if (!open) setApplicationToMove(null)
          }}
        />
      ) : null}
      {hireApplication ? (
        <HireApplicationDialog
          orgId={orgId}
          application={hireApplication}
          open
          onOpenChange={(open) => {
            if (!open) setApplicationToHire(null)
          }}
        />
      ) : null}
    </div>
  )
}

function ApplicantName({
  orgId,
  applicantId,
}: {
  orgId: string
  applicantId: string
}) {
  const { applicant } = useApplicant(orgId, applicantId)
  const { t } = useTranslation("recruitment")
  return (
    <span className="font-medium text-foreground">
      {applicant?.fullName ?? t("table.unknownName")}
    </span>
  )
}
