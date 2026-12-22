import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { and, eq, inArray } from "@avuny/db"
import {
  appTypes,
  businessApplications,
  businessApplicationVersions,
  currencies,
  organizationBusinessApplications,
  organizations,
  platformAdmins,
  platformAuditEvents,
  timezones,
  type PlatformAdmin,
} from "@avuny/db"
import { PLATFORM_AUDIT_ACTIONS } from "@avuny/contracts/platform-admin"
import { db } from "../../db.js"
import { fillOrganizationTypes } from "./organization-type-fill.service.js"

/**
 * Issue #2022: a null `organizations.app_type_id` filled from the application the organisation
 * already holds, and nothing else.
 *
 * The applications here are inserted directly rather than composed through the editor: this
 * service reads one column off them (`app_type_id`) and never touches a version, a mode or a
 * snapshot, so building a composition would test the editor rather than the fill.
 *
 * Every call is scoped to this file's own organisations. Nothing here is a production run: the
 * entry point still needs the owner's go (BA-OPEN-4).
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const tag = Date.now().toString(36)

let admin: PlatformAdmin
let typeA = ""
let typeB = ""
let appTyped = ""
let appTypedOther = ""
let appUntyped = ""
let vTyped = ""
let vTypedOther = ""
let vUntyped = ""

/** Null type, one active assignment whose application carries a type: the one case it fills. */
let fillable = ""
/** Already classified by an admin: never touched, never reported eligible. */
let classified = ""
/** Null type, assigned application itself unclassified: nothing to adopt. */
let untypedApp = ""
/** Null type, no assignment at all: the assignment backfill's business, not this one's. */
let noAssignment = ""
/** Null type, two active assignments carrying different types: ambiguous, reported only. */
let ambiguous = ""
/** Null type, the only assignment removed: it holds nothing active. */
let removedOnly = ""
const mine = () => [
  fillable,
  classified,
  untypedApp,
  noAssignment,
  ambiguous,
  removedOnly,
]

const typeOf = async (orgId: string) => {
  const [row] = await db
    .select({ appTypeId: organizations.appTypeId })
    .from(organizations)
    .where(eq(organizations.id, orgId))
  return row?.appTypeId ?? null
}

