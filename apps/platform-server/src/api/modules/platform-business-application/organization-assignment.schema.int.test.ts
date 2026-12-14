import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { and, eq, inArray } from "@avuny/db"
import {
  businessApplications,
  businessApplicationVersions,
  currencies,
  organizationBusinessApplications,
  organizations,
  timezones,
} from "@avuny/db"
import { db } from "../../db.js"

/**
 * Issue #734 slice 1: the database itself enforces the assignment rules, so a
 * service bug cannot break them. One active primary per organization, a pin must
 * be a version of the same application, one row per (organization, application),
 * and a removed assignment cannot stay primary.
 */
const tag = Date.now().toString(36)
let orgA = ""
let orgB = ""
let appX = ""
let appY = ""
let verX = ""
let verY = ""

const assign = (
  organizationId: string,
  applicationId: string,
  pinnedVersionId: string,
  extra: { isPrimary?: boolean; status?: "active" | "removed" } = {}
) =>
  db
    .insert(organizationBusinessApplications)
    .values({ organizationId, applicationId, pinnedVersionId, ...extra })

const makeApp = async (key: string) => {
  const [app] = await db
    .insert(businessApplications)
    .values({
      key,
      labelEn: key,
      labelAr: key,
      descriptionEn: key,
      descriptionAr: key,
      icon: "app",
    })
    .returning()
  const [ver] = await db
    .insert(businessApplicationVersions)
    .values({
      applicationId: app!.id,
      status: "published",
      versionNumber: 1,
    })
    .returning()
  return { appId: app!.id, verId: ver!.id }
}

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const orgs = await db
    .insert(organizations)
    .values(
      ["a", "b"].map((s) => ({
        code: `oba${s}${tag}`,
        name: `Assign ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      }))
    )
    .returning()
  orgA = orgs[0]!.id
  orgB = orgs[1]!.id
  const x = await makeApp(`oba-x-${tag}`)
  const y = await makeApp(`oba-y-${tag}`)
  appX = x.appId
  verX = x.verId
  appY = y.appId
  verY = y.verId
})

afterAll(async () => {
  await db
    .delete(organizationBusinessApplications)
    .where(
      inArray(organizationBusinessApplications.organizationId, [orgA, orgB])
    )
  await db.delete(organizations).where(inArray(organizations.id, [orgA, orgB]))
  await db
    .delete(businessApplications)
    .where(inArray(businessApplications.id, [appX, appY]))
})

describe("organization_business_applications constraints", () => {
  it("allows several applications per organization with exactly one primary", async () => {
    await assign(orgA, appX, verX, { isPrimary: true })
    await assign(orgA, appY, verY)
    const rows = await db
      .select()
      .from(organizationBusinessApplications)
      .where(eq(organizationBusinessApplications.organizationId, orgA))
    expect(rows).toHaveLength(2)
    expect(rows.filter((r) => r.isPrimary)).toHaveLength(1)
  })

  it("rejects a second active primary in the same organization", async () => {
    await expect(
      db
        .update(organizationBusinessApplications)
        .set({ isPrimary: true })
        .where(
          and(
            eq(organizationBusinessApplications.organizationId, orgA),
            eq(organizationBusinessApplications.applicationId, appY)
          )
        )
    ).rejects.toThrow()
  })

  it("allows a primary in a different organization", async () => {
    await expect(
      assign(orgB, appX, verX, { isPrimary: true })
    ).resolves.toBeDefined()
  })

  it("rejects the same application twice for one organization", async () => {
    await expect(assign(orgA, appX, verX)).rejects.toThrow()
  })

  it("rejects a pin that belongs to a different application", async () => {
    await expect(assign(orgB, appY, verX)).rejects.toThrow()
  })

  it("rejects a removed assignment that is still primary", async () => {
    await expect(
      db
        .update(organizationBusinessApplications)
        .set({ status: "removed" })
        .where(
          and(
            eq(organizationBusinessApplications.organizationId, orgA),
            eq(organizationBusinessApplications.applicationId, appX)
          )
        )
    ).rejects.toThrow()
  })

  it("cannot delete a pinned version", async () => {
    await expect(
      db
        .delete(businessApplicationVersions)
        .where(eq(businessApplicationVersions.id, verX))
    ).rejects.toThrow()
  })
})
