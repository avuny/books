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
      t(`opening.status.${status}`),
    getApplicantStatusLabel: (status: ApplicantStatus) =>
      t(`applicant.status.${status}`),
    getApplicantSourceLabel: (source: ApplicantSource) =>
      t(`applicant.source.${source}`),
    getApplicationStageLabel: (stage: ApplicationStage) =>
      t(`application.stage.${stage}`),
    getOfferStatusLabel: (status: OfferStatus) => t(`offer.status.${status}`),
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
