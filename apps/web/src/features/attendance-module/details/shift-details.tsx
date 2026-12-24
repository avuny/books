import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ATTENDANCE_MAX_PAGE_SIZE } from "@avuny/contracts/attendance"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { ShiftButton } from "../forms/index.js"
import {
  useAttendanceEmployeeNames,
  useDeleteShiftMutation,
  useShift,
  useShiftAbilities,
  useShiftAssignmentListQuery,
  useUpdateShiftMutation,
} from "../attendance-api.js"
import { getShiftDisplayName } from "../lib/attendance-preview.js"
import { allowedAttendanceResourceActions } from "../lib/attendance-transitions.js"
import { useAttendanceLabels } from "../lib/use-attendance-labels.js"
import {
  ShiftDetailsView,
  type ShiftDetailsViewCopy,
} from "./shift-details-view.js"

export type ShiftDetailsProps = {
  orgId: string
  shiftId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function ShiftDetails({ orgId, shiftId, onBack }: ShiftDetailsProps) {
  const { t, i18n } = useTranslation("attendance")
  const { shift, isLoading, error } = useShift(orgId, shiftId)
  const abilities = useShiftAbilities(orgId)
  const { getStatusLabel, getWeekdayLabel } = useAttendanceLabels()
  const { getEmployeeName } = useAttendanceEmployeeNames(orgId)
  // The shift's assignments (first page only — the planner lives on
  // the shifts screen, this is a read-only summary).
  const assignmentsQuery = useShiftAssignmentListQuery(orgId, {
    page: 1,
    pageSize: ATTENDANCE_MAX_PAGE_SIZE,
    search: "",
    shiftId,
  })

  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const updateMutation = useUpdateShiftMutation(orgId)
  const deleteMutation = useDeleteShiftMutation(orgId)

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

  const allowed = shift ? allowedAttendanceResourceActions(shift.status) : null
  const busy = updateMutation.isPending || deleteMutation.isPending

  const handleStatus = async (status: "ACTIVE" | "INACTIVE") => {
    if (!shift) return
    setActionError(null)
    try {
      await updateMutation.mutateAsync({
        orgId,
        shiftId: shift.id,
        data: { status },
      })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleDelete = async () => {
    if (!shift) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        shiftId: shift.id,
      })
      setIsDeleteOpen(false)
      onBack?.()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  const copy: ShiftDetailsViewCopy = {
    backLabel: t("shift.details.back"),
    codeLabel: t("fields.code.label"),
    nameEnLabel: t("fields.nameEn.label"),
    nameArLabel: t("fields.nameAr.label"),
    startLabel: t("fields.startTime.label"),
    endLabel: t("fields.endTime.label"),
    breakLabel: t("fields.breakMinutes.label"),
    graceLabel: t("fields.graceMinutes.label"),
    crossesMidnightLabel: t("fields.crossesMidnight.label"),
    weeklyOffDaysLabel: t("fields.weeklyOffDays.label"),
    statusLabel: t("fields.status.label"),
    createdLabel: t("shift.details.createdAt"),
    updatedLabel: t("shift.details.updatedAt"),
    assignmentsLabel: t("shift.details.assignments"),
    employeeLabel: t("fields.employee.label"),
    effectiveFromLabel: t("fields.effectiveFrom.label"),
    effectiveToLabel: t("fields.effectiveTo.label"),
    unknownEmployee: t("record.table.unknownEmployee"),
    emptyAssignments: t("shiftAssignment.empty.title"),
  }

  const actions = shift ? (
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
        <ShiftButton orgId={orgId} shiftId={shift.id} />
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

      <ShiftDetailsView
        shift={shift}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={copy}
        statusLabel={shift ? getStatusLabel(shift.status) : ""}
        crossesMidnightLabel={
          shift
            ? shift.crossesMidnight
              ? t("labels.yes")
              : t("labels.no")
            : ""
        }
        weeklyOffDays={
          shift
            ? shift.weeklyOffDays.length > 0
              ? shift.weeklyOffDays.map(getWeekdayLabel).join(", ")
              : ""
            : ""
        }
        assignments={assignmentsQuery.assignments.map((assignment) => ({
          id: assignment.id,
          employeeName:
            getEmployeeName(assignment.employeeId) ??
            t("record.table.unknownEmployee"),
          effectiveFrom: assignment.effectiveFrom,
          effectiveTo: assignment.effectiveTo,
        }))}
        assignmentsLoading={assignmentsQuery.isLoading}
        assignmentsError={
          assignmentsQuery.isError
            ? (parseApiError(assignmentsQuery.error).message ?? null)
            : null
        }
        createdAt={shift ? formatDate(shift.createdAt) : ""}
        updatedAt={shift ? formatDate(shift.updatedAt) : ""}
        onBack={onBack}
        actions={actions}
      />

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open)
          if (!open) setDeleteError(null)
        }}
        title={t("shift.delete.title")}
        description={
          deleteError ??
          t("shift.delete.description", {
            name: shift ? getShiftDisplayName(shift) : "",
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
