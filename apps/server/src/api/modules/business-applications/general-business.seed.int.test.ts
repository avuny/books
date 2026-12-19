import { afterAll, describe, expect, it } from "vitest"
import { and, eq, inArray } from "drizzle-orm"
import { APP_MODULE_CATALOG } from "@avuny/contracts/app-catalog"
import { APP_MODES } from "@avuny/contracts/modes"
import { BA_GENERAL_BUSINESS_KEY } from "@avuny/contracts/platform-admin"
import {
  appCatalogSnapshots,
  businessApplicationModes,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModules,
  businessApplicationVersionModes,
  businessApplicationVersionSections,
  businessApplicationVersions,
  businessApplications,
  organizationBusinessApplications,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  deriveGeneralBusinessComposition,
  seedGeneralBusiness,
} from "./general-business.seed.js"
import { syncAppCatalogSnapshots } from "./app-catalog.seed.js"

/**
 * #1184 (BA-D3, BA-D11): the General Business composition is product data,
 * seeded once, idempotent, and never written over an admin-edited row. Each
 * case uses its own application key so it cannot touch rows other tests own;
 * the last case uses the real key the organization backfill looks for.
 */
const tag = Date.now().toString(36)
const keyFor = (suffix: string) => `gb-seed-${suffix}-${tag}`

// Only the two applications this file creates. The shipped General Business application is left in
// place: since #1785 every organization created anywhere in the suite is assigned it at creation, so
// deleting it here races a parallel shard's organization creation - the assignment row pins the
// version with a restrict key and the delete fails (#1736 tier, API integration 3/4). The last case
// seeds it idempotently and asserts it exists, which holds whether or not it was already there.
const cleanupKeys = [keyFor("create"), keyFor("edit")]

afterAll(async () => {
  const apps = await db
    .select({ id: businessApplications.id })
    .from(businessApplications)
    .where(inArray(businessApplications.key, cleanupKeys))
  const ids = apps.map((row) => row.id)
  if (!ids.length) return
  const versions = await db
    .select({ id: businessApplicationVersions.id })
    .from(businessApplicationVersions)
    .where(inArray(businessApplicationVersions.applicationId, ids))
  const versionIds = versions.map((row) => row.id)
  if (versionIds.length) {
    const versionModes = await db
      .select({ id: businessApplicationVersionModes.id })
      .from(businessApplicationVersionModes)
      .where(inArray(businessApplicationVersionModes.versionId, versionIds))
    const versionModeIds = versionModes.map((row) => row.id)
    if (versionModeIds.length) {
      const sections = await db
        .select({ id: businessApplicationVersionSections.id })
        .from(businessApplicationVersionSections)
        .where(
          inArray(
            businessApplicationVersionSections.versionModeId,
            versionModeIds
          )
        )
      const sectionIds = sections.map((row) => row.id)
      if (sectionIds.length)
        await db
          .delete(businessApplicationVersionModuleAssignments)
          .where(
            inArray(
              businessApplicationVersionModuleAssignments.versionSectionId,
              sectionIds
            )
          )
      await db
        .delete(businessApplicationVersionSections)
        .where(
          inArray(
            businessApplicationVersionSections.versionModeId,
            versionModeIds
          )
        )
    }
    await db
      .delete(businessApplicationVersionModules)
      .where(inArray(businessApplicationVersionModules.versionId, versionIds))
    await db
      .delete(businessApplicationVersionModes)
      .where(inArray(businessApplicationVersionModes.versionId, versionIds))
    // Organizations created by a case in this file now get an assignment at creation (#1785), and
    // that row pins the version with a restrict foreign key, so it has to go before the version can
    // (#1736 tier, API integration 3/4). Deleting the pin does not touch the organization.
    await db
      .delete(organizationBusinessApplications)
      .where(inArray(organizationBusinessApplications.applicationId, ids))
    await db
      .delete(businessApplicationVersions)
      .where(inArray(businessApplicationVersions.applicationId, ids))
  }
  await db
    .delete(businessApplicationModes)
    .where(inArray(businessApplicationModes.applicationId, ids))
  await db.delete(businessApplications).where(inArray(businessApplications.id, ids))
})

describe("deriveGeneralBusinessComposition", () => {
  it("takes the ga modes whose web surface is ready, in registry order", () => {
    const composition = deriveGeneralBusinessComposition()
    const expected = APP_MODES.filter(
      (mode) => mode.status === "ga" && mode.ready.web
    )
      .sort((a, b) => a.order - b.order)
      .map((mode) => mode.id)
    expect(composition.map((mode) => mode.key)).toEqual(expected)
    expect(composition[0]?.isDefault).toBe(true)
    expect(composition.slice(1).every((mode) => !mode.isDefault)).toBe(true)
  })

  it("assigns only catalog modules, and every section has at least one", () => {
    const catalogKeys = new Set(APP_MODULE_CATALOG.map((entry) => entry.key))
    const composition = deriveGeneralBusinessComposition()
    expect(composition.length).toBeGreaterThan(0)
    for (const mode of composition) {
      expect(mode.sections.length).toBeGreaterThan(0)
      for (const section of mode.sections) {
        expect(section.moduleKeys.length).toBeGreaterThan(0)
        for (const moduleKey of section.moduleKeys)
          expect(catalogKeys.has(moduleKey)).toBe(true)
      }
    }
  })
})

