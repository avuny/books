import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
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
import {
  createAppType,
  listAppTypes,
  setOrganizationAppType,
  updateAppType,
} from "./platform-app-type.service.js"
import {
  cloneApplication,
  createApplication,
  updateApplication,
} from "../platform-business-application/platform-business-application.service.js"

/**
 * Issue #1772 slice 2b-1: app types as data on the platform API. Create, name
 * in both languages, deactivate and list (empty type shows as empty, not an
 * error); an application carries a type; an organisation's type setter works
 * for an unassigned organisation and is refused loudly for one that already
 * carries an application (both directions, owner's 18 Dec 2026 ruling).
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const tag = Date.now().toString(36)
let admin: PlatformAdmin
let orgFree = ""
let orgAssigned = ""
const typeIds: string[] = []
const appIds: string[] = []

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const orgs = await db
    .insert(organizations)
    .values(
      ["free", "assigned"].map((s) => ({
        code: `at${s}${tag}`,
        name: `App type ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      }))
    )
    .returning()
  orgFree = orgs[0]!.id
  orgAssigned = orgs[1]!.id
  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: `app-type-${tag}@avuny.dev`,
      name: "App Type Admin",
      passwordHash: "x",
    })
    .returning()
  admin = a!
})

afterAll(async () => {
  await db
    .delete(organizationBusinessApplications)
    .where(
      inArray(organizationBusinessApplications.organizationId, [
        orgFree,
        orgAssigned,
      ])
    )
  await db
    .delete(organizations)
    .where(inArray(organizations.id, [orgFree, orgAssigned]))
  if (appIds.length)
    await db
      .delete(businessApplications)
      .where(inArray(businessApplications.id, appIds))
  if (typeIds.length)
    await db.delete(appTypes).where(inArray(appTypes.id, typeIds))
})

describe("app types (#1772)", () => {
  it("creates, lists (empty shows as empty), renames and deactivates", async () => {
    const created = await createAppType(
      db,
      admin,
      { key: `gym-${tag}`, name: { en: "GYM", ar: "نادٍ رياضي" } },
      ctx
    )
    expect(created.success).toBe(true)
    if (!created.success) return
    typeIds.push(created.data.appType.id)
    expect(created.data.appType.applicationCount).toBe(0)
    expect(created.data.appType.isActive).toBe(true)

    const duplicate = await createAppType(
      db,
      admin,
      { key: `gym-${tag}`, name: { en: "Again", ar: "مرة أخرى" } },
      ctx
    )
    expect(!duplicate.success && duplicate.error).toBe("APP_TYPE_CODE_TAKEN")

    const listed = await listAppTypes(db)
    expect(listed.success).toBe(true)
    if (!listed.success) return
    const mine = listed.data.items.find((t) => t.id === created.data.appType.id)
    expect(mine?.applicationCount).toBe(0)
    expect(mine?.name).toEqual({ en: "GYM", ar: "نادٍ رياضي" })

    const updated = await updateAppType(
      db,
      admin,
      created.data.appType.id,
      { name: { en: "Gym", ar: "صالة رياضية" }, isActive: false },
      ctx
    )
    expect(updated.success).toBe(true)
    if (!updated.success) return
    expect(updated.data.appType.isActive).toBe(false)
    expect(updated.data.appType.name.en).toBe("Gym")
    // The key is the identity: renaming never touches it.
    expect(updated.data.appType.key).toBe(`gym-${tag}`)

    const missing = await updateAppType(
      db,
      admin,
      "11111111-1111-4111-8111-111111111111",
      { name: { en: "Nope", ar: "لا" }, isActive: true },
      ctx
    )
    expect(!missing.success && missing.error).toBe("APP_TYPE_NOT_FOUND")

    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(eq(platformAuditEvents.resourceId, created.data.appType.id))
    expect(audits.map((r) => r.action).sort()).toEqual(
      [
        PLATFORM_AUDIT_ACTIONS.APP_TYPE_CREATED,
        PLATFORM_AUDIT_ACTIONS.APP_TYPE_UPDATED,
      ].sort()
    )
  })

  it("an application carries a type, settable and clearable, inactive refused", async () => {
    const type = await createAppType(
      db,
      admin,
      { key: `erp-${tag}`, name: { en: "ERP", ar: "تخطيط" } },
      ctx
    )
    expect(type.success).toBe(true)
    if (!type.success) return
    typeIds.push(type.data.appType.id)

    const app = await createApplication(
      db,
      admin,
      {
        key: `at-app-${tag}`,
        label: { en: "Typed", ar: "مصنف" },
        description: { en: "Typed", ar: "مصنف" },
        icon: "app",
        appTypeId: type.data.appType.id,
      },
      ctx
    )
    expect(app.success).toBe(true)
    if (!app.success) return
    appIds.push(app.data.application.id)
    expect(app.data.application.appTypeId).toBe(type.data.appType.id)

    const listed = await listAppTypes(db)
    expect(listed.success).toBe(true)
    if (listed.success)
      expect(
        listed.data.items.find((t) => t.id === type.data.appType.id)
          ?.applicationCount
      ).toBe(1)

    const cleared = await updateApplication(
      db,
      admin,
      app.data.application.id,
      {
        label: { en: "Typed", ar: "مصنف" },
        description: { en: "Typed", ar: "مصنف" },
        icon: "app",
        appTypeId: null,
      },
      ctx
    )
    expect(cleared.success).toBe(true)
    if (cleared.success) expect(cleared.data.application.appTypeId).toBeNull()

    const unknown = await updateApplication(
      db,
      admin,
      app.data.application.id,
      {
        label: { en: "Typed", ar: "مصنف" },
        description: { en: "Typed", ar: "مصنف" },
        icon: "app",
        appTypeId: "11111111-1111-4111-8111-111111111111",
      },
      ctx
    )
    expect(!unknown.success && unknown.error).toBe("APP_TYPE_NOT_FOUND")
  })

  it("org type setter: allowed unassigned, refused once it carries an application", async () => {
    const type = await createAppType(
      db,
      admin,
      { key: `dental-${tag}`, name: { en: "Dental", ar: "عيادة أسنان" } },
      ctx
    )
    expect(type.success).toBe(true)
    if (!type.success) return
    typeIds.push(type.data.appType.id)

    // Direction one: no assignment yet, setting the type works.
    const set = await setOrganizationAppType(
      db,
      admin,
      orgFree,
      { appTypeId: type.data.appType.id },
      ctx
    )
    expect(set.success).toBe(true)
    if (set.success) expect(set.data.appTypeId).toBe(type.data.appType.id)
    const [orgRow] = await db
      .select({ appTypeId: organizations.appTypeId })
      .from(organizations)
      .where(eq(organizations.id, orgFree))
    expect(orgRow?.appTypeId).toBe(type.data.appType.id)

    // Clearing back to "not classified yet" also works while unassigned.
    const cleared = await setOrganizationAppType(
      db,
      admin,
      orgFree,
      { appTypeId: null },
      ctx
    )
    expect(cleared.success).toBe(true)

    // Direction two: an organisation carrying an application is refused.
    const [app] = await db
      .insert(businessApplications)
      .values({
        key: `at-assigned-${tag}`,
        labelEn: "Assigned",
        labelAr: "معين",
        descriptionEn: "Assigned",
        descriptionAr: "معين",
        icon: "app",
      })
      .returning()
    appIds.push(app!.id)
    const [version] = await db
      .insert(businessApplicationVersions)
      .values({
        applicationId: app!.id,
        status: "published",
        versionNumber: 1,
      })
      .returning()
    await db.insert(organizationBusinessApplications).values({
      organizationId: orgAssigned,
      applicationId: app!.id,
      pinnedVersionId: version!.id,
      status: "active",
      isPrimary: true,
      source: "admin",
      assignedBy: admin.id,
    })
    const refused = await setOrganizationAppType(
      db,
      admin,
      orgAssigned,
      { appTypeId: type.data.appType.id },
      ctx
    )
    expect(!refused.success && refused.error).toBe(
      "ORGANIZATION_TYPE_CHANGE_UNDEFINED"
    )
    const [stillNull] = await db
      .select({ appTypeId: organizations.appTypeId })
      .from(organizations)
      .where(eq(organizations.id, orgAssigned))
    expect(stillNull?.appTypeId).toBeNull()

    const unknownOrg = await setOrganizationAppType(
      db,
      admin,
      "11111111-1111-4111-8111-111111111111",
      { appTypeId: type.data.appType.id },
      ctx
    )
    expect(!unknownOrg.success && unknownOrg.error).toBe(
      "ORGANIZATION_NOT_FOUND"
    )

    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(eq(platformAuditEvents.resourceId, orgFree))
    expect(
      audits.filter((r) => r.action === PLATFORM_AUDIT_ACTIONS.ORG_APP_TYPE_SET)
    ).toHaveLength(2)
  })

  it("catalog dual-write (#2073): maps written, disagreement and disabled locale refused, clone copies description map", async () => {
    const type = await createAppType(
      db,
      admin,
      {
        key: `catalog-${tag}`,
        name: { en: "Catalog", ar: "كتالوج" },
        nameTranslations: { ar: "كتالوج" },
      },
      ctx
    )
    expect(type.success).toBe(true)
    if (!type.success) return
    typeIds.push(type.data.appType.id)
    expect(type.data.appType.nameTranslations).toEqual({ ar: "كتالوج" })

    const disagree = await updateAppType(
      db,
      admin,
      type.data.appType.id,
      {
        name: { en: "Catalog", ar: "كتالوج" },
        nameTranslations: { ar: "أخرى" },
        isActive: true,
      },
      ctx
    )
    expect(!disagree.success && disagree.error).toBe(
      "TRANSLATION_VALUE_INVALID"
    )

    const disabled = await updateAppType(
      db,
      admin,
      type.data.appType.id,
      {
        name: { en: "Catalog", ar: "كتالوج" },
        nameTranslations: { fr: "Catalogue" },
        isActive: true,
      },
      ctx
    )
    expect(!disabled.success && disabled.error).toBe(
      "TRANSLATION_LOCALE_UNSUPPORTED"
    )
    // Refusals wrote nothing: the stored map is preserved.
    const [row] = await db
      .select()
      .from(appTypes)
      .where(eq(appTypes.id, type.data.appType.id))
    expect(row?.nameTranslations).toEqual({ ar: "كتالوج" })
    expect(row?.nameAr).toBe("كتالوج")

    const app = await createApplication(
      db,
      admin,
      {
        key: `catalog-app-${tag}`,
        label: { en: "Catalog app", ar: "تطبيق" },
        description: { en: "Desc", ar: "وصف" },
        labelTranslations: { ar: "تطبيق" },
        descriptionTranslations: { ar: "وصف" },
        icon: "app",
      },
      ctx
    )
    expect(app.success).toBe(true)
    if (!app.success) return
    appIds.push(app.data.application.id)
    expect(app.data.application.labelTranslations).toEqual({ ar: "تطبيق" })
    expect(app.data.application.descriptionTranslations).toEqual({
      ar: "وصف",
    })

    const clone = await cloneApplication(
      db,
      admin,
      app.data.application.id,
      {
        key: `catalog-clone-${tag}`,
        label: { en: "Clone", ar: "نسخة" },
        labelTranslations: { ar: "نسخة" },
      },
      ctx
    )
    expect(clone.success).toBe(true)
    if (!clone.success) return
    appIds.push(clone.data.application.id)
    expect(clone.data.application.labelTranslations).toEqual({ ar: "نسخة" })
    expect(clone.data.application.descriptionTranslations).toEqual({
      ar: "وصف",
    })
  })
})
