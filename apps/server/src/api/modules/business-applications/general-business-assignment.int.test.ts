import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import {
  organizationBusinessApplications,
  organizations,
} from "@avuny/db"
import { deriveGeneralBusinessComposition } from "@avuny/contracts/platform-admin"
import type { AssignedBusinessApplication } from "@avuny/contracts/business-application"
import { db } from "../../db.js"
import {
  createOrganization,
  createTestApp,
  createUser,
  type TestApp,
  type TestUser,
} from "../../test-support/index.js"
import { syncAppCatalogSnapshots } from "./app-catalog.seed.js"
import { seedGeneralBusiness } from "./general-business.seed.js"
import { seedGeneralBusinessAssignment } from "./general-business-assignment.seed.js"

/**
 * #1269: the seeded General Business application has to be reachable by a tenant, not just
 * correct in the database. This is the acceptance the issue asks for - a real read against a
 * seeded organization on the real stack, asserting the counts off the response body, because the
 * defect was exactly that everything passed on fixtures while no tenant could reach the data.
 *
 * The organization code is unique per run so this test owns its rows: the seed takes the code it
 * should assign, and production's `preview-org` is only the default.
 */
const tag = Date.now().toString(36)
const organizationCode = `preview-org-${tag}`

describe("the assigned application reaches a tenant (#1269)", () => {
  let t: TestApp
  let owner: TestUser
  let orgId: string

  beforeAll(async () => {
    t = await createTestApp()
    owner = await createUser(t.app)
    // The code is set through the real endpoint, so the seed's lookup by code is exercised rather
    // than arranged behind its back.
    const org = await createOrganization(owner, { code: organizationCode })
    orgId = org.id
    // The composition first, exactly as the deploy-time seed orders it: the catalog snapshot, then
    // the composition that pins it. Without the snapshot `seedGeneralBusiness` skips and there is
    // nothing for the assignment to point at.
    const catalog = await syncAppCatalogSnapshots(db)
    expect(["created", "unchanged"]).toContain(catalog.status)
    const composition = await seedGeneralBusiness(db)
    expect(["created", "unchanged"]).toContain(composition.status)
    // The counts are the derivation's, not literals: the catalog is code-owned and grows, so a
    // literal here would fail on a catalog change that has nothing to do with this seed.
    const derived = deriveGeneralBusinessComposition()
    expect({
      modes: composition.modes,
      sections: composition.sections,
      modules: composition.modules,
    }).toEqual({
      modes: derived.length,
      sections: derived.flatMap((mode) => mode.sections).length,
      modules: derived
        .flatMap((mode) => mode.sections)
        .flatMap((section) => section.moduleKeys).length,
    })
  })

  afterAll(async () => {
    await db
      .delete(organizationBusinessApplications)
      .where(eq(organizationBusinessApplications.organizationId, orgId))
    await db
      .update(organizations)
      .set({ code: `retired-${tag}` })
      .where(eq(organizations.id, orgId))
  })

  it("assigns the seeded application to the organization, then leaves it alone", async () => {
    const first = await seedGeneralBusinessAssignment({
      db,
      organizationCode,
    })
    expect(first.status).toBe("created")
    expect(first.organizationId).toBe(orgId)
    expect(first.versionNumber).toBe(1)

    const second = await seedGeneralBusinessAssignment({
      db,
      organizationCode,
    })
    expect(second.status).toBe("unchanged")
    expect(second.pinnedVersionId).toBe(first.pinnedVersionId)

    const rows = await db
      .select({ id: organizationBusinessApplications.id })
      .from(organizationBusinessApplications)
      .where(
        and(
          eq(organizationBusinessApplications.organizationId, orgId),
          eq(organizationBusinessApplications.isPrimary, true)
        )
      )
    expect(rows).toHaveLength(1)
  })

  it("returns the modes, the sections and the module assignments through the route", async () => {
    const res = await owner.api.get<AssignedBusinessApplication>(
      `/businessApplications/organizations/${orgId}`
    )
    expect(res.status).toBe(200)
    const body = res.body
    if (!body.success) throw new Error("expected a success envelope")
    const data = body.data

    expect(data.applicationKey).toBe("general-business")
    expect(data.versionNumber).toBe(1)

    const modes = data.modes
    const sections = modes.flatMap((mode) => mode.sections)
    const moduleKeys = sections.flatMap((section) => section.moduleKeys)

    // The counts, read off the response rather than counted in the database, and compared with the
    // catalog's own derivation. #1229 recorded 5 / 15 / 37 for this composition; the catalog has
    // gained modules since, so the module count is the derivation's (43 at this head) rather than
    // the number in the issue.
    const derivedComposition = deriveGeneralBusinessComposition()
    const derivedSections = derivedComposition.flatMap((mode) => mode.sections)
    expect({
      modes: modes.length,
      sections: sections.length,
      modules: moduleKeys.length,
    }).toEqual({
      modes: derivedComposition.length,
      sections: derivedSections.length,
      modules: derivedSections.flatMap((section) => section.moduleKeys).length,
    })

    // And the same structure the catalog derives, so a stored copy that drifted from the code, or a
    // route that dropped a level on the way out, fails here rather than in a tenant's sidebar.
    const shape = (composition: readonly { key: string; sections: readonly { key: string; moduleKeys: readonly string[] }[] }[]) =>
      composition.map((mode) => ({
        key: mode.key,
        sections: mode.sections.map((section) => ({
          key: section.key,
          moduleKeys: [...section.moduleKeys],
        })),
      }))
    expect(shape(modes)).toEqual(shape(derivedComposition))

    // The acceptance read for #1269 as evidence: the request, the status and the counts, printed so
    // the CI job log on this head carries them rather than only a green tick.
    console.log(
      `#1269 GET /api/businessApplications/organizations/${orgId} -> ${res.status} ${data.applicationKey} v${data.versionNumber}: ${modes.length} modes / ${sections.length} sections / ${moduleKeys.length} module keys (${modes.map((mode) => mode.key).join(", ")})`
    )

    // A mode with no sections, or a section that assigns nothing, would still add up if the walk
    // dropped one level.
    expect(modes.every((mode) => mode.key.length > 0)).toBe(true)
    expect(sections.every((section) => section.key.length > 0)).toBe(true)
    expect(moduleKeys.every((key) => key.length > 0)).toBe(true)
    expect(new Set(modes.map((mode) => mode.key)).size).toBe(modes.length)
  })

  it("refuses with a named code when nothing is assigned", async () => {
    await db
      .delete(organizationBusinessApplications)
      .where(eq(organizationBusinessApplications.organizationId, orgId))

    const res = await owner.api.get(
      `/businessApplications/organizations/${orgId}`
    )
    expect(res.status).toBe(404)
    expect(res.body.success).toBe(false)
    if (res.body.success) throw new Error("expected a failure envelope")
    expect(res.body.code).toBe("BUSINESS_APPLICATION_NOT_ASSIGNED")
  })
})
