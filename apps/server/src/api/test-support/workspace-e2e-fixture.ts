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
// #622 slice 4: extra modes inside the primary application, so the saved-mode preference
// journey and captures can select a non-default mode through the UI and prove POS is never
// persisted or fallen back into. Off by default so every existing capture keeps exactly the
// single-mode organization it was taken against. The labels are mirrored in
// apps/web/e2e/support/workspace.ts, which is where specs read them from.
const withSecondMode = process.argv.includes("--second-mode")
const withPosMode = process.argv.includes("--pos-mode")
if (withSecondApplication && (withSecondMode || withPosMode))
  throw new Error(
    "--second-mode/--pos-mode extend the primary application: run them on the fixture run without --second-application"
  )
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

  // One mode with one section of catalog destinations. A mode with no section is dropped
  // by the workspace assembly, so every fixture mode carries the same destinations; what
  // differs is the key, the labels, and whether it is the configured default.
  const addMode = async (input: {
    key: string
    labelEn: string
    labelAr: string
    sectionKey: string
    sectionLabelEn: string
    sectionLabelAr: string
    sortOrder: number
    isDefault: boolean
    layout?: "standard" | "pos"
  }) => {
    const [mode] = await db
      .insert(businessApplicationModes)
      .values({ applicationId: application.id, key: input.key })
      .returning()
    if (!mode) throw new Error(`Could not create the capture mode ${input.key}`)

    const [versionMode] = await db
      .insert(businessApplicationVersionModes)
      .values({
        versionId: version.id,
        modeId: mode.id,
        labelEn: input.labelEn,
        labelAr: input.labelAr,
        icon: "box",
        sortOrder: input.sortOrder,
        isDefault: input.isDefault,
        // Stored layout is authoritative in workspace assembly; omitting it
        // takes the column default "standard", which overrides the catalog
        // layout fallback for the `pos` mode (#624 shell slice 1 captures).
        layout: input.layout ?? "standard",
      })
      .returning()
    if (!versionMode)
      throw new Error(`Could not create the capture version mode ${input.key}`)

    const [section] = await db
      .insert(businessApplicationVersionSections)
      .values({
        versionModeId: versionMode.id,
        key: input.sectionKey,
        labelEn: input.sectionLabelEn,
        labelAr: input.sectionLabelAr,
        icon: "box",
        sortOrder: 0,
      })
      .returning()
    if (!section)
      throw new Error(`Could not create the capture section for ${input.key}`)

    await db.insert(businessApplicationVersionModuleAssignments).values(
      MODULE_KEYS.map((moduleKey, index) => ({
        versionSectionId: section.id,
        moduleKey,
        sortOrder: index,
      }))
    )
  }

  await addMode({
    key: `mode-${stamp}`,
    labelEn: label,
    labelAr,
    sectionKey: `section-${stamp}`,
    sectionLabelEn: "Catalog",
    sectionLabelAr: "الكتالوج",
    sortOrder: 0,
    isDefault: true,
  })

  if (withSecondMode) {
    // A non-default mode the member can explicitly choose, so a saved preference has
    // somewhere to restore to that is visibly not the server default (#622 slice 4).
    await addMode({
      key: `mode-stock-${stamp}`,
      labelEn: "Stock Control",
      labelAr: "مراقبة المخزون",
      sectionKey: `section-stock-${stamp}`,
      sectionLabelEn: "Stock",
      sectionLabelAr: "المخزون",
      sortOrder: 1,
      isDefault: false,
    })
  }

  if (withPosMode) {
    // The register, under its well-known key: the resolver treats `pos` as POS by identity
    // (and by catalog layout), so this is the mode fallback must never land in and the
    // preference must never persist. Explicitly selecting it still works.
    await addMode({
      key: "pos",
      labelEn: "Point of Sale",
      labelAr: "نقطة البيع",
      sectionKey: `section-pos-${stamp}`,
      sectionLabelEn: "Register",
      sectionLabelAr: "المبيعات",
      sortOrder: 2,
      isDefault: false,
      layout: "pos",
    })
  }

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
