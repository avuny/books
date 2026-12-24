import { describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  businessApplicationModes,
  businessApplications,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModes,
  businessApplicationVersionSections,
  businessApplicationVersions,
  organizationBusinessApplications,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createOrganization,
  createTestApp,
  createUser,
  uniqueId,
} from "../../test-support/index.js"
import { createAssignedApplicationService } from "./assigned-application.service.js"

/**
 * #625 criterion 2: the assigned-application read verifies its pin the way
 * the workspace repository does. An active application pinned to a
 * published version serves its composition (retired mode identities
 * excluded); a draft pin or a retired application reads as not assigned,
 * never as a composition no workspace would offer.
 */
describe("assigned application pin verification (#625 criterion 2)", () => {
  it("serves only an active application pinned to a published version", async () => {
    const t = await createTestApp()
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)
    // Organization creation may assign the seeded application (#1785); this
    // case owns the organization's primary assignment from here.
    await db
      .delete(organizationBusinessApplications)
      .where(eq(organizationBusinessApplications.organizationId, org.id))

    const [application] = await db
      .insert(businessApplications)
      .values({
        key: `assigned-pin-${uniqueId()}`,
        labelEn: "Assigned Pin",
        labelAr: "تثبيت التعيين",
        descriptionEn: "fixture",
        descriptionAr: "fixture",
        icon: "box",
        status: "active",
      })
      .returning()
    const [published] = await db
      .insert(businessApplicationVersions)
      .values({
        applicationId: application!.id,
        status: "published",
        versionNumber: 1,
        publishedAt: new Date(),
      })
      .returning()
    const [draft] = await db
      .insert(businessApplicationVersions)
      .values({ applicationId: application!.id, status: "draft" })
      .returning()
    const modeKey = `mode-${uniqueId()}`
    const [mode] = await db
      .insert(businessApplicationModes)
      .values({ applicationId: application!.id, key: modeKey })
      .returning()
    const [versionMode] = await db
      .insert(businessApplicationVersionModes)
      .values({
        versionId: published!.id,
        modeId: mode!.id,
        labelEn: "Main",
        labelAr: "الرئيسي",
        labelTranslations: { ar: "الرئيسي" },
        icon: "box",
        sortOrder: 0,
        isDefault: true,
      })
      .returning()
    const [section] = await db
      .insert(businessApplicationVersionSections)
      .values({
        versionModeId: versionMode!.id,
        key: `section-${uniqueId()}`,
        labelEn: "Catalog",
        labelAr: "الكتالوج",
        labelTranslations: { ar: "الكتالوج" },
        icon: "box",
        sortOrder: 0,
      })
      .returning()
    await db.insert(businessApplicationVersionModuleAssignments).values({
      versionSectionId: section!.id,
      moduleKey: "general.items",
      sortOrder: 0,
    })
    await db.insert(organizationBusinessApplications).values({
      organizationId: org.id,
      applicationId: application!.id,
      pinnedVersionId: published!.id,
      isPrimary: true,
      status: "active",
    })

    const service = createAssignedApplicationService()

    const served = await service.forOrganization(org.id)
    expect(served.ok).toBe(true)
    if (!served.ok) throw new Error("expected the assigned application")
    expect(served.application.modes.map((m) => m.key)).toEqual([modeKey])
    expect(
      served.application.modes[0]!.sections.flatMap((s) => s.moduleKeys)
    ).toEqual(["general.items"])
    // Row-for-row backfill shape (#2073): every label_ar appears as
    // label_translations.ar identical, base is label_en, rendered ar same.
    expect(served.application.modes[0]!.labelEn).toBe("Main")
    expect(served.application.modes[0]!.labelAr).toBe("الرئيسي")
    expect(served.application.modes[0]!.labelTranslations).toEqual({
      ar: "الرئيسي",
    })
    expect(served.application.modes[0]!.sections[0]!.labelTranslations).toEqual(
      { ar: "الكتالوج" }
    )
    // Read resolution is map-first through the switch.
    await db
      .update(businessApplicationVersionModes)
      .set({ labelTranslations: { ar: "من الخريطة" } })
      .where(eq(businessApplicationVersionModes.id, versionMode!.id))
    const mapFirst = await service.forOrganization(org.id)
    expect(mapFirst.ok).toBe(true)
    if (!mapFirst.ok) throw new Error("expected the assigned application")
    expect(mapFirst.application.modes[0]!.labelAr).toBe("من الخريطة")

    // A retired mode identity is never listed, whatever the version composes.
    await db
      .update(businessApplicationModes)
      .set({ status: "retired" })
      .where(eq(businessApplicationModes.id, mode!.id))
    const retiredMode = await service.forOrganization(org.id)
    expect(retiredMode.ok).toBe(true)
    if (!retiredMode.ok) throw new Error("expected the assigned application")
    expect(retiredMode.application.modes).toEqual([])
    await db
      .update(businessApplicationModes)
      .set({ status: "active" })
      .where(eq(businessApplicationModes.id, mode!.id))

    // A draft pin serves nothing: drafts are not assignable, so this row can
    // only be data corruption and must not become a tenant surface.
    await db
      .update(organizationBusinessApplications)
      .set({ pinnedVersionId: draft!.id })
      .where(eq(organizationBusinessApplications.organizationId, org.id))
    const draftPin = await service.forOrganization(org.id)
    expect(draftPin).toEqual({
      ok: false,
      code: "BUSINESS_APPLICATION_NOT_ASSIGNED",
    })

    // A retired application serves nothing either, published pin or not.
    await db
      .update(organizationBusinessApplications)
      .set({ pinnedVersionId: published!.id })
      .where(eq(organizationBusinessApplications.organizationId, org.id))
    await db
      .update(businessApplications)
      .set({ status: "retired" })
      .where(eq(businessApplications.id, application!.id))
    const retiredApp = await service.forOrganization(org.id)
    expect(retiredApp).toEqual({
      ok: false,
      code: "BUSINESS_APPLICATION_NOT_ASSIGNED",
    })
  })
})
