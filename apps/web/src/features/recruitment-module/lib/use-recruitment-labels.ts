import { useTranslation } from "react-i18next"

import type {
  ApplicantSource,
  ApplicantStatus,
  ApplicationStage,
  JobOpeningStatus,
  OfferStatus,
} from "../types.js"

export function useRecruitmentLabels() {
  const { t } = useTranslation("recruitment")
  return {
    getOpeningStatusLabel: (status: JobOpeningStatus) =>
      t(`labels.jobOpeningStatuses.${status}`),
    getApplicantStatusLabel: (status: ApplicantStatus) =>
      t(`labels.applicantStatuses.${status}`),
    getApplicantSourceLabel: (source: ApplicantSource) =>
      t(`labels.applicantSources.${source}`),
    getApplicationStageLabel: (stage: ApplicationStage) =>
      t(`labels.applicationStages.${stage}`),
    getOfferStatusLabel: (status: OfferStatus) =>
      t(`labels.offerStatuses.${status}`),
    formatDate: (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString()
    },
    formatDateTime: (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleString()
    },
  }
}
