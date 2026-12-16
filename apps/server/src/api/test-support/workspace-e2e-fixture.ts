import { loadTestEnv, assertSafeTestDatabase } from "./env.js"
import { and, eq } from "drizzle-orm"

/**
 * Test process only, never mounted as an HTTP endpoint (#1075). Uses the same test DB guard as the
 * dashboard fixture: the capture harness creates its organization through the tenant API, which
 * has no way to assign a business application, so the assignment is written here.
 */
loadTestEnv()
assertSafeTestDatabase(process.env.DATABASE_URL ?? "")
const orgId = process.argv[2]
// #735 item 9: a second assigned application, so the role editor can be photographed with rows
// from two applications and the application heading visible. Off by default so every existing
// capture keeps exactly the single-application organization it was taken against.
const withSecondApplication = process.argv.includes("--second-application")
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

// With --second-application this run only adds the second application. The organization already
// owns its primary application from the run without the flag, and a second active primary violates
// ux_org_business_applications_primary (the 2026-12-14 captures run failed on exactly that).
if (!withSecondApplication) {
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
}

if (withSecondApplication) {
  // The organization must already own its primary application: the capture harness calls
  // seedWorkspaceApplication before this one.
  const [primary] = await db
    .select({ id: organizationBusinessApplications.id })
    .from(organizationBusinessApplications)
    .where(
      and(
        eq(organizationBusinessApplications.organizationId, orgId),
        eq(organizationBusinessApplications.isPrimary, true),
        eq(organizationBusinessApplications.status, "active")
      )
    )
  if (!primary)
    throw new Error(
      "--second-application expects an organization that already owns an active primary application: run the fixture without the flag first"
    )
  // A second, non-primary application with one mode of its own. Its labels are real Arabic, and its
  // mode name differs from the first application's so a reviewer reads two groups rather than two
  // identical rows.
  const secondLabelEn = "Operations"
  const secondLabelAr = "العمليات"
  const [second] = await db
    .insert(businessApplications)
    .values({
      key: `capture-ops-${stamp}`,
      labelEn: secondLabelEn,
      labelAr: secondLabelAr,
      descriptionEn: "Capture fixture: the second assigned application (#735 item 9).",
      descriptionAr: "بيانات الالتقاط: التطبيق الثاني المسند (#735 البند 9).",
      icon: "box",
    })
    .returning()
  if (!second) throw new Error("Could not create the second capture application")

  const [secondVersion] = await db
    .insert(businessApplicationVersions)
    .values({
      applicationId: second.id,
      status: "published",
      versionNumber: 1,
      publishedAt: new Date(),
    })
    .returning()
  if (!secondVersion) throw new Error("Could not create the second capture version")

  const [secondMode] = await db
    .insert(businessApplicationModes)
    .values({ applicationId: second.id, key: `mode-ops-${stamp}` })
    .returning()
  if (!secondMode) throw new Error("Could not create the second capture mode")

  await db.insert(businessApplicationVersionModes).values({
    versionId: secondVersion.id,
    modeId: secondMode.id,
    labelEn: "Operations workspace",
    labelAr: "مساحة العمليات",
    icon: "box",
    sortOrder: 0,
    isDefault: false,
  })

  await db.insert(organizationBusinessApplications).values({
    organizationId: orgId,
    applicationId: second.id,
    pinnedVersionId: secondVersion.id,
    isPrimary: false,
    status: "active",
  })
}
