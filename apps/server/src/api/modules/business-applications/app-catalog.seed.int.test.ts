import { describe, expect, it } from "vitest"
import { asc, eq, inArray } from "drizzle-orm"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
  appCatalogVersion,
} from "@avuny/contracts/app-catalog"
import {
  appCatalogSnapshotModules,
  appCatalogSnapshots,
  appCatalogSnapshotWidgets,
  businessApplicationModes,
  businessApplications,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModes,
  businessApplicationVersionModules,
  businessApplicationVersionSections,
  businessApplicationVersions,
  businessApplicationVersionWidgetAssignments,
  organizationBusinessApplications,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createTestApp,
  createUserWithOrganization,
  uniqueId,
} from "../../test-support/index.js"
import { syncAppCatalogSnapshots } from "./app-catalog.seed.js"

/**
 * SPEC 5.3 over the real migrated schema (global setup migrates and seeds an
 * empty database per run, so the first sync here is always the first write).
 */
describe("syncAppCatalogSnapshots", () => {
  it("creates one current immutable generation with every code entry", async () => {
    const summary = await syncAppCatalogSnapshots(db)
    expect(summary.status).toBe("created")
    expect(summary.version).toBe(appCatalogVersion())
    expect(summary.modules).toBe(APP_MODULE_CATALOG.length)
    expect(summary.widgets).toBe(APP_WIDGET_CATALOG.length)
    expect(summary.carriedRetired).toBe(0)

    const snapshots = await db.select().from(appCatalogSnapshots)
    expect(snapshots).toHaveLength(1)
    expect(snapshots[0]!.isCurrent).toBe(true)

    const moduleRows = await db
      .select()
      .from(appCatalogSnapshotModules)
      .where(eq(appCatalogSnapshotModules.snapshotId, summary.snapshotId))
    expect(moduleRows).toHaveLength(APP_MODULE_CATALOG.length)
    expect(new Set(moduleRows.map((r) => r.key))).toEqual(
      new Set(APP_MODULE_CATALOG.map((e) => e.key))
    )
    expect(moduleRows.every((r) => r.status === "released")).toBe(true)

    const widgetRows = await db
      .select()
      .from(appCatalogSnapshotWidgets)
      .where(eq(appCatalogSnapshotWidgets.snapshotId, summary.snapshotId))
    expect(widgetRows).toHaveLength(APP_WIDGET_CATALOG.length)
  })

  it("is idempotent: an unchanged catalog writes nothing", async () => {
    const first = await syncAppCatalogSnapshots(db)
    const second = await syncAppCatalogSnapshots(db)
    expect(second.status).toBe("unchanged")
    expect(second.snapshotId).toBe(first.snapshotId)
    const snapshots = await db.select().from(appCatalogSnapshots)
    expect(snapshots).toHaveLength(1)
  })

  it("changed catalog: new generation, pointer moves, removed keys retire", async () => {
    const first = await syncAppCatalogSnapshots(db)

    const removedKey = APP_MODULE_CATALOG[0]!.key
    const changed = {
      ...APP_MODULE_CATALOG[1]!,
      description: { en: "Changed description", ar: "وصف معدّل" },
    }
    const nextModules = [
      changed,
      ...APP_MODULE_CATALOG.slice(2),
    ]
    const nextVersion = appCatalogVersion(nextModules, APP_WIDGET_CATALOG)

    const second = await syncAppCatalogSnapshots(db, {
      version: nextVersion,
      modules: nextModules,
    })
    expect(second.status).toBe("created")
    expect(second.snapshotId).not.toBe(first.snapshotId)
    expect(second.carriedRetired).toBe(1)

    const snapshots = await db.select().from(appCatalogSnapshots)
    expect(snapshots).toHaveLength(2)
    const byId = new Map(snapshots.map((s) => [s.id, s]))
    expect(byId.get(first.snapshotId)!.isCurrent).toBe(false)
    expect(byId.get(second.snapshotId)!.isCurrent).toBe(true)
    expect(byId.get(second.snapshotId)!.version).toBe(nextVersion)

    const rows = await db
      .select()
      .from(appCatalogSnapshotModules)
      .where(eq(appCatalogSnapshotModules.snapshotId, second.snapshotId))
    // Every code entry released, plus the removed key carried as retired.
    expect(rows).toHaveLength(nextModules.length + 1)
    const retired = rows.filter((r) => r.status === "retired")
    expect(retired.map((r) => r.key)).toEqual([removedKey])
    expect((retired[0]!.entry as { key: string }).key).toBe(removedKey)
    const changedRow = rows.find((r) => r.key === changed.key)!
    expect((changedRow.entry as { description: { en: string } }).description.en).toBe(
      "Changed description"
    )

    // History is immutable: the first generation still holds the old payload.
    const oldRows = await db
      .select()
      .from(appCatalogSnapshotModules)
      .where(eq(appCatalogSnapshotModules.snapshotId, first.snapshotId))
    expect(oldRows).toHaveLength(APP_MODULE_CATALOG.length)
    const oldChanged = oldRows.find((r) => r.key === changed.key)!
    expect(
      (oldChanged.entry as { description: { en: string } }).description.en
    ).toBe(APP_MODULE_CATALOG[1]!.description.en)
  })

  it("a hash seen before reinstates its generation instead of colliding", async () => {
    // The suite shares one migrated database, so assert on ids and deltas.
    const before = (await db.select().from(appCatalogSnapshots)).length
    const first = await syncAppCatalogSnapshots(db)

    const nextModules = APP_MODULE_CATALOG.slice(1)
    const nextVersion = appCatalogVersion(nextModules, APP_WIDGET_CATALOG)
    const second = await syncAppCatalogSnapshots(db, {
      version: nextVersion,
      modules: nextModules,
    })
    expect(second.status).toBe("created")

    // The catalog reverts to the first hash: reuse the immutable generation.
    const third = await syncAppCatalogSnapshots(db)
    expect(third.status).toBe("reinstated")
    expect(third.snapshotId).toBe(first.snapshotId)

    const snapshots = await db.select().from(appCatalogSnapshots)
    expect(snapshots).toHaveLength(before + 1)
    const byId = new Map(snapshots.map((s) => [s.id, s]))
    expect(byId.get(first.snapshotId)!.isCurrent).toBe(true)
    expect(byId.get(second.snapshotId)!.isCurrent).toBe(false)

    // Idempotent again on the same hash.
    const fourth = await syncAppCatalogSnapshots(db)
    expect(fourth.status).toBe("unchanged")
    expect(fourth.snapshotId).toBe(first.snapshotId)
    expect(await db.select().from(appCatalogSnapshots)).toHaveLength(before + 1)
  })

  it("never updates or deletes admin-owned application data across changed-catalog runs", async () => {
    const initialSeed = await syncAppCatalogSnapshots(db)
    const t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)

    const moduleKey = APP_MODULE_CATALOG[0]!.key
    const widgetKey = APP_WIDGET_CATALOG[0]!.key

    const [application] = await db
      .insert(businessApplications)
      .values({
        key: `seed-safety-app-${uniqueId()}`,
        labelEn: "Seed Safety App",
        labelAr: "تطبيق أمان البذر",
        descriptionEn: "Admin-owned application",
        descriptionAr: "تطبيق مملوك للمسؤول",
        icon: "box",
      })
      .returning()

    const [publishedVersion] = await db
      .insert(businessApplicationVersions)
      .values({
        applicationId: application!.id,
        status: "published",
        versionNumber: 1,
        publishReason: "Initial publish",
        publishedAt: new Date(),
        catalogSnapshotId: initialSeed.snapshotId,
      })
      .returning()

    const [draftVersion] = await db
      .insert(businessApplicationVersions)
      .values({
        applicationId: application!.id,
        status: "draft",
      })
      .returning()

    const versionIds = [publishedVersion!.id, draftVersion!.id]

    await db.insert(businessApplicationVersionModules).values([
      { versionId: publishedVersion!.id, moduleKey },
      { versionId: draftVersion!.id, moduleKey },
    ])

    const [mode] = await db
      .insert(businessApplicationModes)
      .values({
        applicationId: application!.id,
        key: `mode-${uniqueId()}`,
      })
      .returning()

    const [publishedMode] = await db
      .insert(businessApplicationVersionModes)
      .values({
        versionId: publishedVersion!.id,
        modeId: mode!.id,
        labelEn: "Operations",
        labelAr: "العمليات",
        icon: "briefcase",
        sortOrder: 0,
        isDefault: true,
      })
      .returning()

    const [draftMode] = await db
      .insert(businessApplicationVersionModes)
      .values({
        versionId: draftVersion!.id,
        modeId: mode!.id,
        labelEn: "Operations Draft",
        labelAr: "مسودة العمليات",
        icon: "briefcase",
        sortOrder: 0,
        isDefault: true,
      })
      .returning()

    const versionModeIds = [publishedMode!.id, draftMode!.id]

    const [publishedSection] = await db
      .insert(businessApplicationVersionSections)
      .values({
        versionModeId: publishedMode!.id,
        key: `section-${uniqueId()}`,
        labelEn: "Catalog",
        labelAr: "الكتالوج",
        icon: "folder",
        sortOrder: 0,
      })
      .returning()

    const [draftSection] = await db
      .insert(businessApplicationVersionSections)
      .values({
        versionModeId: draftMode!.id,
        key: `section-${uniqueId()}`,
        labelEn: "Catalog Draft",
        labelAr: "مسودة الكتالوج",
        icon: "folder",
        sortOrder: 0,
      })
      .returning()

    const sectionIds = [publishedSection!.id, draftSection!.id]

    await db.insert(businessApplicationVersionModuleAssignments).values([
      { versionSectionId: publishedSection!.id, moduleKey, sortOrder: 0 },
      { versionSectionId: draftSection!.id, moduleKey, sortOrder: 0 },
    ])

    await db.insert(businessApplicationVersionWidgetAssignments).values([
      {
        versionModeId: publishedMode!.id,
        widgetKey,
        size: "md",
        sortOrder: 0,
      },
      {
        versionModeId: draftMode!.id,
        widgetKey,
        size: "md",
        sortOrder: 0,
      },
    ])

    await db.insert(organizationBusinessApplications).values({
      organizationId: org.id,
      applicationId: application!.id,
      pinnedVersionId: publishedVersion!.id,
      isPrimary: true,
      status: "active",
    })

    const readAdminState = async () => ({
      applications: await db
        .select()
        .from(businessApplications)
        .where(eq(businessApplications.id, application!.id))
        .orderBy(asc(businessApplications.id)),
      versions: await db
        .select()
        .from(businessApplicationVersions)
        .where(eq(businessApplicationVersions.applicationId, application!.id))
        .orderBy(asc(businessApplicationVersions.id)),
      versionModules: await db
        .select()
        .from(businessApplicationVersionModules)
        .where(inArray(businessApplicationVersionModules.versionId, versionIds))
        .orderBy(asc(businessApplicationVersionModules.id)),
      modes: await db
        .select()
        .from(businessApplicationModes)
        .where(eq(businessApplicationModes.applicationId, application!.id))
        .orderBy(asc(businessApplicationModes.id)),
      versionModes: await db
        .select()
        .from(businessApplicationVersionModes)
        .where(inArray(businessApplicationVersionModes.versionId, versionIds))
        .orderBy(asc(businessApplicationVersionModes.id)),
      sections: await db
        .select()
        .from(businessApplicationVersionSections)
        .where(
          inArray(
            businessApplicationVersionSections.versionModeId,
            versionModeIds
          )
        )
        .orderBy(asc(businessApplicationVersionSections.id)),
      moduleAssignments: await db
        .select()
        .from(businessApplicationVersionModuleAssignments)
        .where(
          inArray(
            businessApplicationVersionModuleAssignments.versionSectionId,
            sectionIds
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
    })

    const readSnapshotCounts = async () => ({
      snapshots: (await db.select().from(appCatalogSnapshots)).length,
      snapshotModules: (await db.select().from(appCatalogSnapshotModules))
        .length,
      snapshotWidgets: (await db.select().from(appCatalogSnapshotWidgets))
        .length,
    })

    const beforeAdmin = await readAdminState()
    const beforeCounts = await readSnapshotCounts()

    // First changed-catalog run: must take the writing path, not the early unchanged return.
    const modulesRun1 = [
      {
        ...APP_MODULE_CATALOG[0]!,
        description: {
          en: `Changed catalog v1 ${uniqueId()}`,
          ar: `كتالوج معدّل ١ ${uniqueId()}`,
        },
      },
      ...APP_MODULE_CATALOG.slice(1),
    ]
    const run1 = await syncAppCatalogSnapshots(db, {
      version: appCatalogVersion(modulesRun1, APP_WIDGET_CATALOG),
      modules: modulesRun1,
    })
    expect(run1.status).toBe("created")

    expect(await readAdminState()).toEqual(beforeAdmin)
    const afterCounts1 = await readSnapshotCounts()
    expect(afterCounts1).toEqual({
      snapshots: beforeCounts.snapshots + 1,
      snapshotModules: beforeCounts.snapshotModules + modulesRun1.length,
      snapshotWidgets: beforeCounts.snapshotWidgets + APP_WIDGET_CATALOG.length,
    })

    // Second changed-catalog run: exercises the writing path a second time.
    const modulesRun2 = [
      {
        ...APP_MODULE_CATALOG[0]!,
        description: {
          en: `Changed catalog v2 ${uniqueId()}`,
          ar: `كتالوج معدّل ٢ ${uniqueId()}`,
        },
      },
      ...APP_MODULE_CATALOG.slice(1),
    ]
    const run2 = await syncAppCatalogSnapshots(db, {
      version: appCatalogVersion(modulesRun2, APP_WIDGET_CATALOG),
      modules: modulesRun2,
    })
    expect(run2.status).toBe("created")
    expect(run2.snapshotId).not.toBe(run1.snapshotId)

    expect(await readAdminState()).toEqual(beforeAdmin)
    expect(await readSnapshotCounts()).toEqual({
      snapshots: afterCounts1.snapshots + 1,
      snapshotModules: afterCounts1.snapshotModules + modulesRun2.length,
      snapshotWidgets: afterCounts1.snapshotWidgets + APP_WIDGET_CATALOG.length,
    })
  })
})
