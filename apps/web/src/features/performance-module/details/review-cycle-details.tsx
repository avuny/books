import { useState } from "react"
import { ArrowRight, Trash2, X } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { ReviewCycleStatusBadge } from "../components/index.js"
import {
  canCloseReviewCycle,
  canDeleteReviewCycle,
  canEditReviewCycle,
  canOpenReviewCycle,
} from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useDeleteReviewCycleMutation,
  usePerformanceAbilities,
  useReviewCycle,
  useReviewTemplateNames,
} from "../performance-api.js"
import { CalibrationGrid, ReviewList, ReviewTemplateList } from "../list/index.js"
import {
  CloseReviewCycleDialog,
  OpenReviewCycleDialog,
  ReviewCycleButton,
} from "../forms/index.js"
import { ReviewTemplateDetails } from "./review-template-details.js"

export type ReviewCycleDetailsProps = {
  orgId: string
  cycleId: string
  /** The route decides how to navigate back to the reviews page. */
  onBack: () => void
  /** The route decides how to navigate to the review page. */
  onViewReview: (reviewId: string) => void
}

type ReviewCycleTab = "templates" | "reviews" | "calibration"

// Cycle detail (a tab on the Reviews page, D-PERF-3): the cycle
// header plus its templates (nested rows), its reviews and the
// calibration grid (a client-side read view, D-PERF-12). A CLOSED
// cycle is read-only.
export function ReviewCycleDetails({
  orgId,
  cycleId,
  onBack,
  onViewReview,
}: ReviewCycleDetailsProps) {
  const { t } = useTranslation("performance")
  const [tab, setTab] = useState<ReviewCycleTab>("templates")
  const [templateId, setTemplateId] = useState<string | null>(null)
  const [showClose, setShowClose] = useState(false)
  const [showOpen, setShowOpen] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const { cycle, isLoading, isError } = useReviewCycle(orgId, cycleId)
  const abilities = usePerformanceAbilities(orgId)
  const { getReviewCycleStatusLabel, formatDate, formatDateTime } =
    usePerformanceLabels()
  const { getReviewTemplateName } = useReviewTemplateNames(orgId, cycleId)
  const deleteMutation = useDeleteReviewCycleMutation(orgId)

  if (isLoading) return null
  if (isError || !cycle) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("reviewCycle.details.notFound")}
      </p>
    )
  }

  if (templateId) {
    return (
      <ReviewTemplateDetails
        orgId={orgId}
        cycleId={cycle.id}
        templateId={templateId}
        cycleStatus={cycle.status}
        onBack={() => setTemplateId(null)}
      />
    )
  }

  const handleDelete = async () => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, cycleId: cycle.id })
      onBack()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("reviewCycle.details.back")}
        </Button>
        <h1 className="text-xl font-semibold text-foreground">{cycle.name}</h1>
        <p className="text-sm text-muted-foreground">
          {formatDate(cycle.periodStart)} – {formatDate(cycle.periodEnd)}
        </p>
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("reviewCycle.details.periodTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDate(cycle.periodStart)} – {formatDate(cycle.periodEnd)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("reviewCycle.details.statusTitle")}
          </dt>
          <dd>
            <ReviewCycleStatusBadge
              status={cycle.status}
              label={getReviewCycleStatusLabel(cycle.status)}
            />
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("reviewCycle.details.templateTitle")}
          </dt>
          <dd className="text-foreground">
            {cycle.templateId
              ? (getReviewTemplateName(cycle.templateId) ??
                t("table.unknownTemplate"))
              : "—"}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("reviewCycle.details.reviewsTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">{cycle.reviewCount}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("reviewCycle.details.createdAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(cycle.createdAt)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("reviewCycle.details.updatedAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(cycle.updatedAt)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        {abilities.canUpdateReviewCycle &&
        canEditReviewCycle(cycle.status) ? (
          <ReviewCycleButton orgId={orgId} cycle={cycle} />
        ) : null}
        {abilities.canUpdateReviewCycle &&
        canOpenReviewCycle(cycle.status) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowOpen(true)}
          >
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
            {t("reviewCycle.open.submitLabel")}
          </Button>
        ) : null}
        {abilities.canCloseReviewCycle &&
        canCloseReviewCycle(cycle.status) ? (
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
        {abilities.canDeleteReviewCycle &&
        canDeleteReviewCycle(cycle.status) ? (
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

      <div
        role="tablist"
        aria-label={t("list.reviewTemplates.title")}
        className="flex flex-wrap gap-1"
      >
        {(
          [
            ["templates", t("list.reviewTemplates.title")],
            ["reviews", t("reviewCycle.details.reviewsTitle")],
            ["calibration", t("calibration.title")],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            variant={tab === value ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "templates" ? (
        <ReviewTemplateList
          orgId={orgId}
          cycleId={cycle.id}
          cycleStatus={cycle.status}
          onViewTemplate={(id) => setTemplateId(id)}
        />
      ) : tab === "reviews" ? (
        <ReviewList
          orgId={orgId}
          cycleId={cycle.id}
          onViewReview={onViewReview}
        />
      ) : (
        <CalibrationGrid orgId={orgId} cycleId={cycle.id} />
      )}

      <OpenReviewCycleDialog
        orgId={orgId}
        cycleId={cycle.id}
        open={showOpen}
        onOpenChange={setShowOpen}
        onSuccess={() => setShowOpen(false)}
      />
      <CloseReviewCycleDialog
        orgId={orgId}
        cycleId={cycle.id}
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
        title={t("reviewCycle.delete.title")}
        description={t("reviewCycle.delete.description", {
          name: cycle.name,
        })}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
