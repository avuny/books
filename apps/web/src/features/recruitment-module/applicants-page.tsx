import { ApplicantList } from "./list/index.js"

export type ApplicantsPageProps = {
  orgId: string
  /** The route decides how to navigate to the applicant page. */
  onViewApplicant: (applicantId: string) => void
}

/**
 * Applicants home (`/hr/applicants`, NAV.md §2): the applicants list.
 * Applications, interviews and offers live as tabs on the applicant detail route.
 */
export function ApplicantsPage({
  orgId,
  onViewApplicant,
}: ApplicantsPageProps) {
  return <ApplicantList orgId={orgId} onViewApplicant={onViewApplicant} />
}
