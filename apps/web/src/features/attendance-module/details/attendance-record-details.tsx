import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  ClockOutButton,
  CorrectionButton,
} from "../forms/index.js"
import {
  useAttendanceAbilities,
  useAttendanceEmployeeNames,
  useAttendanceRecord,
  useShiftNames,
} from "../attendance-api.js"
import {
  allowedAttendanceRecordActions,
} from "../lib/attendance-transitions.js"
import { formatMinutes, isoToTimeOfDay } from "../lib/attendance-dates.js"
import { useAttendanceLabels } from "../lib/use-attendance-labels.js"
import {
  AttendanceRecordDetailsView,
  type AttendanceRecordDetailsViewCopy,
} from "./attendance-record-details-view.js"

export type AttendanceRecordDetailsProps = {
  orgId: string
  recordId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
// Records are never edited or deleted: a closed record changes only
// through an approved correction (R3).
export function AttendanceRecordDetails({
  orgId,
  recordId,
  onBack,
}: AttendanceRecordDetailsProps) {
  const { t, i18n } = useTranslation("attendance")
  const { record, isLoading, error } = useAttendanceRecord(orgId, recordId)
  const abilities = useAttendanceAbilities(orgId)
  const { getRecordStatusLabel, getSourceLabel } = useAttendanceLabels()
  const { getEmployeeName } = useAttendanceEmployeeNames(orgId)
  const { getShiftName } = useShiftNames(orgId)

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

  const allowed = record ? allowedAttendanceRecordActions(record.status) : null

  const copy: AttendanceRecordDetailsViewCopy = {
    backLabel: t("record.details.back"),
    employeeLabel: t("fields.employee.label"),
    workDateLabel: t("fields.workDate.label"),
    checkInLabel: t("fields.checkInAt.label"),
    checkOutLabel: t("fields.checkOutAt.label"),
    sourceLabel: t("fields.source.label"),
    statusLabel: t("fields.status.label"),
    lateLabel: t("fields.lateMinutes.label"),
    earlyLabel: t("fields.earlyMinutes.label"),
    workedLabel: t("fields.workedMinutes.label"),
    overtimeLabel: t("fields.overtimeMinutes.label"),
    shiftLabel: t("fields.shift.label"),
    noShift: t("record.details.noShift"),
    createdLabel: t("record.details.createdAt"),
    updatedLabel: t("record.details.updatedAt"),
    unknownEmployee: t("record.table.unknownEmployee"),
    unknownShift: t("shiftAssignment.table.unknownShift"),
  }

  const actions = record ? (
    <>
      {allowed?.canClockOut && abilities.attendance.canCreate ? (
        <ClockOutButton
          orgId={orgId}
          recordId={record.id}
          workDate={record.workDate}
        />
      ) : null}
      {allowed?.canRequestCorrection && abilities.correction.canCreate ? (
        <CorrectionButton orgId={orgId} recordId={record.id} />
      ) : null}
    </>
  ) : undefined

  return (
    <AttendanceRecordDetailsView
      record={record}
      isLoading={isLoading}
      errorMessage={error ? parseApiError(error).message : null}
      copy={copy}
      statusLabel={record ? getRecordStatusLabel(record.status) : ""}
      sourceLabel={record ? getSourceLabel(record.source) : ""}
      employeeName={
        record?.employeeId ? getEmployeeName(record.employeeId) : null
      }
      shiftName={
        record?.shiftId ? getShiftName(record.shiftId) : null
      }
      checkInAt={record ? isoToTimeOfDay(record.checkInAt) : ""}
      checkOutAt={
        record?.checkOutAt ? isoToTimeOfDay(record.checkOutAt) : null
      }
      lateMinutes={record ? formatMinutes(record.lateMinutes) : ""}
      earlyMinutes={record ? formatMinutes(record.earlyMinutes) : ""}
      workedMinutes={record ? formatMinutes(record.workedMinutes) : ""}
      overtimeMinutes={record ? formatMinutes(record.overtimeMinutes) : ""}
      createdAt={record ? formatDate(record.createdAt) : ""}
      updatedAt={record ? formatDate(record.updatedAt) : ""}
      onBack={onBack}
      actions={actions}
    />
  )
}
