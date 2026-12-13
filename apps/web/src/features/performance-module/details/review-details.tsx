import { useState } from "react"
import { ArrowRight, Trash2, X } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { ReviewStatusBadge } from "../components/index.js"
import {
  canCloseReview,
  canDeleteReview,
  canEditReview,
  reviewTransitionAction,
} from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useCycleNames,
  useDeleteReviewMutation,
  usePerformanceAbilities,
  useReview,
  useReviewCycle,
  useReviewRevisionListQuery,
  useReviewTemplateNames,
} from "../performance-api.js"
import type { ReviewSectionResponse } from "../types.js"
import { FeedbackRequestList } from "../list/index.js"
import {
  CloseReviewDialog,
  ReviewButton,
  ReviewTransitionDialog,
} from "../forms/index.js"

export type ReviewDetailsProps = {
  orgId: string
  reviewId: string
  /** The route decides how to navigate back to the reviews list. */
  onBack: () => void
}

function SectionList({
  sections,
  ratingScaleLabels,
}: {
  sections: ReviewSectionResponse[]
  ratingScaleLabels: string | null
}) {
  return (
    <ul className="flex flex-col gap-2">
      {sections.map((section) => (
        <li
          key={section.key}
          className="flex flex-col gap-1 rounded-md border p-3"
        >
          <span className="text-sm font-medium text-foreground">
            {section.title}
          </span>
          {section.text ? (
            <span className="text-sm text-muted-foreground">
              {section.text}
            </span>
          ) : null}
          <span className="text-sm text-foreground tabular-nums">
            {section.rating ?? "—"}
          </span>
        </li>
      ))}
      {ratingScaleLabels ? (
        <li className="text-xs text-muted-foreground">
          {ratingScaleLabels}
        </li>
      ) : null}
    </ul>
  )
}

