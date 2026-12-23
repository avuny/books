import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { and, eq, inArray } from "@avuny/db"
import {
  currencies,
  organizations,
  platformAdmins,
  platformAuditEvents,
  taxClasses,
  taxCodes,
  taxGroups,
  timezones,
  type PlatformAdmin,
} from "@avuny/db"
import { PLATFORM_AUDIT_ACTIONS } from "@avuny/contracts/platform-admin"
import { db } from "../../db.js"
import { backfillTaxNameTranslations } from "./tax-name-translations-backfill.service.js"

/**
 * Issue #2075: empty tax `name_translations` maps filled from the legacy
 * `name_ar`, and nothing else, across classes, groups and codes.
 *
 * A candidate is exactly a row with an empty map and a non-empty `name_ar`.
 * Rows already carrying `ar`, rows whose map is populated without `ar`, and
 * rows with a blank `name_ar` are reported, never written. Status and
 * `is_active` do not exclude a row.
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
/** Eligible row id per table in org A, then org B. */
const eligibleA: Record<string, string> = {}
const eligibleB: Record<string, string> = {}
const skippedA: Record<string, string> = {}

const mine = () => [orgA, orgB]
const TABLES = [
  ["taxClasses", taxClasses],
  ["taxGroups", taxGroups],
  ["taxCodes", taxCodes],
] as const

