import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { RecruitmentAbilities } from "../types.js"

/**
 * Pure permission derivation for the recruitment UI. Hiding is cosmetic
 * only; the server enforces every recruitment permission. Keys follow
 * `docs/modules/hr/NAV.md` §2 (hyphenated form, D-REC-3).
 */
export function deriveRecruitmentAbilities(
  snapshot: PermissionSnapshot,
): RecruitmentAbilities {
  return {
    canListOpenings: hasPermission(snapshot, "list:hr-job-opening"),
    canCreateOpening: hasPermission(snapshot, "create:hr-job-opening"),
    canReadOpening: hasPermission(snapshot, "read:hr-job-opening"),
    canUpdateOpening: hasPermission(snapshot, "update:hr-job-opening"),
    canDeleteOpening: hasPermission(snapshot, "delete:hr-job-opening"),
    canReadAllOpenings: hasPermission(snapshot, "read_all:hr-job-opening"),
    canListApplicants: hasPermission(snapshot, "list:hr-applicant"),
    canCreateApplicant: hasPermission(snapshot, "create:hr-applicant"),
    canReadApplicant: hasPermission(snapshot, "read:hr-applicant"),
    canUpdateApplicant: hasPermission(snapshot, "update:hr-applicant"),
    canDeleteApplicant: hasPermission(snapshot, "delete:hr-applicant"),
    canExportApplicants: hasPermission(snapshot, "export:hr-applicant"),
    canReadAllApplicants: hasPermission(snapshot, "read_all:hr-applicant"),
    canListApplications: hasPermission(snapshot, "list:hr-application"),
    canCreateApplication: hasPermission(
      snapshot,
      "create:hr-application",
    ),
    canReadApplication: hasPermission(snapshot, "read:hr-application"),
    canUpdateApplication: hasPermission(
      snapshot,
      "update:hr-application",
    ),
    canDeleteApplication: hasPermission(
      snapshot,
      "delete:hr-application",
    ),
    canHireApplication: hasPermission(snapshot, "hire:hr-application"),
    canReadAllApplications: hasPermission(
      snapshot,
      "read_all:hr-application",
    ),
    canListInterviews: hasPermission(snapshot, "list:hr-interview"),
    canCreateInterview: hasPermission(snapshot, "create:hr-interview"),
    canReadInterview: hasPermission(snapshot, "read:hr-interview"),
    canUpdateInterview: hasPermission(snapshot, "update:hr-interview"),
    canDeleteInterview: hasPermission(snapshot, "delete:hr-interview"),
    canReadAllInterviews: hasPermission(snapshot, "read_all:hr-interview"),
    canCreateFeedback: hasPermission(
      snapshot,
      "create:hr-interview-feedback",
    ),
    canListFeedback: hasPermission(snapshot, "list:hr-interview-feedback"),
    canListOffers: hasPermission(snapshot, "list:hr-offer"),
    canCreateOffer: hasPermission(snapshot, "create:hr-offer"),
    canReadOffer: hasPermission(snapshot, "read:hr-offer"),
    canUpdateOffer: hasPermission(snapshot, "update:hr-offer"),
    canDeleteOffer: hasPermission(snapshot, "delete:hr-offer"),
    canApproveOffer: hasPermission(snapshot, "approve:hr-offer"),
    canReadSensitiveOffer: hasPermission(
      snapshot,
      "read_sensitive:hr-offer",
    ),
    canReadAllOffers: hasPermission(snapshot, "read_all:hr-offer"),
  }
}
