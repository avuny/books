import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { and, eq, inArray } from "@avuny/db"
import {
  currencies,
  hrDepartments,
  organizations,
  platformAdmins,
  platformAuditEvents,
  timezones,
  type PlatformAdmin,
} from "@avuny/db"
import { PLATFORM_AUDIT_ACTIONS } from "@avuny/contracts/platform-admin"
import { db } from "../../db.js"
import { backfillHrDepartmentNameTranslations } from "./hr-department-name-translations-backfill.service.js"

/**
 * Issue #2063: an empty `hr_departments.name_translations` map filled from
 * the legacy `name_ar`, and nothing else.
 *
 * A candidate is exactly a non-deleted row with an empty map and a non-empty
 * `name_ar`. Rows already carrying `ar`, rows whose map is populated without
 * `ar`, rows with a blank `name_ar`, and soft-deleted rows are reported or
 * excluded, never written.
 *
 * Every call is scoped to this file's own organisations. Nothing here is a
 * real-environment run: the entry point still needs the owner's go for that
 * named run.
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const tag = Date.now().toString(36)

let admin: PlatformAdmin
let orgA = ""
let orgB = ""
/** Empty map, Arabic name present: the case it fills (two in org A). */
let eligibleA1 = ""
let eligibleA2 = ""
/** Empty map in a second organisation: proves the per-organisation split. */
let eligibleB = ""
/** Already carries `ar`: never overwritten. */
let alreadyArabic = ""
/** Populated map without `ar`: reported, not merged into. */
let populatedNoArabic = ""
/** Empty map, blank `name_ar`: nothing to fill from. */
let blankArabic = ""
/** Soft-deleted candidate shape: excluded from the run entirely. */
let deletedCandidate = ""

const mine = () => [orgA, orgB]

const translationsOf = async (id: string) => {
  const [row] = await db
    .select({ nameTranslations: hrDepartments.nameTranslations })
    .from(hrDepartments)
    .where(eq(hrDepartments.id, id))
  return row?.nameTranslations
}