describe("seedGeneralBusiness", () => {
  it("publishes version 1 pinned to the current catalog snapshot", async () => {
    await syncAppCatalogSnapshots(db)
    const composition = deriveGeneralBusinessComposition()
    const summary = await seedGeneralBusiness(db, { key: keyFor("create") })

    expect(summary.status).toBe("created")
    expect(summary.versionNumber).toBe(1)
    expect(summary.modes).toBe(composition.length)
    expect(summary.sections).toBe(
      composition.reduce((total, mode) => total + mode.sections.length, 0)
    )
    expect(summary.modules).toBe(
      composition.reduce(
        (total, mode) =>
          total +
          mode.sections.reduce(
            (inner, section) => inner + section.moduleKeys.length,
            0
          ),
        0
      )
    )

    const [snapshot] = await db
      .select()
      .from(appCatalogSnapshots)
      .where(eq(appCatalogSnapshots.isCurrent, true))
      .limit(1)
    const [version] = await db
      .select()
      .from(businessApplicationVersions)
      .where(eq(businessApplicationVersions.id, summary.versionId!))
    expect(version!.status).toBe("published")
    expect(version!.versionNumber).toBe(1)
    expect(version!.catalogSnapshotId).toBe(snapshot!.id)

    const versionModes = await db
      .select()
      .from(businessApplicationVersionModes)
      .where(eq(businessApplicationVersionModes.versionId, version!.id))
    expect(versionModes).toHaveLength(composition.length)
    expect(versionModes.filter((row) => row.isDefault)).toHaveLength(1)

    const allowList = await db
      .select()
      .from(businessApplicationVersionModules)
      .where(eq(businessApplicationVersionModules.versionId, version!.id))
    const assigned = new Set(
      composition.flatMap((mode) =>
        mode.sections.flatMap((section) => [...section.moduleKeys])
      )
    )
    expect(new Set(allowList.map((row) => row.moduleKey))).toEqual(assigned)
  })

  it("writes nothing on a second run of the same composition", async () => {
    const key = keyFor("create")
    const first = await seedGeneralBusiness(db, { key })
    const second = await seedGeneralBusiness(db, { key })

    expect(second.status).toBe("unchanged")
    expect(second.applicationId).toBe(first.applicationId)
    expect(second.versionId).toBe(first.versionId)

    const versions = await db
      .select()
      .from(businessApplicationVersions)
      .where(eq(businessApplicationVersions.applicationId, first.applicationId!))
    expect(versions).toHaveLength(1)
  })

  it("leaves an admin-edited composition alone and says so", async () => {
    const key = keyFor("edit")
    const created = await seedGeneralBusiness(db, { key })
    expect(created.status).toBe("created")

    const [versionMode] = await db
      .select()
      .from(businessApplicationVersionModes)
      .where(
        eq(businessApplicationVersionModes.versionId, created.versionId!)
      )
      .limit(1)
    const [section] = await db
      .select()
      .from(businessApplicationVersionSections)
      .where(
        eq(businessApplicationVersionSections.versionModeId, versionMode!.id)
      )
      .limit(1)
    await db
      .update(businessApplicationVersionSections)
      .set({ labelEn: "Renamed by an admin" })
      .where(eq(businessApplicationVersionSections.id, section!.id))

    const rerun = await seedGeneralBusiness(db, { key })
    expect(rerun.status).toBe("skipped")
    expect(rerun.reason).toBeTruthy()

    const [after] = await db
      .select()
      .from(businessApplicationVersionSections)
      .where(eq(businessApplicationVersionSections.id, section!.id))
    expect(after!.labelEn).toBe("Renamed by an admin")

    const versions = await db
      .select()
      .from(businessApplicationVersions)
      .where(
        and(
          eq(
            businessApplicationVersions.applicationId,
            created.applicationId!
          ),
          eq(businessApplicationVersions.status, "published")
        )
      )
    expect(versions).toHaveLength(1)
  })

  it("seeds the key the organization backfill looks for", async () => {
    const summary = await seedGeneralBusiness(db)
    const [application] = await db
      .select()
      .from(businessApplications)
      .where(eq(businessApplications.key, BA_GENERAL_BUSINESS_KEY))
      .limit(1)
    expect(application).toBeTruthy()
    expect(summary.applicationId).toBe(application!.id)
    const [published] = await db
      .select()
      .from(businessApplicationVersions)
      .where(
        and(
          eq(businessApplicationVersions.applicationId, application!.id),
          eq(businessApplicationVersions.status, "published")
        )
      )
    expect(published).toBeTruthy()
  })
})
