
import { useTranslation } from "react-i18next"

import type {
  CertificationReminderStatus,
  CertificationValidity,
  CourseStatus,
  EnrollmentResult,
  EnrollmentStatus,
  TrainingSessionStatus,
} from "../types.js"

export function useTrainingLabels() {
  const { t, i18n } = useTranslation("training")
  const isArabic = i18n.language.startsWith("ar")
  return {
    getCourseStatusLabel: (status: CourseStatus) =>
      t(`labels.courseStatuses.${status}`),
    getSessionStatusLabel: (status: TrainingSessionStatus) =>
      t(`labels.sessionStatuses.${status}`),
    getEnrollmentStatusLabel: (status: EnrollmentStatus) =>
      t(`labels.enrollmentStatuses.${status}`),
    getEnrollmentResultLabel: (result: EnrollmentResult) =>
      t(`labels.enrollmentResults.${result}`),
    getValidityLabel: (validity: CertificationValidity) =>
      t(`labels.validities.${validity}`),
    getReminderStatusLabel: (status: CertificationReminderStatus) =>
      t(`labels.reminderStatuses.${status}`),
    getMandatoryLabel: (mandatory: boolean) =>
      mandatory ? t("labels.mandatory") : t("labels.optional"),
    /**
     * Bilingual name snapshots (nameEn/nameAr) in the UI locale, with
     * the other language as fallback; null when both are missing.
     */
    pickName: (
      nameEn: string | null | undefined,
      nameAr: string | null | undefined,
    ): string | null =>
      (isArabic ? (nameAr ?? nameEn) : (nameEn ?? nameAr)) ?? null,
    formatDate: (iso: string) => {
      // Date-only values (issuedOn/expiresOn) parse as local dates so
      // they never shift a day in western time zones.
      const d = /^\d{4}-\d{2}-\d{2}$/.test(iso)
        ? new Date(`${iso}T00:00:00`)
        : new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString()
    },
    formatDateTime: (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleString()
    },
  }
}
