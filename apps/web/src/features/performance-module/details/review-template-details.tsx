import { useState } from "react"
import { Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  canDeleteReviewTemplate,
  canEditReviewTemplate,
} from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useDeleteReviewTemplateMutation,
  usePerformanceAbilities,
  useReviewTemplate,
} from "../performance-api.js"
import type { ReviewCycleStatus } from "../types.js"
import { ReviewTemplateButton } from "../forms/index.js"

export type ReviewTemplateDetailsProps = {
  orgId: string
  cycleId: string
  templateId: string
  /** The cycle's status: templates change only while it is not CLOSED (R2). */
  cycleStatus: ReviewCycleStatus
  /** The cycle detail decides how to navigate back. */
  onBack: () => void
}

// Template detail (a tab on the cycle detail, D-PERF-3): the
// template's sections and rating scale. Running reviews keep their
// snapshot, so edits here never rewrite them.
export function ReviewTemplateDetails({
  orgId,
  cycleId,
  templateId,
  cycleStatus,
  onBack,
}: ReviewTemplateDetailsProps) {
  const { t } = useTranslation("performance")
  const [showDelete, setShowDelete] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const { template, isLoading, isError } = useReviewTemplate(
    orgId,
    cycleId,
    templateId,
  )
  const abilities = usePerformanceAbilities(orgId)
  const { formatDateTime } = usePerformanceLabels()
  const deleteMutation = useDeleteReviewTemplateMutation(orgId)

  if (isLoading) return null
  if (isError || !template) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("reviewTemplate.details.notFound")}
      </p>
    )
  }

  const handleDelete = async () => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        cycleId,
        templateId: template.id,
      })
      onBack()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("reviewTemplate.details.back")}
        </Button>
        <h1 className="text-xl font-semibold text-foreground">
          {template.name}
        </h1>
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("reviewTemplate.details.statusTitle")}
          </dt>
          <dd className="text-foreground">
            {template.isActive
              ? t("labels.reviewTemplateStatuses.ACTIVE")
              : t("labels.reviewTemplateStatuses.INACTIVE")}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("reviewTemplate.details.createdAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(template.createdAt)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("reviewTemplate.details.updatedAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(template.updatedAt)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        {abilities.canUpdateReviewTemplate &&
        canEditReviewTemplate(cycleStatus) ? (
          <ReviewTemplateButton
            orgId={orgId}
            cycleId={cycleId}
            template={template}
          />
        ) : null}
        {abilities.canDeleteReviewTemplate &&
        canDeleteReviewTemplate(cycleStatus) ? (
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

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-foreground">
          {t("reviewTemplate.details.ratingScaleTitle")}
        </h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {template.ratingScale.min} – {template.ratingScale.max}
        </p>
        <ul className="flex flex-col gap-1">
          {template.ratingScale.labels.map((label) => (
            <li key={label.value} className="text-sm text-foreground">
              <span className="tabular-nums">{label.value}</span>:{" "}
              {label.label}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-foreground">
          {t("reviewTemplate.details.sectionsTitle")}
        </h2>
        <ul className="flex flex-col gap-2">
          {template.sections.map((section) => (
            <li
              key={section.key}
              className="flex flex-col gap-1 rounded-md border p-3"
            >
              <span className="text-sm font-medium text-foreground">
                {section.title}
              </span>
              <span className="text-xs text-muted-foreground">
                {section.key}
              </span>
              {section.description ? (
                <span className="text-sm text-muted-foreground">
                  {section.description}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>

      <ConfirmDialog
        open={showDelete}
        onOpenChange={(open) => {
          if (!open) {
            setShowDelete(false)
            setActionError(null)
          }
        }}
        title={t("reviewTemplate.delete.title")}
        description={t("reviewTemplate.delete.description", {
          name: template.name,
        })}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