const auditRows = async () =>
  db
    .select()
    .from(platformAuditEvents)
    .where(
      and(
        eq(
          platformAuditEvents.action,
          PLATFORM_AUDIT_ACTIONS.HR_DEPARTMENT_NAME_TRANSLATIONS_BACKFILLED
        ),
        inArray(platformAuditEvents.resourceId, mine())
      )
    )

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()

  const orgs = await db
    .insert(organizations)
    .values(
      ["a", "b"].map((s) => ({
        code: `hrbf${s}${tag}`,
        name: `HR backfill ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      }))
    )
    .returning()
  orgA = orgs[0]!.id
  orgB = orgs[1]!.id

  const departments = await db
    .insert(hrDepartments)
    .values([
      {
        orgId: orgA,
        code: `EL1-${tag}`,
        nameEn: "Operations",
        nameAr: "العمليات",
        nameTranslations: {},
      },
      {
        orgId: orgA,
        code: `EL2-${tag}`,
        nameEn: "Finance",
        nameAr: "المالية",
        nameTranslations: {},
      },
      {
        orgId: orgB,
        code: `ELB-${tag}`,
        nameEn: "Support",
        nameAr: "الدعم",
        nameTranslations: {},
      },
      {
        orgId: orgA,
        code: `AR-${tag}`,
        nameEn: "People",
        nameAr: "الأفراد",
        nameTranslations: { ar: "الموارد البشرية" },
      },
      {
        orgId: orgA,
        code: `FR-${tag}`,
        nameEn: "Legal",
        nameAr: "القانونية",
        nameTranslations: { fr: "Juridique" },
      },
      {
        orgId: orgA,
        code: `BL-${tag}`,
        nameEn: "Blank",
        nameAr: " ",
        nameTranslations: {},
      },
      {
        orgId: orgA,
        code: `DEL-${tag}`,
        nameEn: "Deleted",
        nameAr: "المحذوفة",
        nameTranslations: {},
        deletedAt: new Date(),
      },
    ])
    .returning()
  eligibleA1 = departments[0]!.id
  eligibleA2 = departments[1]!.id
  eligibleB = departments[2]!.id
  alreadyArabic = departments[3]!.id
  populatedNoArabic = departments[4]!.id
  blankArabic = departments[5]!.id
  deletedCandidate = departments[6]!.id

  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: `hr-backfill-${tag}@avuny.dev`,
      name: "HR Backfill Admin",
      passwordHash: "x",
      status: "invited",
    })
    .returning()
  admin = a!
})

afterAll(async () => {
  // The audit table is append-only by trigger, so this file leaves its audit
  // rows behind on purpose. They are scoped to this file's own organisations,
  // and the assertions above count rows for those organisations only.
  await db.delete(hrDepartments).where(inArray(hrDepartments.orgId, mine()))
  await db.delete(organizations).where(inArray(organizations.id, mine()))
})

describe("backfilling HR department name_translations from name_ar (#2063)", () => {
  it("limits itself to the organisations a pilot run names", async () => {
    const scoped = await backfillHrDepartmentNameTranslations(
      db,
      admin,
      { dryRun: true, organizationIds: [orgB] },
      ctx
    )
    expect(scoped.success).toBe(true)
    if (!scoped.success) return
    expect(scoped.data.considered).toBe(1)
    expect(scoped.data.eligibleDepartmentIds).toEqual([eligibleB])
    expect(scoped.data.filledDepartmentIds).toEqual([])
  })

  it("reports candidates, eligible and skipped with reasons on a dry run, and writes nothing", async () => {
    const result = await backfillHrDepartmentNameTranslations(
      db,
      admin,
      { dryRun: true, organizationIds: mine() },
      ctx
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    const report = result.data
    // The soft-deleted row is not considered at all.
    expect(report.considered).toBe(6)
    expect([...report.eligibleDepartmentIds].sort()).toEqual(
      [eligibleA1, eligibleA2, eligibleB].sort()
    )
    expect(report.filledDepartmentIds).toEqual([])
    expect(report.skippedAlreadyHasArabic).toBe(1)
    expect(report.skippedTranslationsPopulated).toBe(1)
    expect(report.skippedNoArabicName).toBe(1)
    // Nothing written: candidates still empty, and no audit row exists.
    expect(await translationsOf(eligibleA1)).toEqual({})
    expect(await translationsOf(eligibleB)).toEqual({})
    expect(await auditRows()).toHaveLength(0)
  })

  it("fills only candidate rows on apply, and audits one row per organisation", async () => {
    const result = await backfillHrDepartmentNameTranslations(
      db,
      admin,
      { dryRun: false, organizationIds: mine() },
      ctx
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    expect([...result.data.filledDepartmentIds].sort()).toEqual(
      [eligibleA1, eligibleA2, eligibleB].sort()
    )
    expect(await translationsOf(eligibleA1)).toEqual({ ar: "العمليات" })
    expect(await translationsOf(eligibleA2)).toEqual({ ar: "المالية" })
    expect(await translationsOf(eligibleB)).toEqual({ ar: "الدعم" })
    // Skipped rows are untouched, including the populated-without-ar map.
    expect(await translationsOf(alreadyArabic)).toEqual({
      ar: "الموارد البشرية",
    })
    expect(await translationsOf(populatedNoArabic)).toEqual({
      fr: "Juridique",
    })
    expect(await translationsOf(blankArabic)).toEqual({})
    expect(await translationsOf(deletedCandidate)).toEqual({})

    const audits = await auditRows()
    expect(audits).toHaveLength(2)
    const byOrg = new Map(audits.map((row) => [row.resourceId, row]))
    expect(byOrg.get(orgA)!.after).toMatchObject({
      organizationId: orgA,
      source: "hr-department-name-translations-backfill",
    })
    expect(
      [
        ...((byOrg.get(orgA)!.after as { filledDepartmentIds: string[] })
          .filledDepartmentIds ?? []),
      ].sort()
    ).toEqual([eligibleA1, eligibleA2].sort())
    expect(
      (byOrg.get(orgB)!.after as { filledDepartmentIds: string[] })
        .filledDepartmentIds
    ).toEqual([eligibleB])
  })

  it("changes nothing when it runs again", async () => {
    const again = await backfillHrDepartmentNameTranslations(
      db,
      admin,
      { dryRun: false, organizationIds: mine() },
      ctx
    )
    expect(again.success).toBe(true)
    if (!again.success) return
    expect(again.data.considered).toBe(6)
    expect(again.data.eligibleDepartmentIds).toEqual([])
    expect(again.data.filledDepartmentIds).toEqual([])
    // The three filled rows now report as already carrying Arabic, alongside
    // the row that always did; the other skips are still reported.
    expect(again.data.skippedAlreadyHasArabic).toBe(4)
    expect(again.data.skippedTranslationsPopulated).toBe(1)
    expect(again.data.skippedNoArabicName).toBe(1)
    expect(await translationsOf(eligibleA1)).toEqual({ ar: "العمليات" })
    // No new audit rows for a no-op run.
    expect(await auditRows()).toHaveLength(2)
  })
})
