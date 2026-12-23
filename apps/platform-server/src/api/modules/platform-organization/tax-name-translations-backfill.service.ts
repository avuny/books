import { and, eq, sql } from "@avuny/db"
import {
  mergeTranslationPatch,
  taxClasses,
  taxCodes,
  taxGroups,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  type TaxNameTranslationsBackfillReport,
  type TaxNameTranslationsBackfillTableReport,
} from "@avuny/contracts/platform-admin"
import { ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Fills `name_translations` from the legacy `name_ar` on `tax_classes`,
 * `tax_groups` and `tax_codes` (#2075, following the HR departments
 * backfill, #2063 / PR #2069).
 *
 * The tax migration added the maps empty and filled nothing. Candidate is a
 * row whose map is empty (`'{}'::jsonb`) and whose `name_ar` is non-empty;
 * the fill writes `{"ar": name_ar}` through the shared atomic merge
 * primitive. Rows already carrying `ar`, rows whose map is populated
 * without `ar`, and rows with a blank `name_ar` are skipped and reported,
 * never written. Status and `is_active` do not exclude a row: inactive,
 * draft and seeded labels still need filling before switch/drop. Tax
 * tables have no `deleted_at`, so there is no soft-delete exclusion.
 *
 * One transaction per organisation covering all three tables, one audit
 * row per organisation that had rows filled. Idempotent. No route, cron,
 * seed or deploy call; a real-environment run needs the owner's explicit
 * go for that named run.
 */

type Report = TaxNameTranslationsBackfillReport
type TableReport = TaxNameTranslationsBackfillTableReport
type TableKey = "taxClasses" | "taxGroups" | "taxCodes"
type Row = { id: string; nameAr: string; nameTranslations: Record<string, string> }

const Resource = "tax-name-translations"

interface TableSpec {
  key: TableKey
  orgIds: (db: DB) => Promise<string[]>
  rows: (tx: DB, orgId: string, dryRun: boolean) => Promise<Row[]>
  fill: (tx: DB, orgId: string, row: Row) => Promise<boolean>
}

// Classes -> groups -> codes (#2075 order), consistently in every run so
// lock acquisition order never varies between invocations.
const TABLES: TableSpec[] = [
  {
    key: "taxClasses",
    orgIds: async (db) =>
      (await db.selectDistinct({ orgId: taxClasses.orgId }).from(taxClasses)).map((r) => r.orgId),
    rows: (tx, orgId, dryRun) =>
      tx
        .select({ id: taxClasses.id, nameAr: taxClasses.nameAr, nameTranslations: taxClasses.nameTranslations })
        .from(taxClasses)
        .where(eq(taxClasses.orgId, orgId))
        .orderBy(taxClasses.id)
        .for(dryRun ? "share" : "update"),
    fill: async (tx, orgId, row) => {
      const updated = await tx
        .update(taxClasses)
        .set({
          nameTranslations: mergeTranslationPatch(taxClasses.nameTranslations, { ar: row.nameAr }),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(taxClasses.id, row.id),
            eq(taxClasses.orgId, orgId),
            sql`${taxClasses.nameTranslations} = '{}'::jsonb`
          )
        )
        .returning({ id: taxClasses.id })
      return updated.length > 0
    },
  },
  {
    key: "taxGroups",
    orgIds: async (db) =>
      (await db.selectDistinct({ orgId: taxGroups.orgId }).from(taxGroups)).map((r) => r.orgId),
    rows: (tx, orgId, dryRun) =>
      tx
        .select({ id: taxGroups.id, nameAr: taxGroups.nameAr, nameTranslations: taxGroups.nameTranslations })
        .from(taxGroups)
        .where(eq(taxGroups.orgId, orgId))
        .orderBy(taxGroups.id)
        .for(dryRun ? "share" : "update"),
    fill: async (tx, orgId, row) => {
      const updated = await tx
        .update(taxGroups)
        .set({
          nameTranslations: mergeTranslationPatch(taxGroups.nameTranslations, { ar: row.nameAr }),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(taxGroups.id, row.id),
            eq(taxGroups.orgId, orgId),
            sql`${taxGroups.nameTranslations} = '{}'::jsonb`
          )
        )
        .returning({ id: taxGroups.id })
      return updated.length > 0
    },
  },
  {
    key: "taxCodes",
    orgIds: async (db) =>
      (await db.selectDistinct({ orgId: taxCodes.orgId }).from(taxCodes)).map((r) => r.orgId),
    rows: (tx, orgId, dryRun) =>
      tx
        .select({ id: taxCodes.id, nameAr: taxCodes.nameAr, nameTranslations: taxCodes.nameTranslations })
        .from(taxCodes)
        .where(eq(taxCodes.orgId, orgId))
        .orderBy(taxCodes.id)
        .for(dryRun ? "share" : "update"),
    fill: async (tx, orgId, row) => {
      const updated = await tx
        .update(taxCodes)
        .set({
          nameTranslations: mergeTranslationPatch(taxCodes.nameTranslations, { ar: row.nameAr }),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(taxCodes.id, row.id),
            eq(taxCodes.orgId, orgId),
            sql`${taxCodes.nameTranslations} = '{}'::jsonb`
          )
        )
        .returning({ id: taxCodes.id })
      return updated.length > 0
    },
  },
]

type Classification =
  | "eligible"
  | "already-has-arabic"
  | "translations-populated"
  | "no-arabic-name"

function classify(row: Row): Classification {
  const translations = row.nameTranslations ?? {}
  if (translations.ar) return "already-has-arabic"
  if (Object.keys(translations).length > 0) return "translations-populated"
  if (!row.nameAr.trim()) return "no-arabic-name"
  return "eligible"
}

const emptyTableReport = (): TableReport => ({
  considered: 0,
  eligibleIds: [],
  filledIds: [],
  skippedAlreadyHasArabic: 0,
  skippedTranslationsPopulated: 0,
  skippedNoArabicName: 0,
})

/**
 * Backfills empty tax `name_translations` maps from `name_ar`.
 * `organizationIds` limits the run to those organisations. Omit for all.
 */
export async function backfillTaxNameTranslations(
  db: DB,
  admin: PlatformAdmin,
  input: { dryRun: boolean; organizationIds?: string[] },
  ctx: RequestContext
): Promise<Result<Report, never>> {
  const scope = input.organizationIds ? new Set(input.organizationIds) : null
  const orgIdSet = new Set<string>()
  for (const table of TABLES) {
    for (const orgId of await table.orgIds(db)) {
      if (!scope || scope.has(orgId)) orgIdSet.add(orgId)
    }
  }
  const organizationIds = [...orgIdSet].sort()

  const report: Report = {
    dryRun: input.dryRun,
    considered: 0,
    eligibleCount: 0,
    filledCount: 0,
    skippedAlreadyHasArabic: 0,
    skippedTranslationsPopulated: 0,
    skippedNoArabicName: 0,
    taxClasses: emptyTableReport(),
    taxGroups: emptyTableReport(),
    taxCodes: emptyTableReport(),
  }

  for (const orgId of organizationIds) {
    // One transaction per organisation across all three tables, so a
    // failure names one organisation and the rest of the run is unaffected.
    const outcome = await db.transaction(async (tx) => {
      const tables: Record<TableKey, TableReport> = {
        taxClasses: emptyTableReport(),
        taxGroups: emptyTableReport(),
        taxCodes: emptyTableReport(),
      }
      for (const table of TABLES) {
        const rows = await table.rows(tx as DB, orgId, input.dryRun)
        const tableReport = tables[table.key]
        tableReport.considered = rows.length
        for (const row of rows) {
          switch (classify(row)) {
            case "already-has-arabic":
              tableReport.skippedAlreadyHasArabic += 1
              break
            case "translations-populated":
              tableReport.skippedTranslationsPopulated += 1
              break
            case "no-arabic-name":
              tableReport.skippedNoArabicName += 1
              break
            case "eligible": {
              tableReport.eligibleIds.push(row.id)
              if (input.dryRun) break
              // Empty-map guard repeated in the UPDATE: a concurrent write
              // to the map wins over this run.
              if (await table.fill(tx as DB, orgId, row)) tableReport.filledIds.push(row.id)
              break
            }
          }
        }
      }

      const filledCount =
        tables.taxClasses.filledIds.length +
        tables.taxGroups.filledIds.length +
        tables.taxCodes.filledIds.length
      if (!input.dryRun && filledCount > 0) {
        await writePlatformAudit(tx, {
          adminId: admin.id,
          action: PLATFORM_AUDIT_ACTIONS.TAX_NAME_TRANSLATIONS_BACKFILLED,
          resource: Resource,
          resourceId: orgId,
          after: {
            organizationId: orgId,
            filledTaxClassIds: tables.taxClasses.filledIds,
            filledTaxGroupIds: tables.taxGroups.filledIds,
            filledTaxCodeIds: tables.taxCodes.filledIds,
            source: "tax-name-translations-backfill",
          },
          ipAddress: ctx.ipAddress,
        })
      }
      return tables
    })

    for (const table of TABLES) {
      const from = outcome[table.key]
      const into = report[table.key]
      into.considered += from.considered
      into.eligibleIds.push(...from.eligibleIds)
      into.filledIds.push(...from.filledIds)
      into.skippedAlreadyHasArabic += from.skippedAlreadyHasArabic
      into.skippedTranslationsPopulated += from.skippedTranslationsPopulated
      into.skippedNoArabicName += from.skippedNoArabicName
      report.considered += from.considered
      report.eligibleCount += from.eligibleIds.length
      report.filledCount += from.filledIds.length
      report.skippedAlreadyHasArabic += from.skippedAlreadyHasArabic
      report.skippedTranslationsPopulated += from.skippedTranslationsPopulated
      report.skippedNoArabicName += from.skippedNoArabicName
    }
  }

  return ok({ data: report })
}
