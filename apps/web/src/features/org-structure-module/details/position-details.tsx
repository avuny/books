import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { PositionButton } from "../forms/index.js"
import {
  useDeletePositionMutation,
  useDepartmentNames,
  useGradeNames,
  usePosition,
  usePositionAbilities,
  useUpdatePositionMutation,
} from "../org-structure-api.js"
import { getPositionDisplayName } from "../lib/org-structure-preview.js"
import { allowedOrgStructureActions } from "../lib/org-structure-transitions.js"
import { useOrgStructureLabels } from "../lib/use-org-structure-labels.js"
import {
  PositionDetailsView,
  type PositionDetailsViewCopy,
} from "./position-details-view.js"

export type PositionDetailsProps = {
  orgId: string
  positionId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function PositionDetails({
  orgId,
  positionId,
  onBack,
}: PositionDetailsProps) {
  const { t, i18n } = useTranslation("org-structure")
  const { position, isLoading, error } = usePosition(orgId, positionId)
  const abilities = usePositionAbilities(orgId)
  const { getStatusLabel } = useOrgStructureLabels()
  const { getDepartmentName } = useDepartmentNames(orgId)
  const { getGradeName } = useGradeNames(orgId)

  // The single position read already carries `vacancyCount` /
  // `headcountExceeded` (backend PositionDto), so no extra list lookup
  // is needed for the vacancy display.
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const updateMutation = useUpdatePositionMutation(orgId)
  const deleteMutation = useDeletePositionMutation(orgId)

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso))
    } catch {
      return iso
    }
  }

  const allowed = position
    ? allowedOrgStructureActions(position.status)
    : null
  const busy = updateMutation.isPending || deleteMutation.isPending

  const handleStatus = async (status: "ACTIVE" | "INACTIVE") => {
    if (!position) return
    setActionError(null)
    try {
      await updateMutation.mutateAsync({
        orgId,
        positionId: position.id,
        data: { status },
      })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleDelete = async () => {
    if (!position) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        positionId: position.id,
      })
      setIsDeleteOpen(false)
      onBack?.()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  const copy: PositionDetailsViewCopy = {
    backLabel: t("position.details.back"),
    codeLabel: t("fields.code.label"),
    titleEnLabel: t("fields.titleEn.label"),
    titleArLabel: t("fields.titleAr.label"),
    departmentLabel: t("fields.departmentId.label"),
    gradeLabel: t("fields.gradeId.label"),
    headcountLabel: t("fields.headcountPlanned.label"),
    vacancyLabel: t("position.table.vacancy"),
    statusLabel: t("fields.status.label"),
    createdLabel: t("position.details.createdAt"),
    updatedLabel: t("position.details.updatedAt"),
    unknownDepartment: t("position.table.unknownDepartment"),
    unknownGrade: t("position.table.unknownGrade"),
    noGrade: t("position.details.noGrade"),
    vacancyText: (vacancy, planned) =>
      t("position.table.vacancyLabel", { vacancy, planned }),
    vacancyExceededText: t("position.table.vacancyExceeded"),
  }

  const actions = position ? (
    <>
      {allowed?.canActivate && abilities.canUpdate ? (
        <Button
          type="button"
          onClick={() => handleStatus("ACTIVE")}
          disabled={busy}
        >
          {t("actions.activate")}
        </Button>
      ) : null}
      {allowed?.canSuspend && abilities.canUpdate ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => handleStatus("INACTIVE")}
          disabled={busy}
        >
          {t("actions.deactivate")}
        </Button>
      ) : null}
      {allowed?.canEdit && abilities.canUpdate ? (
        <PositionButton orgId={orgId} positionId={position.id} />
      ) : null}
      {allowed?.canDelete && abilities.canDelete ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDeleteError(null)
            setIsDeleteOpen(true)
          }}
          disabled={busy}
        >
          {t("actions.delete")}
        </Button>
      ) : null}
    </>
  ) : undefined

  return (
    <>
      {actionError ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <PositionDetailsView
        position={position}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={copy}
        statusLabel={position ? getStatusLabel(position.status) : ""}
        departmentName={
          position?.departmentId
            ? getDepartmentName(position.departmentId)
            : null
        }
        gradeName={
          position?.gradeId ? getGradeName(position.gradeId) : null
        }
        createdAt={position ? formatDate(position.createdAt) : ""}
        updatedAt={position ? formatDate(position.updatedAt) : ""}
        onBack={onBack}
        actions={actions}
      />

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open)
          if (!open) setDeleteError(null)
        }}
        title={t("position.delete.title")}
        description={
          deleteError ??
          t("position.delete.description", {
            name: position ? getPositionDisplayName(position) : "",
          })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </>
  )
}