const assign = async (
  organizationId: string,
  applicationId: string,
  pinnedVersionId: string,
  extra: { isPrimary?: boolean; status?: "active" | "removed" } = {}
) =>
  db.insert(organizationBusinessApplications).values({
    organizationId,
    applicationId,
    pinnedVersionId,
    status: extra.status ?? "active",
    isPrimary: extra.isPrimary ?? true,
    source: "admin",
  })

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()

  const types = await db
    .insert(appTypes)
    .values([
      { key: `erp-${tag}`, nameEn: "ERP", nameAr: "تخطيط" },
      { key: `dental-${tag}`, nameEn: "Dental", nameAr: "أسنان" },
    ])
    .returning()
  typeA = types[0]!.id
  typeB = types[1]!.id

  const apps = await db
    .insert(businessApplications)
    .values([
      {
        key: `fill-typed-${tag}`,
        labelEn: "Typed",
        labelAr: "مصنف",
        descriptionEn: "An application with a type",
        descriptionAr: "تطبيق له نوع",
        icon: "app-ledger",
        appTypeId: typeA,
      },
      {
        key: `fill-other-${tag}`,
        labelEn: "Typed other",
        labelAr: "مصنف آخر",
        descriptionEn: "An application with another type",
        descriptionAr: "تطبيق له نوع آخر",
        icon: "app-ledger",
        appTypeId: typeB,
      },
      {
        key: `fill-untyped-${tag}`,
        labelEn: "Untyped",
        labelAr: "غير مصنف",
        descriptionEn: "An application nobody has classified",
        descriptionAr: "تطبيق غير مصنف",
        icon: "app-ledger",
        appTypeId: null,
      },
    ])
    .returning()
  appTyped = apps[0]!.id
  appTypedOther = apps[1]!.id
  appUntyped = apps[2]!.id

  const versions = await db
    .insert(businessApplicationVersions)
    .values([
      {
        applicationId: appTyped,
        status: "published" as const,
        versionNumber: 1,
        publishedAt: new Date(),
      },
      {
        applicationId: appTypedOther,
        status: "published" as const,
        versionNumber: 1,
        publishedAt: new Date(),
      },
      {
        applicationId: appUntyped,
        status: "published" as const,
        versionNumber: 1,
        publishedAt: new Date(),
      },
    ])
    .returning()
  vTyped = versions[0]!.id
  vTypedOther = versions[1]!.id
  vUntyped = versions[2]!.id

  const orgs = await db
    .insert(organizations)
    .values(
      ["fill", "class", "untyped", "none", "ambig", "removed"].map((s) => ({
        code: `tfill${s}${tag}`,
        name: `Type fill ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
        // `classified` is the only one that arrives already typed.
        appTypeId: s === "class" ? typeB : null,
      }))
    )
    .returning()
  fillable = orgs[0]!.id
  classified = orgs[1]!.id
  untypedApp = orgs[2]!.id
  noAssignment = orgs[3]!.id
  ambiguous = orgs[4]!.id
  removedOnly = orgs[5]!.id

  await assign(fillable, appTyped, vTyped)
  await assign(classified, appTyped, vTyped)
  await assign(untypedApp, appUntyped, vUntyped)
  await assign(ambiguous, appTyped, vTyped)
  await assign(ambiguous, appTypedOther, vTypedOther, { isPrimary: false })
  // `ck_org_business_applications_primary_active`: a removed row is never primary, which is the
  // point - the organisation holds nothing active.
  await assign(removedOnly, appTyped, vTyped, {
    status: "removed",
    isPrimary: false,
  })

  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: `type-fill-${tag}@avuny.dev`,
      name: "Type Fill Admin",
      passwordHash: "x",
      status: "invited",
    })
    .returning()
  admin = a!
})

afterAll(async () => {
  // The audit table is append-only by trigger ("platform_audit_events is append-only: DELETE is
  // not allowed"), so this file leaves its audit rows behind on purpose. They are scoped to this
  // file's own admin and organisation, and the assertion above counts rows for one organisation.
  await db
    .delete(organizationBusinessApplications)
    .where(inArray(organizationBusinessApplications.organizationId, mine()))
  await db.delete(organizations).where(inArray(organizations.id, mine()))
  await db
    .delete(businessApplicationVersions)
    .where(
      inArray(businessApplicationVersions.id, [vTyped, vTypedOther, vUntyped])
    )
  await db
    .delete(businessApplications)
    .where(inArray(businessApplications.id, [appTyped, appTypedOther, appUntyped]))
  await db.delete(appTypes).where(inArray(appTypes.id, [typeA, typeB]))
})

describe("filling a null organization type from its assigned application (#2022)", () => {
  it("reports the same numbers on a dry run and writes nothing", async () => {
    const result = await fillOrganizationTypes(
      db,
      admin,
      { dryRun: true, organizationIds: mine() },
      ctx
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    const report = result.data
    expect(report.eligibleOrganizationIds).toEqual([fillable])
    expect(report.filled).toBe(0)
    expect(report.skippedApplicationUntyped).toBe(1)
    expect(report.skippedNoAssignment).toBe(2)
    expect(report.skippedAmbiguous).toBe(1)
    // Nothing written: the fillable organisation is still null.
    expect(await typeOf(fillable)).toBeNull()
  })

  it("fills the null from the assigned application's type, and audits it", async () => {
    const result = await fillOrganizationTypes(
      db,
      admin,
      { dryRun: false, organizationIds: mine() },
      ctx
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.filled).toBe(1)
    expect(await typeOf(fillable)).toBe(typeA)

    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(
        and(
          eq(
            platformAuditEvents.action,
            PLATFORM_AUDIT_ACTIONS.ORG_APP_TYPE_FILLED
          ),
          eq(platformAuditEvents.resourceId, fillable)
        )
      )
    expect(audits).toHaveLength(1)
    expect(audits[0]!.after).toMatchObject({
      appTypeId: typeA,
      applicationId: appTyped,
      source: "type-fill",
    })
  })

  it("never overwrites a classification an admin made", async () => {
    expect(await typeOf(classified)).toBe(typeB)
  })

  it("leaves a null alone when the assigned application is unclassified too", async () => {
    expect(await typeOf(untypedApp)).toBeNull()
  })

  it("does not guess when the assignments carry more than one type", async () => {
    expect(await typeOf(ambiguous)).toBeNull()
  })

  it("treats a removed assignment as no application held", async () => {
    expect(await typeOf(removedOnly)).toBeNull()
  })

  it("changes nothing when it runs again", async () => {
    const again = await fillOrganizationTypes(
      db,
      admin,
      { dryRun: false, organizationIds: mine() },
      ctx
    )
    expect(again.success).toBe(true)
    if (!again.success) return
    expect(again.data.eligibleOrganizationIds).toEqual([])
    expect(again.data.filled).toBe(0)
    // The ambiguous and untyped rows are still reported, not silently dropped.
    expect(again.data.skippedAmbiguous).toBe(1)
    expect(again.data.skippedApplicationUntyped).toBe(1)
  })

  it("limits itself to the organisations a pilot run names", async () => {
    const scoped = await fillOrganizationTypes(
      db,
      admin,
      { dryRun: true, organizationIds: [untypedApp] },
      ctx
    )
    expect(scoped.success).toBe(true)
    if (!scoped.success) return
    expect(scoped.data.eligibleOrganizationIds).toEqual([])
    expect(scoped.data.skippedApplicationUntyped).toBe(1)
    expect(scoped.data.skippedNoAssignment).toBe(0)
    expect(scoped.data.skippedAmbiguous).toBe(0)
  })
})
