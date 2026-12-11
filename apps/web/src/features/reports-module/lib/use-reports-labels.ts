import { useTranslation } from "react-i18next"

import type {
  CertificateReportRow,
  HeadcountCountedStatus,
  HeadcountSource,
  ReportAvailability,
  ReportKey,
  ReportScope,
  ReportSnapshotStatus,
} from "../types.js"

/**
 * Localized labels for the reports hub. All copy comes from the
 * contracts `reports` namespace (en/ar parity in contracts R1);
 * components hold no hard-coded user strings.
 */
export function useReportsLabels() {
  const { t, i18n } = useTranslation("reports")
  const isArabic = i18n.language.startsWith("ar")
  return {
    t,
    isArabic,
    getReportLabel: (reportKey: ReportKey) => t(`reports.${reportKey}`),
    getReportDescription: (reportKey: ReportKey) =>
      t(`reportDescriptions.${reportKey}`),
    getAvailabilityLabel: (availability: ReportAvailability) =>
      t(`availability.${availability}`),
    getScopeLabel: (scope: ReportScope) => t(`scope.${scope}`),
    getStatusLabel: (status: HeadcountCountedStatus) =>
      t(`statuses.${status}`),
    getSnapshotStatusLabel: (status: ReportSnapshotStatus) =>
      t(`statuses.${status}`),
    getKindLabel: (kind: CertificateReportRow["kind"]) =>
      t(`kinds.${kind}`),
    getAnsweredFromLabel: (source: HeadcountSource) =>
      source === "snapshot"
        ? t("summary.answeredFromSnapshot")
        : t("summary.answeredFromLive"),
    /**
     * Bilingual name snapshots (nameEn/nameAr) in the UI locale,
     * with the other language as fallback; null when both missing.
     */
    pickName: (
      nameEn: string | null | undefined,
      nameAr: string | null | undefined,
    ): string | null =>
      (isArabic ? (nameAr ?? nameEn) : (nameEn ?? nameAr)) ?? null,
    formatDate: (iso: string) => {
      // Date-only values parse as local dates so they never shift
      // a day in western time zones (training precedent).
      const d = /^\d{4}-\d{2}-\d{2}$/.test(iso)
        ? new Date(`${iso}T00:00:00`)
        : new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString()
    },
    formatDateTime: (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleString()
    },
    formatCount: (value: number) => value.toLocaleString(i18n.language),
  }
}
