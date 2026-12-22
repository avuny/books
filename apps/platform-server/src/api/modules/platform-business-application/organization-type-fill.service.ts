import { and, eq, isNull } from "@avuny/db"
import {
  adoptApplicationType,
  businessApplications,
  organizationBusinessApplications,
  organizations,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformBusinessApplicationErrorCode as Code,
  type BaTypeFillReport,
} from "@avuny/contracts/platform-admin"
import { ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Fills a null `organizations.app_type_id` from the type of the application the organisation
 * already holds (#2022).
 *
 * Three writers adopt an application's type onto an organisation: creation
 * (`organization.service.ts`), the General Business backfill (which skips an organisation that
 * already has an assignment) and the seed's assignment step (which covers one organisation, the
 * preview org). The platform-admin assignment adopts one too since #2022. That leaves a state the
 * product says cannot exist - an organisation holding an application and no type - reachable
 * whenever the application was still unclassified at the moment the assignment was written: the
 * deploy that classifies an application runs `pnpm seed` while the previous Worker is still serving
 * creation, so an organisation created in that window keeps a null type for good, because every
 * later writer skips it (it already has an assignment).
 *
 * This fills that column and nothing else. It is deliberately narrow:
 *
 * - It only ever fills a **null**. An organisation an admin classified keeps its classification,
 *   which is a decision and not a gap.
 * - It derives the value from the application the organisation **already holds**; it never assigns
 *   an application, never invents a type and never touches subscriptions, entitlements, roles or
 *   business records.
 * - An organisation whose active assignments carry **more than one type** is ambiguous, and is
 *   reported rather than resolved: picking one would be choosing an admin decision this run has no
 *   standing to make.
 * - An organisation whose assigned application is itself unclassified is reported, not written.
 *   Null stays null and the existing warnings still describe it correctly.
 * - `dryRun` reports the same numbers and writes nothing.
 *
 * It is idempotent: a second run finds no null types and fills nothing.
 *
 * There is deliberately no route, cron, seed or deploy call: like the assignment backfill this
 * never runs as a side effect of a deploy, and a production run needs the owner's explicit go for
 * that named run (BA-OPEN-4).
 */

type R<T> = Result<T, Code>

/** The column this run writes, named once so the audit trail and the report agree. */
const Resource = "organization"

type Resolved =
  | { status: "eligible"; appTypeId: string; applicationId: string }
  | { status: "no-assignment" }
  | { status: "application-untyped" }
  | { status: "ambiguous" }

type Reader = Parameters<typeof adoptApplicationType>[0]

/**
 * What type this organisation's own active assignments carry.
 *
 * Active rows only: an assignment an admin set to `suspended` or `revoked` is not the application
 * the organisation holds, and copying a type off one would classify an organisation by something
 * it no longer has.
 */
async function resolveAssignedType(
  tx: Reader,
  organizationId: string
): Promise<Resolved> {
  const rows = await tx
    .select({
      applicationId: organizationBusinessApplications.applicationId,
      appTypeId: businessApplications.appTypeId,
    })
    .from(organizationBusinessApplications)
    .innerJoin(
      businessApplications,
      eq(businessApplications.id, organizationBusinessApplications.applicationId)
    )
    .where(
      and(
        eq(organizationBusinessApplications.organizationId, organizationId),
        eq(organizationBusinessApplications.status, "active")
      )
    )
  if (rows.length === 0) return { status: "no-assignment" }
  const typed = rows.filter(
    (r): r is { applicationId: string; appTypeId: string } => !!r.appTypeId
  )
  if (typed.length === 0) return { status: "application-untyped" }
  const types = new Set(typed.map((r) => r.appTypeId))
  if (types.size > 1) return { status: "ambiguous" }
  return {
    status: "eligible",
    appTypeId: typed[0]!.appTypeId,
    applicationId: typed[0]!.applicationId,
  }
}

/**
 * Fills null organisation types from the assigned application's type.
 *
 * `organizationIds` limits the run to those organisations (a staged or pilot run). Omit for all.
 */
export async function fillOrganizationTypes(
  db: DB,
  admin: PlatformAdmin,
  input: { dryRun: boolean; organizationIds?: string[] },
  ctx: RequestContext
): Promise<R<BaTypeFillReport>> {
  const scope = input.organizationIds ? new Set(input.organizationIds) : null
  const candidates = (
    await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        and(isNull(organizations.deletedAt), isNull(organizations.appTypeId))
      )
  ).filter((o) => !scope || scope.has(o.id))

  const eligibleOrganizationIds: string[] = []
  let filled = 0
  let skippedNoAssignment = 0
  let skippedApplicationUntyped = 0
  let skippedAmbiguous = 0

  for (const candidate of candidates) {
    // One transaction per organisation, so a failure names one organisation and the rest of the
    // run is unaffected. The lock is only taken when the run writes: a dry run must not hold
    // anything, and it must not look like it did.
    const outcome = await db.transaction(async (tx) => {
      const [locked] = await tx
        .select({ id: organizations.id, appTypeId: organizations.appTypeId })
        .from(organizations)
        .where(
          and(
            eq(organizations.id, candidate.id),
            isNull(organizations.deletedAt)
          )
        )
        .for(input.dryRun ? "share" : "update")
      // Deleted, or classified by someone else since the candidate list was read: nothing to do,
      // and nothing to report as eligible either.
      if (!locked || locked.appTypeId) return { status: "gone" as const }

      const resolved = await resolveAssignedType(tx, candidate.id)
      if (resolved.status !== "eligible") return resolved
      if (input.dryRun) return resolved

      // `adoptApplicationType` fills only a null and returns false when the row was already
      // classified, so a concurrent classification wins over this run rather than being overwritten.
      const wrote = await adoptApplicationType(
        tx,
        candidate.id,
        resolved.appTypeId
      )
      if (!wrote) return { status: "gone" as const }
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.ORG_APP_TYPE_FILLED,
        resource: Resource,
        resourceId: candidate.id,
        after: {
          appTypeId: resolved.appTypeId,
          applicationId: resolved.applicationId,
          source: "type-fill",
        },
        ipAddress: ctx.ipAddress,
      })
      return resolved
    })

    switch (outcome.status) {
      case "eligible":
        eligibleOrganizationIds.push(candidate.id)
        if (!input.dryRun) filled += 1
        break
      case "no-assignment":
        skippedNoAssignment += 1
        break
      case "application-untyped":
        skippedApplicationUntyped += 1
        break
      case "ambiguous":
        skippedAmbiguous += 1
        break
      case "gone":
        break
    }
  }

  return ok({
    data: {
      dryRun: input.dryRun,
      eligibleOrganizationIds,
      filled,
      skippedNoAssignment,
      skippedApplicationUntyped,
      skippedAmbiguous,
    },
  })
}
