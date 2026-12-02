import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type {
  AttendanceCorrectionStatus,
  AttendanceDayType,
  AttendanceRecordStatus,
  AttendanceSource,
  AttendanceStatus,
} from "../types.js"

export function useAttendanceLabels() {
  const { t } = useTranslation("attendance")

  const getStatusLabel = useCallback(
    (status: AttendanceStatus | string) =>
      t(`labels.statuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getRecordStatusLabel = useCallback(
    (status: AttendanceRecordStatus | string) =>
      t(`labels.recordStatuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getCorrectionStatusLabel = useCallback(
    (status: AttendanceCorrectionStatus | string) =>
      t(`labels.correctionStatuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getSourceLabel = useCallback(
    (source: AttendanceSource | string) =>
      t(`labels.sources.${source}`, { defaultValue: source }),
    [t],
  )

  const getDayTypeLabel = useCallback(
    (dayType: AttendanceDayType | string) =>
      t(`labels.dayTypes.${dayType}`, { defaultValue: dayType }),
    [t],
  )

  const getWeekdayLabel = useCallback(
    (weekday: number) =>
      t(`labels.weekdays.${weekday}`, { defaultValue: String(weekday) }),
    [t],
  )

  return {
    getStatusLabel,
    getRecordStatusLabel,
    getCorrectionStatusLabel,
    getSourceLabel,
    getDayTypeLabel,
    getWeekdayLabel,
  }
}
