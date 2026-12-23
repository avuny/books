import { and, eq, isNull, sql } from "@avuny/db"
import {
  hrDepartments,
  mergeTranslationPatch,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  type HrDepartmentNameTranslationsBackfillReport,
} from "@avuny/contracts/platform-admin"
import { ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Fills `hr_departments.name_translations` from the legacy `name_ar` column
 * (#2063, follow-up to the HR departments pilot A, #2059).
 *
 * Migration `0131` added the map empty and filled nothing, so every existing
 * department still carries its Arabic name only in `name_ar`. This is the
 * named backfill for that gap, and it is deliberately narrow:
 *
 * - A candidate is a non-deleted row whose `name_translations` is empty
 *   (`'{}'::jsonb`) and whose `name_ar` is non-empty. The fill writes
 *   `{"ar": name_ar}` for those rows only, through the shared atomic merge
 *   primitive, never a read-modify-write of the whole map.
 * - A row that already carries an `ar` translation is skipped and reported:
 *   that value is a decision, not a gap, and is never overwritten.
 * - A row whose map is populated without an `ar` entry is also skipped and
 *   reported. The candidate definition is an empty map; a populated map is
 *   somebody's write and this run does not merge into it.
 * - A row with a blank `name_ar` has nothing to fill from and is reported.
 * - `dryRun` reports the same numbers and writes nothing.
 *
 * One transaction per organisation, with one audit row per organisation that
 * had rows filled, naming every department filled in that transaction. It is
 * idempotent: a second run finds the filled rows already carrying `ar` and
 * fills nothing.
 *
 * There is deliberately no route, cron, seed or deploy call: like the
 * organisation backfills this never runs as a side effect of a deploy, and a
 * real-environment run (dry run first, then apply) needs the owner's explicit
 * go for that named run.
 */

type Report = HrDepartmentNameTranslationsBackfillReport

/** The rows this run writes, named once so the audit trail and the report agree. */
const Resource = "hr-department"

type Classification =
  | "eligible"
  | "already-has-arabic"
  | "translations-populated"
  | "no-arabic-name"

function classify(row: {
  nameAr: string
  nameTranslations: Record<string, string>
}): Classification {
  const translations = row.nameTranslations ?? {}
  if (translations.ar) return "already-has-arabic"
  if (Object.keys(translations).length > 0) return "translations-populated"
  if (!row.nameAr.trim()) return "no-arabic-name"
  return "eligible"
}

/**
 * Backfills empty HR department `name_translations` maps from `name_ar`.
 *
 * `organizationIds` limits the run to those organisations (a staged or pilot
 * run). Omit for all.
 */
export async function backfillHrDepartmentNameTranslations(
  db: DB,
  admin: PlatformAdmin,
  input: { dryRun: boolean; organizationIds?: string[] },
  ctx: RequestContext
): Promise<Result<Report, never>> {
  const scope = input.organizationIds ? new Set(input.organizationIds) : null
  const organizationRows = (
    await db
      .selectDistinct({ orgId: hrDepartments.orgId })
      .from(hrDepartments)
      .where(isNull(hrDepartments.deletedAt))
  ).filter((r) => !scope || scope.has(r.orgId))

  const report: Report = {
    dryRun: input.dryRun,
    considered: 0,
    eligibleDepartmentIds: [],
    filledDepartmentIds: [],
    skippedAlreadyHasArabic: 0,
    skippedTranslationsPopulated: 0,
    skippedNoArabicName: 0,
  }

  for (const { orgId } of organizationRows) {
    // One transaction per organisation, so a failure names one organisation
    // and the rest of the run is unaffected. The lock is only taken when the
    // run writes: a dry run must not hold anything, and it must not look
    // like it did.
    const outcome = await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          id: hrDepartments.id,
          nameAr: hrDepartments.nameAr,
          nameTranslations: hrDepartments.nameTranslations,
        })
        .from(hrDepartments)
        .where(
          and(eq(hrDepartments.orgId, orgId), isNull(hrDepartments.deletedAt))
        )
        .for(input.dryRun ? "share" : "update")

      const eligible: string[] = []
      const filled: string[] = []
      let skippedAlreadyHasArabic = 0
      let skippedTranslationsPopulated = 0
      let skippedNoArabicName = 0

      for (const row of rows) {
        switch (classify(row)) {
          case "already-has-arabic":
            skippedAlreadyHasArabic += 1
            break
          case "translations-populated":
            skippedTranslationsPopulated += 1
            break
          case "no-arabic-name":
            skippedNoArabicName += 1
            break
          case "eligible": {
            eligible.push(row.id)
            if (input.dryRun) break
            // The empty-map guard is repeated in the UPDATE itself, so a
            // concurrent write to the map wins over this run rather than
            // being merged over or overwritten.
            const updated = await tx
              .update(hrDepartments)
              .set({
                nameTranslations: mergeTranslationPatch(
                  hrDepartments.nameTranslations,
                  { ar: row.nameAr }
                ),
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(hrDepartments.id, row.id),
                  eq(hrDepartments.orgId, orgId),
                  isNull(hrDepartments.deletedAt),
                  sql`${hrDepartments.nameTranslations} = '{}'::jsonb`
                )
              )
              .returning({ id: hrDepartments.id })
            if (updated.length > 0) filled.push(row.id)
            break
          }
        }
      }

      if (!input.dryRun && filled.length > 0) {
        await writePlatformAudit(tx, {
          adminId: admin.id,
          action:
            PLATFORM_AUDIT_ACTIONS.HR_DEPARTMENT_NAME_TRANSLATIONS_BACKFILLED,
          resource: Resource,
          resourceId: orgId,
          after: {
            organizationId: orgId,
            filledDepartmentIds: filled,
            source: "hr-department-name-translations-backfill",
          },
          ipAddress: ctx.ipAddress,
        })
      }

      return {
        considered: rows.length,
        eligible,
        filled,
        skippedAlreadyHasArabic,
        skippedTranslationsPopulated,
        skippedNoArabicName,
      }
    })

    report.considered += outcome.considered
    report.eligibleDepartmentIds.push(...outcome.eligible)
    report.filledDepartmentIds.push(...outcome.filled)
    report.skippedAlreadyHasArabic += outcome.skippedAlreadyHasArabic
    report.skippedTranslationsPopulated += outcome.skippedTranslationsPopulated
    report.skippedNoArabicName += outcome.skippedNoArabicName
  }

  return ok({ data: report })
}
