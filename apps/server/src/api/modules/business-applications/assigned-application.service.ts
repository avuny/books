import {
  BUSINESS_APPLICATION_NOT_ASSIGNED,
  type AssignedBusinessApplication,
} from "@avuny/contracts/business-application"
import { db } from "../../db.js"
import {
  createAssignedApplicationRepository,
  type AssignedApplicationRepository,
} from "./assigned-application.repository.js"

/**
 * The application an organization is assigned, with its modes and sections (#1269).
 *
 * A tenant screen asks one question - "what am I running?" - and the answer is either the pinned
 * version's composition or the fact that nothing is assigned. Those are different answers, so the
 * second one is a named refusal rather than an empty object: a screen that cannot tell them apart
 * would render "no application" and "an application with nothing in it" the same way.
 */
export type AssignedApplicationResult =
  | { ok: true; application: AssignedBusinessApplication }
  | { ok: false; code: typeof BUSINESS_APPLICATION_NOT_ASSIGNED }

export function createAssignedApplicationService(
  repository: AssignedApplicationRepository = createAssignedApplicationRepository({
    db,
  })
) {
  return {
    async forOrganization(orgId: string): Promise<AssignedApplicationResult> {
      const row = await repository.findActivePrimary(orgId)
      if (!row) {
        return { ok: false, code: BUSINESS_APPLICATION_NOT_ASSIGNED }
      }
      const modes = await repository.composition(row.versionId)
      return {
        ok: true,
        application: {
          applicationId: row.applicationId,
          applicationKey: row.applicationKey,
          applicationNameEn: row.applicationNameEn,
          applicationNameAr: row.applicationNameAr,
          applicationLabelTranslations: row.applicationLabelTranslations,
          versionId: row.versionId,
          versionNumber: row.versionNumber,
          assignedAt: row.assignedAt.toISOString(),
          source: row.source,
          modes,
        },
      }
    },
  }
}

export type AssignedApplicationService = ReturnType<
  typeof createAssignedApplicationService
>

export const assignedApplicationService = createAssignedApplicationService()
