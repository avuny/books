import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { SelfServiceSection } from "../components/index.js"
import {
  useClockInSelfServiceMutation,
  useClockOutSelfServiceMutation,
  useSelfServiceAbilities,
  useSelfServiceAttendanceQuery,
} from "../self-service-api.js"
import { AttendanceRecordsView } from "./attendance-records-view.js"

export type AttendanceSectionProps = {
  orgId: string
  /** False when the home says this section is not present (owning module not effective) — renders nothing (R2). */
  present: boolean
}

// Container: useTranslation, API, and clock in/out actions only.
// A module-disabled error renders nothing (R2); any other error shows
// the section error state. Clock in/out send the required bodies
// (contracts `MeClockInSchema` / `MeClockOutSchema`): clock-in sends
// today (browser-local YYYY-MM-DD) + now (ISO); clock-out sends now.
// The server derives the stored workDate from checkInAt in the org
// timezone (attendance R1); the open record comes from this section's
// own query (`openRecord`), never from the home (the home carries
// section keys only).
export function AttendanceSection({ orgId, present }: AttendanceSectionProps) {
  const { t, i18n } = useTranslation("self-service")
  const [serverError, setServerError] = useState<string | null>(null)
  const query = useSelfServiceAttendanceQuery(orgId)
  const abilities = useSelfServiceAbilities(orgId)
  const clockIn = useClockInSelfServiceMutation(orgId)
  const clockOut = useClockOutSelfServiceMutation(orgId)

  const errorCode = query.isError
    ? (parseApiError(query.error).code ?? "")
    : ""
  const moduleOff =
    errorCode === "HR_ATTENDANCE_MODULE_DISABLED" ||
    errorCode === "MODULE_NOT_ENABLED"
  const errorMessage =
    serverError ??
    (query.isError
      ? (parseApiError(query.error).message ?? t("errors.generic"))
      : null)

  if (moduleOff) return null

  const openRecord = query.openRecord !== null

  const handleClockIn = async () => {
    setServerError(null)
    try {
      const now = new Date()
      await clockIn.mutateAsync({
        orgId,
        data: {
          workDate: now.toLocaleDateString("en-CA"),
          checkInAt: now.toISOString(),
        },
      })
    } catch (e) {
      setServerError(parseApiError(e).message ?? t("errors.generic"))
    }
  }

  const handleClockOut = async () => {
    setServerError(null)
    try {
      await clockOut.mutateAsync({
        orgId,
        data: { checkOutAt: new Date().toISOString() },
      })
    } catch (e) {
      setServerError(parseApiError(e).message ?? t("errors.generic"))
    }
  }

  return (
    <SelfServiceSection
      copy={{
        title: t("sections.attendance.title"),
        description: t("sections.attendance.description"),
        loadingLabel: t("common.loading"),
      }}
      present={present}
      isLoading={query.isLoading}
      isError={query.isError}
      errorMessage={errorMessage}
      emptyMessage={null}
      onRetry={() => void query.refetch()}
      retryLabel={t("actions.retry")}
    >
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {openRecord ? t("attendance.openRecord") : t("attendance.noOpenRecord")}
      </p>
      {serverError ? (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {abilities.canClockIn && !openRecord ? (
          <Button
            type="button"
            size="sm"
            onClick={handleClockIn}
            disabled={clockIn.isPending}
          >
            {clockIn.isPending
              ? t("attendance.actions.clockingIn")
              : t("attendance.actions.clockIn")}
          </Button>
        ) : null}
        {abilities.canClockOut && openRecord ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleClockOut}
            disabled={clockOut.isPending}
          >
            {clockOut.isPending
              ? t("attendance.actions.clockingOut")
              : t("attendance.actions.clockOut")}
          </Button>
        ) : null}
      </div>
      <h3 className="text-sm font-semibold text-foreground">
        {t("attendance.recordsTitle")}
      </h3>
      {query.records.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("attendance.emptyRecords")}
        </p>
      ) : (
        <AttendanceRecordsView
          copy={{
            fields: {
              workDate: t("attendance.fields.workDate"),
              checkIn: t("attendance.fields.checkIn"),
              checkOut: t("attendance.fields.checkOut"),
              status: t("attendance.fields.status"),
              worked: t("attendance.fields.worked"),
            },
            statuses: {
              OPEN: t("attendance.statuses.OPEN"),
              CLOSED: t("attendance.statuses.CLOSED"),
              CORRECTED: t("attendance.statuses.CORRECTED"),
            },
          }}
          records={query.records}
          locale={i18n.language}
        />
      )}
    </SelfServiceSection>
  )
}
