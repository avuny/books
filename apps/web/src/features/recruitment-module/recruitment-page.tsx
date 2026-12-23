import { JobOpeningList } from "./list/index.js"

export type RecruitmentPageProps = {
  orgId: string
  /** The route decides how to navigate to the opening page. */
  onViewOpening: (jobOpeningId: string) => void
}

/**
 * Recruitment home (`/hr/recruitment`, NAV.md §2): the job-openings list.
 * The pipeline board lives on the opening detail route.
 */
export function RecruitmentPage({
  orgId,
  onViewOpening,
}: RecruitmentPageProps) {
  return <JobOpeningList orgId={orgId} onViewOpening={onViewOpening} />
}
