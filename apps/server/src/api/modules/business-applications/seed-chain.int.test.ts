import { describe, expect, it } from "vitest"
import { and, asc, eq, inArray } from "drizzle-orm"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
  appCatalogVersion,
} from "@avuny/contracts/app-catalog"
import {
  appTypes,
  businessApplicationModes,
  businessApplications,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModes,
  businessApplicationVersionModules,
  businessApplicationVersionSections,
  businessApplicationVersions,
  businessApplicationVersionWidgetAssignments,
  organizationBusinessApplications,
  organizations,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createOrganization,
  createTestApp,
  createUser,
  uniqueId,
} from "../../test-support/index.js"
import { syncAppCatalogSnapshots } from "./app-catalog.seed.js"
import { seedAppTypes } from "./app-types.seed.js"
import { seedGeneralBusiness } from "./general-business.seed.js"
import { seedGeneralBusinessAssignment } from "./general-business-assignment.seed.js"

/**
 * #625 criterion 3, P9 scope: the whole Business Application seed chain in
 * `seed.ts` order (catalog snapshot -> General Business composition ->
 * app types -> preview assignment) run against a database that already
 * holds an admin-edited published version, an open draft beside it, and an
 * organization assignment, leaves every admin-owned row byte-identical.
 * Each seed is proven in isolation elsewhere; this is the chain proof the
 * regression checklist §3 records as owed. The catalog leg takes the
 * writing path (a changed catalog), so "unchanged" cannot hide a write.
 *
 * This file is exclusive in int-shard-plan.json for the same reason as the
 * catalog and app-types seed files: it moves the current catalog snapshot
 * pointer and runs the composition/app-type seeds, which a concurrently
 * running file creating an organization must not observe mid-window. The
 * code catalog is restored as current before the test ends.
 *
 * The composition and app-type legs use this file's own application key
 * (the seam those seeds expose for tests); the assignment leg runs on the
 * real General Business application, the only key that seed knows, against
 * this file's own organization code. The application and organization are
 * pre-classified, so the seeds' null-type gap-fills have nothing to fill
 * and byte-identical means byte-identical.
 */
const tag = Date.now().toString(36)
const applicationKey = `gb-seed-chain-${tag}`
const organizationCode = `preview-org-seed-chain-${tag}`

