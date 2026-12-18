import { and, asc, eq } from "drizzle-orm"
import { BA_GENERAL_BUSINESS_KEY } from "@avuny/contracts/platform-admin"
import {
  adoptApplicationType,
  businessApplications,
  businessApplicationVersions,
  organizationBusinessApplications,
  organizations,
  type DB,
  type Tx,
} from "@avuny/db"

/**
 * The assignment row that makes the seeded General Business application reachable (#1269).
 *
 * #1229 seeded the composition - 5 modes, 15 sections, and one module assignment per ready web
 * destination (37 when it merged; the catalog is code-owned and has grown since) - and nothing ever
 * assigned it to an organization, so no tenant could read any of it. This writes that one row, for
 * one organization, and nothing else: the composition itself is not touched here.
 *
 * Same contract as `general-business.seed.ts`, because a seed that behaves differently from its
 * neighbour is how a deploy learns to be surprising: it is idempotent, it returns a status rather
 * than throwing, and it never overwrites a decision an admin made. An assignment that is already
 * there pointing somewhere else is `skipped` with a reason, not corrected.
 */
export interface GeneralBusinessAssignmentSummary {
  /**
   * `created` when this run wrote the assignment.
   * `unchanged` when an active primary assignment already pins the version this seed would pin.
   * `skipped` when there is nothing safe to do: no such organization, no seeded application, no
   * published version, or an active primary assignment that pins a different version.
   */
  status: "created" | "unchanged" | "skipped"
  organizationId: string | null
  applicationId: string | null
  pinnedVersionId: string | null
  versionNumber: number | null
  reason?: string
}

const skipped = (reason: string): GeneralBusinessAssignmentSummary => ({
  status: "skipped",
  organizationId: null,
  applicationId: null,
  pinnedVersionId: null,
  versionNumber: null,
  reason,
})

export async function seedGeneralBusinessAssignment({
  db,
  organizationCode = "preview-org",
}: {
  db: DB
  organizationCode?: string
}): Promise<GeneralBusinessAssignmentSummary> {
  return db.transaction(async (tx: Tx) => {
    const [org] = await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.code, organizationCode))
      .limit(1)
    // Production has no preview organization, and a seed does not invent one.
    if (!org) return skipped(`no organization with code ${organizationCode}`)

    const [application] = await tx
      .select({
        id: businessApplications.id,
        key: businessApplications.key,
        appTypeId: businessApplications.appTypeId,
      })
      .from(businessApplications)
      .where(eq(businessApplications.key, BA_GENERAL_BUSINESS_KEY))
      .limit(1)
    if (!application) {
      return skipped(`the ${BA_GENERAL_BUSINESS_KEY} application is not seeded`)
    }

    // The newest published version, which is the one an admin would pin by hand. Draft versions
    // are not assignable, so they are filtered out here rather than left to a foreign key.
    const published = (
      await tx
        .select({
          id: businessApplicationVersions.id,
          versionNumber: businessApplicationVersions.versionNumber,
          status: businessApplicationVersions.status,
        })
        .from(businessApplicationVersions)
        .where(eq(businessApplicationVersions.applicationId, application.id))
        .orderBy(asc(businessApplicationVersions.versionNumber))
    ).filter((row) => row.status === "published")
    const [version] = published.slice(-1)
    if (!version) {
      return skipped(
        `the ${BA_GENERAL_BUSINESS_KEY} application has no published version`
      )
    }

    const [existing] = await tx
      .select({
        id: organizationBusinessApplications.id,
        pinnedVersionId: organizationBusinessApplications.pinnedVersionId,
      })
      .from(organizationBusinessApplications)
      .where(
        and(
          eq(organizationBusinessApplications.organizationId, org.id),
          eq(organizationBusinessApplications.applicationId, application.id),
          eq(organizationBusinessApplications.isPrimary, true),
          eq(organizationBusinessApplications.status, "active")
        )
      )
      .limit(1)

    if (existing) {
      if (existing.pinnedVersionId === version.id) {
        return {
          status: "unchanged",
          organizationId: org.id,
          applicationId: application.id,
          pinnedVersionId: existing.pinnedVersionId,
          versionNumber: version.versionNumber,
        }
      }
      return {
        status: "skipped",
        organizationId: org.id,
        applicationId: application.id,
        pinnedVersionId: existing.pinnedVersionId,
        versionNumber: version.versionNumber,
        reason:
          "an active primary assignment already pins a different version; an admin set that and a seed does not overwrite it",
      }
    }

    await tx.insert(organizationBusinessApplications).values({
      organizationId: org.id,
      applicationId: application.id,
      pinnedVersionId: version.id,
      status: "active",
      isPrimary: true,
      source: "backfill",
    })

    // The type travels with the application here too (#1772). Creation, the backfill and this seed
    // are the three ways an assignment gets written without an admin choosing a type, and an
    // organization that holds an application and no type is exactly the state the type-change
    // refusal exists to prevent. Only a null type is filled: an organization an admin has classified
    // keeps its classification, which is a decision and not a gap.
    await adoptApplicationType(tx, org.id, application.appTypeId)

    return {
      status: "created",
      organizationId: org.id,
      applicationId: application.id,
      pinnedVersionId: version.id,
      versionNumber: version.versionNumber,
    }
  })
}
