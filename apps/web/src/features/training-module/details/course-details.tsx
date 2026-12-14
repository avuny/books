
import { useState } from "react"
import { Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { CourseStatusBadge, MandatoryBadge } from "../components/index.js"
import { canDeleteCourse } from "../lib/training-transitions.js"
import { useTrainingLabels } from "../lib/use-training-labels.js"
import { SessionList } from "../list/index.js"
import {
  useCourse,
  useDeleteCourseMutation,
  useTrainingAbilities,
} from "../training-api.js"
import { CourseButton, TrainingConfirmDialog } from "../forms/index.js"

export type CourseDetailsProps = {
  orgId: string
  courseId: string
  /** The route decides how to navigate back to the training list. */
  onBack: () => void
}

// Course detail (`/hr/training/$courseId`): the catalog entry plus
// its sessions. The edit button is persistently rendered, so it
// never passes defaultOpen (reader B section 9.1).
export function CourseDetails({ orgId, courseId, onBack }: CourseDetailsProps) {
  const { t } = useTranslation("training")
  const [showDelete, setShowDelete] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const { course, isLoading, isError } = useCourse(orgId, courseId)
  const abilities = useTrainingAbilities(orgId)
  const {
    getCourseStatusLabel,
    getMandatoryLabel,
    pickName,
    formatDateTime,
  } = useTrainingLabels()
  const deleteMutation = useDeleteCourseMutation(orgId)

  if (isLoading) return null
  if (isError || !course) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("course.details.notFound")}
      </p>
    )
  }

  const courseName =
    pickName(course.nameEn, course.nameAr) ?? course.code
  const description = pickName(course.descriptionEn, course.descriptionAr)

  const handleDelete = async () => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, courseId: course.id })
      onBack()
    } catch (e) {
      // Rendered inside the confirm dialog, never behind the modal.
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("course.details.back")}
        </Button>
        <h1 className="text-xl font-semibold text-foreground">{courseName}</h1>
        <p className="text-sm text-muted-foreground tabular-nums">
          {course.code}
        </p>
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">{t("details.codeTitle")}</dt>
          <dd className="text-foreground tabular-nums">{course.code}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">{t("details.nameTitle")}</dt>
          <dd className="text-foreground">{courseName}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("details.statusTitle")}
          </dt>
          <dd>
            <CourseStatusBadge
              status={course.status}
              label={getCourseStatusLabel(course.status)}
            />
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("details.mandatoryTitle")}
          </dt>
          <dd>
            <MandatoryBadge
              mandatory={course.mandatory}
              label={getMandatoryLabel(course.mandatory)}
            />
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("details.durationTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {course.durationMinutes}
          </dd>
        </div>
        {course.providerName ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("details.providerTitle")}
            </dt>
            <dd className="text-foreground">{course.providerName}</dd>
          </div>
        ) : null}
        {description ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("details.descriptionTitle")}
            </dt>
            <dd className="text-foreground">{description}</dd>
          </div>
        ) : null}
        <div className="flex gap-2">
          <dt className="text-muted-foreground">{t("details.createdAt")}</dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(course.createdAt)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">{t("details.updatedAt")}</dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(course.updatedAt)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        {abilities.canUpdateCourse ? (
          <CourseButton orgId={orgId} course={course} />
        ) : null}
        {abilities.canDeleteCourse && canDeleteCourse(course) ? (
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

      <SessionList orgId={orgId} courseId={course.id} />

      <TrainingConfirmDialog
        open={showDelete}
        onOpenChange={(open) => {
          if (!open) {
            setShowDelete(false)
            setActionError(null)
          }
        }}
        title={t("course.delete.title")}
        description={t("course.delete.description").replace(
          "{name}",
          courseName,
        )}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isPending={deleteMutation.isPending}
        errorMessage={actionError}
      />
    </div>
  )
}