describe("the BA seed chain never overwrites admin configuration (#625 criterion 3)", () => {
  it("leaves draft, published and assignment rows byte-identical across two chain runs", async () => {
    const t = await createTestApp()
    const owner = await createUser(t.app)

    // Establish the seeded state in seed.ts order, then the assignment leg's
    // organization. Creating the organization may already assign General
    // Business (#1785); the assignment seed then reports unchanged/skipped,
    // which is the same no-overwrite contract either way.
    await syncAppCatalogSnapshots(db)
    const seeded = await seedGeneralBusiness(db, { key: applicationKey })
    expect(["created", "unchanged", "skipped"]).toContain(seeded.status)
    const applicationId = seeded.applicationId!
    const publishedVersionId = seeded.versionId!
    await seedAppTypes(db, { applicationKey })
    await seedGeneralBusiness(db)
    const org = await createOrganization(owner, { code: organizationCode })
    const assignment = await seedGeneralBusinessAssignment({
      db,
      organizationCode,
    })
    expect(["created", "unchanged", "skipped"]).toContain(assignment.status)

    // Admin work on top of the seeded composition: rename a published
    // section, assign a widget to a published mode, and open a draft with
    // its own mode row, section, module and widget assignments.
    const [publishedMode] = await db
      .select()
      .from(businessApplicationVersionModes)
      .where(eq(businessApplicationVersionModes.versionId, publishedVersionId))
      .orderBy(asc(businessApplicationVersionModes.sortOrder))
      .limit(1)
    const [publishedSection] = await db
      .select()
      .from(businessApplicationVersionSections)
      .where(
        eq(businessApplicationVersionSections.versionModeId, publishedMode!.id)
      )
      .orderBy(asc(businessApplicationVersionSections.sortOrder))
      .limit(1)
    await db
      .update(businessApplicationVersionSections)
      .set({ labelEn: "Renamed by an admin (seed chain)" })
      .where(eq(businessApplicationVersionSections.id, publishedSection!.id))

    const widgetKey = APP_WIDGET_CATALOG[0]!.key
    const moduleKey = APP_MODULE_CATALOG[0]!.key
    await db
      .insert(businessApplicationVersionWidgetAssignments)
      .values({
        versionModeId: publishedMode!.id,
        widgetKey,
        size: APP_WIDGET_CATALOG[0]!.sizes[0]!,
        sortOrder: 99,
      })
      .onConflictDoNothing()

    const [draftVersion] = await db
      .insert(businessApplicationVersions)
      .values({ applicationId, status: "draft" })
      .returning()
    await db.insert(businessApplicationVersionModules).values({
      versionId: draftVersion!.id,
      moduleKey,
    })
    const [draftMode] = await db
      .insert(businessApplicationVersionModes)
      .values({
        versionId: draftVersion!.id,
        modeId: publishedMode!.modeId,
        labelEn: "Admin draft mode",
        labelAr: "وضع مسودة المسؤول",
        icon: "box",
        sortOrder: 0,
        isDefault: true,
      })
      .returning()
    const [draftSection] = await db
      .insert(businessApplicationVersionSections)
      .values({
        versionModeId: draftMode!.id,
        key: `draft-section-${tag}`,
        labelEn: "Admin draft section",
        labelAr: "قسم مسودة المسؤول",
        icon: "box",
        sortOrder: 0,
      })
      .returning()
    await db.insert(businessApplicationVersionModuleAssignments).values({
      versionSectionId: draftSection!.id,
      moduleKey,
      sortOrder: 0,
    })
    await db.insert(businessApplicationVersionWidgetAssignments).values({
      versionModeId: draftMode!.id,
      widgetKey,
      size: APP_WIDGET_CATALOG[0]!.sizes[0]!,
      sortOrder: 0,
    })

    const versionIds = [publishedVersionId, draftVersion!.id]
    const readAdminState = async () => {
      const versions = await db
        .select()
        .from(businessApplicationVersions)
        .where(eq(businessApplicationVersions.applicationId, applicationId))
        .orderBy(asc(businessApplicationVersions.id))
      const allVersionIds = versions.map((row) => row.id)
      const versionModes = await db
        .select()
        .from(businessApplicationVersionModes)
        .where(
          inArray(businessApplicationVersionModes.versionId, allVersionIds)
        )
        .orderBy(asc(businessApplicationVersionModes.id))
      const versionModeIds = versionModes.map((row) => row.id)
      const sections = await db
        .select()
        .from(businessApplicationVersionSections)
        .where(
          inArray(
            businessApplicationVersionSections.versionModeId,
            versionModeIds
          )
        )
        .orderBy(asc(businessApplicationVersionSections.id))
      return {
        applications: await db
          .select()
          .from(businessApplications)
          .where(eq(businessApplications.id, applicationId))
          .orderBy(asc(businessApplications.id)),
        versions,
        versionModules: await db
          .select()
          .from(businessApplicationVersionModules)
          .where(
            inArray(businessApplicationVersionModules.versionId, allVersionIds)
          )
          .orderBy(asc(businessApplicationVersionModules.id)),
        modes: await db
          .select()
          .from(businessApplicationModes)
          .where(eq(businessApplicationModes.applicationId, applicationId))
          .orderBy(asc(businessApplicationModes.id)),
        versionModes,
        sections,
        moduleAssignments: await db
          .select()
          .from(businessApplicationVersionModuleAssignments)
          .where(
            inArray(
              businessApplicationVersionModuleAssignments.versionSectionId,
              sections.map((row) => row.id)
            )
          )
          .orderBy(asc(businessApplicationVersionModuleAssignments.id)),
        widgetAssignments: await db
          .select()
          .from(businessApplicationVersionWidgetAssignments)
          .where(
            inArray(
              businessApplicationVersionWidgetAssignments.versionModeId,
              versionModeIds
            )
          )
          .orderBy(asc(businessApplicationVersionWidgetAssignments.id)),
        orgAssignments: await db
          .select()
          .from(organizationBusinessApplications)
          .where(eq(organizationBusinessApplications.organizationId, org.id))
          .orderBy(asc(organizationBusinessApplications.id)),
        appTypes: await db.select().from(appTypes).orderBy(asc(appTypes.key)),
      }
    }
    expect(versionIds).toHaveLength(2)
    const before = await readAdminState()
    // The fixture really holds a draft beside the published version, or the
    // byte-identical claim below proves nothing about drafts.
    expect(before.versions.map((row) => row.status).sort()).toEqual([
      "draft",
      "published",
    ])

    const changedModules = [
      {
        ...APP_MODULE_CATALOG[0]!,
        description: {
          en: `Changed catalog (seed chain ${uniqueId()})`,
          ar: "كتالوج معدّل",
        },
      },
      ...APP_MODULE_CATALOG.slice(1),
    ]
    const changedVersion = appCatalogVersion(changedModules, APP_WIDGET_CATALOG)

    const runChain = async () => ({
      catalog: await syncAppCatalogSnapshots(db, {
        version: changedVersion,
        modules: changedModules,
      }),
      composition: await seedGeneralBusiness(db, { key: applicationKey }),
      appTypes: await seedAppTypes(db, { applicationKey }),
      assignment: await seedGeneralBusinessAssignment({
        db,
        organizationCode,
      }),
    })

    try {
      // Run 1: the catalog sync takes the writing path; the admin-renamed
      // composition is skipped, never corrected; types and the assignment
      // are already in place.
      const first = await runChain()
      expect(first.catalog.status).toBe("created")
      expect(first.composition.status).toBe("skipped")
      expect(first.appTypes.status).toBe("unchanged")
      expect(first.appTypes.classifiedGeneralBusiness).toBe(false)
      expect(["unchanged", "skipped"]).toContain(first.assignment.status)
      expect(await readAdminState()).toEqual(before)

      // Run 2: same changed catalog, now the unchanged path; still no writes
      // to any admin-owned row.
      const second = await runChain()
      expect(second.catalog.status).toBe("unchanged")
      expect(second.composition.status).toBe("skipped")
      expect(second.appTypes.status).toBe("unchanged")
      expect(["unchanged", "skipped"]).toContain(second.assignment.status)
      expect(await readAdminState()).toEqual(before)
    } finally {
      // Restore the code catalog as the current generation for the files
      // that run after this exclusive one.
      await syncAppCatalogSnapshots(db)
    }
  })

  it("assignment seed skips an organization pinned to a different version (#625 criterion 3)", async () => {
    const t = await createTestApp()
    const owner = await createUser(t.app)
    await syncAppCatalogSnapshots(db)
    const seeded = await seedGeneralBusiness(db)
    const applicationId = seeded.applicationId!

    // Org codes cap at 31 characters; keep the prefix short enough for the tag.
    const code = `preview-org-pin-${tag}`
    const org = await createOrganization(owner, { code })
    await seedGeneralBusinessAssignment({ db, organizationCode: code })

    // An admin pins this organization to an older published version than the
    // newest one the seed would choose. Version 0 sorts below every real
    // publish, so inserting it changes no other reader's "newest".
    const [older] = await db
      .insert(businessApplicationVersions)
      .values({
        applicationId,
        status: "published",
        versionNumber: 0,
        publishedAt: new Date(),
      })
      .returning()
    try {
      await db
        .update(organizationBusinessApplications)
        .set({ pinnedVersionId: older!.id })
        .where(
          and(
            eq(organizationBusinessApplications.organizationId, org.id),
            eq(organizationBusinessApplications.applicationId, applicationId),
            eq(organizationBusinessApplications.isPrimary, true),
            eq(organizationBusinessApplications.status, "active")
          )
        )

      const rerun = await seedGeneralBusinessAssignment({
        db,
        organizationCode: code,
      })
      expect(rerun.status).toBe("skipped")
      expect(rerun.pinnedVersionId).toBe(older!.id)
      expect(rerun.reason).toContain("does not overwrite")

      const [row] = await db
        .select()
        .from(organizationBusinessApplications)
        .where(eq(organizationBusinessApplications.organizationId, org.id))
      expect(row!.pinnedVersionId).toBe(older!.id)
    } finally {
      await db
        .delete(organizationBusinessApplications)
        .where(eq(organizationBusinessApplications.organizationId, org.id))
      await db
        .delete(businessApplicationVersions)
        .where(eq(businessApplicationVersions.id, older!.id))
      await db
        .update(organizations)
        // `retired-${code}` would be 32 chars, over the 31-char cap.
        .set({ code: `retired-pin-${tag}` })
        .where(eq(organizations.id, org.id))
    }
  })
})