// Review detail (`/hr/reviews/$reviewId`): the review header, its
// side-by-side self/manager sections, the 360 feedback requests and
// the append-only revision history (D-PERF-8). A CLOSED review is
// read-only; corrections are revision entries, not edits (D-PERF-2).
export function ReviewDetails({ orgId, reviewId, onBack }: ReviewDetailsProps) {
  const { t } = useTranslation("performance")
  const [showClose, setShowClose] = useState(false)
  const [showTransition, setShowTransition] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const { review, isLoading, isError } = useReview(orgId, reviewId)
  const { cycle } = useReviewCycle(orgId, review?.cycleId ?? "")
  const { revisions } = useReviewRevisionListQuery(orgId, reviewId)
  const abilities = usePerformanceAbilities(orgId)
  const {
    getReviewStatusLabel,
    formatDate,
    formatDateTime,
  } = usePerformanceLabels()
  const { getCycleName } = useCycleNames(orgId)
  const { getReviewTemplateName } = useReviewTemplateNames(
    orgId,
    review?.cycleId ?? "",
  )
  const deleteMutation = useDeleteReviewMutation(orgId)

  if (isLoading) return null
  if (isError || !review) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("review.details.notFound")}
      </p>
    )
  }

  const handleDelete = async () => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, reviewId: review.id })
      onBack()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const ratingScaleLabels = review.ratingScale
    ? review.ratingScale.labels
        .map((label) => `${label.value}: ${label.label}`)
        .join(" · ")
    : null

  const transition = reviewTransitionAction(review.status)

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("review.details.back")}
        </Button>
        <h1 className="text-xl font-semibold text-foreground">
          {review.employeeName ?? t("table.unknownEmployee")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {getCycleName(review.cycleId) ?? t("table.unknownCycle")}
        </p>
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("review.details.employeeTitle")}
          </dt>
          <dd className="text-foreground">
            {review.employeeName ?? t("table.unknownEmployee")}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("review.details.cycleTitle")}
          </dt>
          <dd className="text-foreground">
            {getCycleName(review.cycleId) ?? t("table.unknownCycle")}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("review.details.templateTitle")}
          </dt>
          <dd className="text-foreground">
            {review.templateId
              ? (getReviewTemplateName(review.templateId) ??
                t("table.unknownTemplate"))
              : "—"}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("review.details.statusTitle")}
          </dt>
          <dd>
            <ReviewStatusBadge
              status={review.status}
              label={getReviewStatusLabel(review.status)}
            />
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("review.details.finalRatingTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {review.finalRating ?? "—"}
          </dd>
        </div>
        {review.submittedAt ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("review.details.submittedAt")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatDateTime(review.submittedAt)}
            </dd>
          </div>
        ) : null}
        {review.reviewedAt ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("review.details.reviewedAt")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatDateTime(review.reviewedAt)}
            </dd>
          </div>
        ) : null}
        {review.closedAt ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("review.details.closedAt")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatDateTime(review.closedAt)}
            </dd>
          </div>
        ) : null}
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("review.details.createdAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(review.createdAt)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("review.details.updatedAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(review.updatedAt)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        {abilities.canUpdateReview && canEditReview(review.status) ? (
          <ReviewButton orgId={orgId} review={review} />
        ) : null}
        {abilities.canUpdateReview && transition ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowTransition(true)}
          >
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
            {t(`review.transition.${transition.action}.submitLabel`)}
          </Button>
        ) : null}
        {abilities.canCloseReview && canCloseReview(review.status) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowClose(true)}
          >
            <X className="size-4" aria-hidden />
            {t("actions.close")}
          </Button>
        ) : null}
        {abilities.canDeleteReview &&
        canDeleteReview(review.status, cycle?.status) ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowDelete(true)}
          >
            <Trash2 className="size-4" aria-hidden />
            {t("actions.delete")}
          </Button>
        ) : null}
      </div>

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-foreground">
            {t("review.details.selfSectionsTitle")}
          </h2>
          <SectionList
            sections={review.selfSections}
            ratingScaleLabels={ratingScaleLabels}
          />
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-foreground">
            {t("review.details.managerSectionsTitle")}
          </h2>
          <SectionList
            sections={review.managerSections}
            ratingScaleLabels={ratingScaleLabels}
          />
        </div>
      </div>

      {/* No section heading or create button here: FeedbackRequestList
          renders its own title (same key) and its toolbar owns the create
          action under the same ability, so either one above it printed
          twice (#1354). */}
      <FeedbackRequestList orgId={orgId} reviewId={review.id} headingLevel="h2" />

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-foreground">
          {t("review.details.revisionsTitle")}
        </h2>
        {revisions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">
              {t("reviewRevision.empty.title")}
            </p>
            <p>{t("reviewRevision.empty.description")}</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {revisions.map((revision) => (
              <li
                key={revision.id}
                className="flex flex-col gap-1 rounded-md border p-3 text-sm"
              >
                <span className="font-medium text-foreground">
                  {revision.changedField}
                </span>
                <span className="text-muted-foreground">
                  {t("reviewRevision.details.oldValueTitle")}:{" "}
                  {revision.oldValue ?? "—"}
                </span>
                <span className="text-muted-foreground">
                  {t("reviewRevision.details.newValueTitle")}:{" "}
                  {revision.newValue ?? "—"}
                </span>
                <span className="text-muted-foreground">
                  {t("reviewRevision.details.reasonTitle")}: {revision.reason}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatDate(revision.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {transition ? (
        <ReviewTransitionDialog
          orgId={orgId}
          reviewId={review.id}
          action={transition.action}
          target={transition.target}
          open={showTransition}
          onOpenChange={setShowTransition}
          onSuccess={() => setShowTransition(false)}
        />
      ) : null}
      <CloseReviewDialog
        orgId={orgId}
        reviewId={review.id}
        open={showClose}
        onOpenChange={setShowClose}
        onSuccess={() => setShowClose(false)}
      />
      <ConfirmDialog
        open={showDelete}
        onOpenChange={(open) => {
          if (!open) {
            setShowDelete(false)
            setActionError(null)
          }
        }}
        title={t("review.delete.title")}
        description={t("review.delete.description")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
