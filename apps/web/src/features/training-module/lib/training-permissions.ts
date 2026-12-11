
import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { TrainingAbilities } from "../types.js"

/**
 * Pure permission derivation for the training UI. Hiding is cosmetic
 * only; the server enforces every training permission. Keys are
 * hyphenated (D-REC-3, D-TRN-1): hr-course, hr-training-session,
 * hr-enrollment, hr-certification. Mandatory gaps check both
 * list:hr-course and list:hr-certification (D-TRN-9); reminders list
 * under list:hr-certification and the manual run under
 * update:hr-certification (D-TRN-11).
 */
export function deriveTrainingAbilities(
  snapshot: PermissionSnapshot,
): TrainingAbilities {
  const canListCourses = hasPermission(snapshot, "list:hr-course")
  const canListCertifications = hasPermission(
    snapshot,
    "list:hr-certification",
  )
  const canUpdateCertification = hasPermission(
    snapshot,
    "update:hr-certification",
  )
  return {
    canListCourses,
    canCreateCourse: hasPermission(snapshot, "create:hr-course"),
    canReadCourse: hasPermission(snapshot, "read:hr-course"),
    canUpdateCourse: hasPermission(snapshot, "update:hr-course"),
    canDeleteCourse: hasPermission(snapshot, "delete:hr-course"),
    canListSessions: hasPermission(snapshot, "list:hr-training-session"),
    canCreateSession: hasPermission(snapshot, "create:hr-training-session"),
    canReadSession: hasPermission(snapshot, "read:hr-training-session"),
    canUpdateSession: hasPermission(snapshot, "update:hr-training-session"),
    canDeleteSession: hasPermission(snapshot, "delete:hr-training-session"),
    canListEnrollments: hasPermission(snapshot, "list:hr-enrollment"),
    canCreateEnrollment: hasPermission(snapshot, "create:hr-enrollment"),
    canReadEnrollment: hasPermission(snapshot, "read:hr-enrollment"),
    canUpdateEnrollment: hasPermission(snapshot, "update:hr-enrollment"),
    canDeleteEnrollment: hasPermission(snapshot, "delete:hr-enrollment"),
    canListCertifications,
    canCreateCertification: hasPermission(
      snapshot,
      "create:hr-certification",
    ),
    canReadCertification: hasPermission(snapshot, "read:hr-certification"),
    canUpdateCertification,
    canDeleteCertification: hasPermission(
      snapshot,
      "delete:hr-certification",
    ),
    canListMandatoryGaps: canListCourses && canListCertifications,
    canListReminders: canListCertifications,
    canRunReminders: canUpdateCertification,
  }
}