const translationsOf = async (
  table: (typeof TABLES)[number][1],
  id: string
) => {
  const [row] = await db
    .select({ nameTranslations: table.nameTranslations })
    .from(table)
    .where(eq(table.id, id))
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
          PLATFORM_AUDIT_ACTIONS.TAX_NAME_TRANSLATIONS_BACKFILLED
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
        code: `taxbf${s}${tag}`,
        name: `Tax backfill ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      }))
    )
    .returning()
  orgA = orgs[0]!.id
  orgB = orgs[1]!.id

  // Per table in org A: eligible, already-ar, populated-no-ar, blank.
  // Org B: one eligible per table, inactive where the table has a status,
  // proving status does not exclude a row.
  const classRows = await db
    .insert(taxClasses)
    .values([
      { orgId: orgA, kind: "ITEM", code: `EL-${tag}`, nameEn: "Standard", nameAr: "قياسي", nameTranslations: {} },
      { orgId: orgA, kind: "ITEM", code: `AR-${tag}`, nameEn: "Reduced", nameAr: "مخفض", nameTranslations: { ar: "مخفض آخر" } },
      { orgId: orgA, kind: "ITEM", code: `FR-${tag}`, nameEn: "Exempt", nameAr: "معفى", nameTranslations: { fr: "Exonéré" } },
      { orgId: orgA, kind: "ITEM", code: `BL-${tag}`, nameEn: "Blank", nameAr: " ", nameTranslations: {} },
      { orgId: orgB, kind: "ITEM", code: `ELB-${tag}`, nameEn: "Support", nameAr: "الدعم", nameTranslations: {}, isActive: false },
    ])
    .returning()
  eligibleA.taxClasses = classRows[0]!.id
  skippedA.classAlready = classRows[1]!.id
  skippedA.classPopulated = classRows[2]!.id
  skippedA.classBlank = classRows[3]!.id
  eligibleB.taxClasses = classRows[4]!.id

  const groupRows = await db
    .insert(taxGroups)
    .values([
      { orgId: orgA, code: `EL-${tag}`, nameEn: "Group", nameAr: "مجموعة", nameTranslations: {} },
      { orgId: orgA, code: `AR-${tag}`, nameEn: "Group two", nameAr: "مجموعة ثانية", nameTranslations: { ar: "أخرى" } },
      { orgId: orgA, code: `FR-${tag}`, nameEn: "Group three", nameAr: "مجموعة ثالثة", nameTranslations: { fr: "Groupe" } },
      { orgId: orgA, code: `BL-${tag}`, nameEn: "Blank group", nameAr: " ", nameTranslations: {} },
      { orgId: orgB, code: `ELB-${tag}`, nameEn: "Support group", nameAr: "مجموعة الدعم", nameTranslations: {}, status: "INACTIVE" },
    ])
    .returning()
  eligibleA.taxGroups = groupRows[0]!.id
  eligibleB.taxGroups = groupRows[4]!.id

  const codeBase = { kind: "OTHER", direction: "SALES", behavior: "ADDED" }
  const codeRows = await db
    .insert(taxCodes)
    .values([
      { orgId: orgA, code: `EL-${tag}`, nameEn: "Code", nameAr: "رمز", nameTranslations: {}, ...codeBase },
      { orgId: orgA, code: `AR-${tag}`, nameEn: "Code two", nameAr: "رمز ثان", nameTranslations: { ar: "آخر" }, ...codeBase },
      { orgId: orgA, code: `FR-${tag}`, nameEn: "Code three", nameAr: "رمز ثالث", nameTranslations: { fr: "Code" }, ...codeBase },
      { orgId: orgA, code: `BL-${tag}`, nameEn: "Blank code", nameAr: " ", nameTranslations: {}, ...codeBase },
      { orgId: orgB, code: `ELB-${tag}`, nameEn: "Support code", nameAr: "رمز الدعم", nameTranslations: {}, status: "INACTIVE", ...codeBase },
    ])
    .returning()
  eligibleA.taxCodes = codeRows[0]!.id
  eligibleB.taxCodes = codeRows[4]!.id

  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: `tax-backfill-${tag}@avuny.dev`,
      name: "Tax Backfill Admin",
      passwordHash: "x",
      status: "invited",
    })
    .returning()
  admin = a!
})

afterAll(async () => {
  // The audit table is append-only by trigger, so this file leaves its audit
  // rows behind on purpose, scoped to this file's own organisations.
  await db.delete(taxClasses).where(inArray(taxClasses.orgId, mine()))
  await db.delete(taxGroups).where(inArray(taxGroups.orgId, mine()))
  await db.delete(taxCodes).where(inArray(taxCodes.orgId, mine()))
  await db.delete(organizations).where(inArray(organizations.id, mine()))
})

describe("backfilling tax name_translations from name_ar (#2075)", () => {
  it("limits itself to the organisations a pilot run names", async () => {
    const scoped = await backfillTaxNameTranslations(
      db,
      admin,
      { dryRun: true, organizationIds: [orgB] },
      ctx
    )
    expect(scoped.success).toBe(true)
    if (!scoped.success) return
    expect(scoped.data.considered).toBe(3)
    expect(scoped.data.eligibleCount).toBe(3)
    expect(scoped.data.taxClasses.eligibleIds).toEqual([eligibleB.taxClasses])
    expect(scoped.data.taxGroups.eligibleIds).toEqual([eligibleB.taxGroups])
    expect(scoped.data.taxCodes.eligibleIds).toEqual([eligibleB.taxCodes])
    expect(scoped.data.filledCount).toBe(0)
  })

  it("reports candidates, eligible and skipped with reasons on a dry run, and writes nothing", async () => {
    const result = await backfillTaxNameTranslations(
      db,
      admin,
      { dryRun: true, organizationIds: mine() },
      ctx
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    const report = result.data
    expect(report.considered).toBe(15)
    expect(report.eligibleCount).toBe(6)
    expect(report.filledCount).toBe(0)
    expect(report.skippedAlreadyHasArabic).toBe(3)
    expect(report.skippedTranslationsPopulated).toBe(3)
    expect(report.skippedNoArabicName).toBe(3)
    for (const [key] of TABLES) {
      expect(report[key].considered).toBe(5)
      expect(report[key].skippedAlreadyHasArabic).toBe(1)
      expect(report[key].skippedTranslationsPopulated).toBe(1)
      expect(report[key].skippedNoArabicName).toBe(1)
    }
    expect(await translationsOf(taxClasses, eligibleA.taxClasses!)).toEqual({})
    expect(await translationsOf(taxCodes, eligibleB.taxCodes!)).toEqual({})
    expect(await auditRows()).toHaveLength(0)
  })

  it("fills only candidate rows on apply, and audits one row per organisation", async () => {
    const result = await backfillTaxNameTranslations(
      db,
      admin,
      { dryRun: false, organizationIds: mine() },
      ctx
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.filledCount).toBe(6)
    expect(await translationsOf(taxClasses, eligibleA.taxClasses!)).toEqual({ ar: "قياسي" })
    expect(await translationsOf(taxGroups, eligibleA.taxGroups!)).toEqual({ ar: "مجموعة" })
    expect(await translationsOf(taxCodes, eligibleA.taxCodes!)).toEqual({ ar: "رمز" })
    expect(await translationsOf(taxClasses, eligibleB.taxClasses!)).toEqual({ ar: "الدعم" })
    // Skipped rows are untouched, including the populated-without-ar map.
    expect(await translationsOf(taxClasses, skippedA.classAlready!)).toEqual({ ar: "مخفض آخر" })
    expect(await translationsOf(taxClasses, skippedA.classPopulated!)).toEqual({ fr: "Exonéré" })
    expect(await translationsOf(taxClasses, skippedA.classBlank!)).toEqual({})

    const audits = await auditRows()
    expect(audits).toHaveLength(2)
    const byOrg = new Map(audits.map((row) => [row.resourceId, row]))
    expect(byOrg.get(orgA)!.after).toMatchObject({
      organizationId: orgA,
      source: "tax-name-translations-backfill",
      filledTaxClassIds: [eligibleA.taxClasses],
      filledTaxGroupIds: [eligibleA.taxGroups],
      filledTaxCodeIds: [eligibleA.taxCodes],
    })
    expect(byOrg.get(orgB)!.after).toMatchObject({
      organizationId: orgB,
      filledTaxClassIds: [eligibleB.taxClasses],
      filledTaxGroupIds: [eligibleB.taxGroups],
      filledTaxCodeIds: [eligibleB.taxCodes],
    })
  })

  it("changes nothing when it runs again", async () => {
    const again = await backfillTaxNameTranslations(
      db,
      admin,
      { dryRun: false, organizationIds: mine() },
      ctx
    )
    expect(again.success).toBe(true)
    if (!again.success) return
    expect(again.data.considered).toBe(15)
    expect(again.data.eligibleCount).toBe(0)
    expect(again.data.filledCount).toBe(0)
    // The six filled rows now report as already carrying Arabic, alongside
    // the three that always did; the other skips are still reported.
    expect(again.data.skippedAlreadyHasArabic).toBe(9)
    expect(again.data.skippedTranslationsPopulated).toBe(3)
    expect(again.data.skippedNoArabicName).toBe(3)
    expect(await translationsOf(taxClasses, eligibleA.taxClasses!)).toEqual({ ar: "قياسي" })
    expect(await auditRows()).toHaveLength(2)
  })
})
