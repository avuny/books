import { loadTestEnv, assertSafeTestDatabase } from "./env.js"

/**
 * Test process only, never mounted as an HTTP endpoint (#1075). Uses the same test DB guard as the
 * dashboard fixture: the capture harness creates its organization through the tenant API, which
 * has no way to assign a business application, so the assignment is written here.
 */
loadTestEnv()
assertSafeTestDatabase(process.env.DATABASE_URL ?? "")
const orgId = process.argv[2]
if (!orgId || !/^[0-9a-f-]{36}$/i.test(orgId))
  throw new Error("Expected organization UUID")

const { db } = await import("../db.js")
const {
  businessApplicationModes,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModes,
  businessApplicationVersionModules,
  businessApplicationVersionSections,
  businessApplicationVersions,
  businessApplications,
  organizationBusinessApplications,
  organizationEntitlementOverrides,
  organizationModules,
} = await import("@avuny/db")
const { recomputeEntitlements } = await import("@avuny/entitlements")

/** The catalog modules the mode shows as destination cards. */
const MODULE_KEYS = ["general.items", "general.units"] as const
const label = "General Business"
// A real application carries both labels; using the English string for both would put an English
// mode name in the Arabic capture and read as an i18n defect that is not there.
const labelAr = "أعمال عامة"
const stamp = Date.now().toString(36)

// The destinations are only resolved for modules the organization is entitled to, so enable them
// first, the same way the dashboard fixture does.
for (const key of ["module.inventory", "module.sales"] as const) {
  await db
    .insert(organizationEntitlementOverrides)
    .values({ orgId, key, kind: "module", value: true, reason: "workspace e2e fixture" })
    .onConflictDoNothing()
  await db
    .insert(organizationModules)
    .values({ orgId, moduleKey: key, enabled: true })
    .onConflictDoNothing()
}
await recomputeEntitlements(db, orgId, { cause: "workspace_e2e" })

const [application] = await db
  .insert(businessApplications)
  .values({
    key: `capture-${stamp}`,
    labelEn: label,
    labelAr,
    descriptionEn: "Capture fixture: one published mode with the catalog destinations.",
    descriptionAr: "بيانات الالتقاط: وضع منشور واحد مع وجهات الكتالوج.",
    icon: "box",
  })
  .returning()
if (!application) throw new Error("Could not create the capture application")

const [version] = await db
  .insert(businessApplicationVersions)
  .values({
    applicationId: application.id,
    status: "published",
    versionNumber: 1,
    publishedAt: new Date(),
  })
  .returning()
if (!version) throw new Error("Could not create the capture version")

await db
  .insert(businessApplicationVersionModules)
  .values(MODULE_KEYS.map((moduleKey) => ({ versionId: version.id, moduleKey })))

const [mode] = await db
  .insert(businessApplicationModes)
  .values({ applicationId: application.id, key: `mode-${stamp}` })
  .returning()
if (!mode) throw new Error("Could not create the capture mode")

const [versionMode] = await db
  .insert(businessApplicationVersionModes)
  .values({
    versionId: version.id,
    modeId: mode.id,
    labelEn: label,
    labelAr,
    icon: "box",
    sortOrder: 0,
    isDefault: true,
  })
  .returning()
if (!versionMode) throw new Error("Could not create the capture version mode")

const [section] = await db
  .insert(businessApplicationVersionSections)
  .values({
    versionModeId: versionMode.id,
    key: `section-${stamp}`,
    labelEn: "Catalog",
    labelAr: "الكتالوج",
    icon: "box",
    sortOrder: 0,
  })
  .returning()
if (!section) throw new Error("Could not create the capture section")

await db.insert(businessApplicationVersionModuleAssignments).values(
  MODULE_KEYS.map((moduleKey, index) => ({
    versionSectionId: section.id,
    moduleKey,
    sortOrder: index,
  }))
)

await db.insert(organizationBusinessApplications).values({
  organizationId: orgId,
  applicationId: application.id,
  pinnedVersionId: version.id,
  isPrimary: true,
  status: "active",
})
