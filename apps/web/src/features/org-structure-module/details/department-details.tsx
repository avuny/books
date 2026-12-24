import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { DepartmentButton } from "../forms/index.js"
import {
  useDeleteDepartmentMutation,
  useDepartment,
  useDepartmentAbilities,
  useDepartmentNames,
  useEmployeeNames,
  useUpdateDepartmentMutation,
} from "../org-structure-api.js"
import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { allowedOrgStructureActions } from "../lib/org-structure-transitions.js"
import { useOrgStructureLabels } from "../lib/use-org-structure-labels.js"
import {
  DepartmentDetailsView,
  type DepartmentDetailsViewCopy,
} from "./department-details-view.js"

export type DepartmentDetailsProps = {
  orgId: string
  departmentId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function DepartmentDetails({
  orgId,
  departmentId,
  onBack,
}: DepartmentDetailsProps) {
  const { t, i18n } = useTranslation("org-structure")
  const { department, isLoading, error } = useDepartment(orgId, departmentId)
  const abilities = useDepartmentAbilities(orgId)
  const { getStatusLabel } = useOrgStructureLabels()
  const { getDepartmentName } = useDepartmentNames(orgId)
  const { getEmployeeName } = useEmployeeNames(orgId)

  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const updateMutation = useUpdateDepartmentMutation(orgId)
  const deleteMutation = useDeleteDepartmentMutation(orgId)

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

  const allowed = department
    ? allowedOrgStructureActions(department.status)
    : null
  const busy = updateMutation.isPending || deleteMutation.isPending

  const handleStatus = async (status: "ACTIVE" | "INACTIVE") => {
    if (!department) return
    setActionError(null)
    try {
      await updateMutation.mutateAsync({
        orgId,
        departmentId: department.id,
        data: { status },
      })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleDelete = async () => {
    if (!department) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        departmentId: department.id,
      })
      setIsDeleteOpen(false)
      onBack?.()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  const copy: DepartmentDetailsViewCopy = {
    backLabel: t("department.details.back"),
    codeLabel: t("fields.code.label"),
    nameEnLabel: t("fields.nameEn.label"),
    nameArLabel: t("fields.nameAr.label"),
    parentLabel: t("fields.parentId.label"),
    headLabel: t("fields.headEmployeeId.label"),
    statusLabel: t("fields.status.label"),
    createdLabel: t("department.details.createdAt"),
    updatedLabel: t("department.details.updatedAt"),
    noParent: t("department.details.noParent"),
    noHead: t("department.details.noHead"),
    unknownParent: t("department.table.unknownParent"),
    unknownHead: t("department.table.unknownHead"),
  }

  const actions = department ? (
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
        <DepartmentButton orgId={orgId} departmentId={department.id} />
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

      <DepartmentDetailsView
        displayName={
          department ? getOrgDisplayName(department, i18n.language) : undefined
        }
        department={department}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={copy}
        statusLabel={department ? getStatusLabel(department.status) : ""}
        parentName={
          department?.parentId ? getDepartmentName(department.parentId) : null
        }
        headName={
          department?.headEmployeeId
            ? getEmployeeName(department.headEmployeeId)
            : null
        }
        createdAt={department ? formatDate(department.createdAt) : ""}
        updatedAt={department ? formatDate(department.updatedAt) : ""}
        onBack={onBack}
        actions={actions}
      />

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open)
          if (!open) setDeleteError(null)
        }}
        title={t("department.delete.title")}
        description={
          deleteError ??
          t("department.delete.description", {
            name: department
              ? getOrgDisplayName(department, i18n.language)
              : "",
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
