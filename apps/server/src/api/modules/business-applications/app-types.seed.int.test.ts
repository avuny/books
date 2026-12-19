import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq, inArray } from "drizzle-orm"
import {
  APP_TYPE_ERP_KEY,
  APP_TYPE_SEEDS,
  BA_GENERAL_BUSINESS_KEY,
} from "@avuny/contracts/platform-admin"
import {
  appTypes,
  businessApplications,
  businessApplicationVersions,
  currencies,
  organizationBusinessApplications,
  organizations,
  timezones,
} from "@avuny/db"
import { db } from "../../db.js"
import { seedAppTypes } from "./app-types.seed.js"
import { seedGeneralBusiness } from "./general-business.seed.js"
import { syncAppCatalogSnapshots } from "./app-catalog.seed.js"

/**
 * #1772: the app-type seed.
 *
 * Two defects lived here that no other check could see. The seed ran *before* the composition that
 * creates the application it classifies, so on a fresh database it updated no row, reported false,
 * and left General Business untyped for good. And nothing in the repository asserted that the seed
 * wrote anything at all, so a run that did nothing stayed green.
 *
 * Cases 1-3 use their own application key so they never touch the row other files own. The last case
 * runs the real sequence the deploy runs, on the real key, which is where the ordering matters.
 */
const tag = Date.now().toString(36)
const orderingKey = `gb-order-${tag}`
const absentKey = `gb-absent-${tag}`

const orgIds: string[] = []
const appIds: string[] = []

const erpId = async () => {
  const [row] = await db
    .select({ id: appTypes.id })
    .from(appTypes)
    .where(eq(appTypes.key, APP_TYPE_ERP_KEY))
  return row!.id
}

const makeApp = async (key: string) => {
  const [app] = await db
    .insert(businessApplications)
    .values({
      key,
      labelEn: key,
      labelAr: key,
      descriptionEn: "fixture",
      descriptionAr: "fixture",
      icon: "box",
      status: "active",
    })
    .returning({ id: businessApplications.id })
  appIds.push(app!.id)
  return app!.id
}

const makeOrg = async (suffix: string) => {
  const [org] = await db
    .insert(organizations)
    .values({
      code: `ats${suffix}${tag}`,
      name: `App type seed ${suffix} ${tag}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning({ id: organizations.id })
  orgIds.push(org!.id)
  return org!.id
}

afterAll(async () => {
  if (orgIds.length) {
    await db
      .delete(organizationBusinessApplications)
      .where(inArray(organizationBusinessApplications.organizationId, orgIds))
    await db.delete(organizations).where(inArray(organizations.id, orgIds))
  }
  if (appIds.length) {
    await db
      .delete(businessApplicationVersions)
      .where(inArray(businessApplicationVersions.applicationId, appIds))
    await db
      .delete(businessApplications)
      .where(inArray(businessApplications.id, appIds))
  }
  // The app_types rows stay: the seeded ones are the real keys, and an application row references
  // them with `restrict`, so deleting one here would fail on a row this file does not own.
})

beforeAll(async () => {
  // The reference rows every organization insert needs, created once for the file.
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
})

describe("the app-type seed", () => {
  it("creates every seeded type, and a second run writes nothing", async () => {
    await seedAppTypes(db, { applicationKey: absentKey })

    const seeded = await db
      .select({ key: appTypes.key })
      .from(appTypes)
      .where(
        inArray(
          appTypes.key,
          APP_TYPE_SEEDS.map((s) => s.key)
        )
      )
    expect(
      seeded.map((s) => s.key).sort(),
      "every seeded type exists after the seed runs"
    ).toEqual(APP_TYPE_SEEDS.map((s) => s.key).sort())

    const second = await seedAppTypes(db, { applicationKey: absentKey })
    expect(second, "a second run is a no-op, not a rewrite").toMatchObject({
      status: "unchanged",
      created: 0,
    })
  })

  it("keeps a name an admin edited", async () => {
    const gym = APP_TYPE_SEEDS.find((s) => s.key === "gym")!
    const edited = `${gym.nameEn} (renamed by an admin)`
    await db
      .update(appTypes)
      .set({ nameEn: edited })
      .where(eq(appTypes.key, gym.key))

    await seedAppTypes(db, { applicationKey: absentKey })

    const [row] = await db
      .select({ nameEn: appTypes.nameEn })
      .from(appTypes)
      .where(eq(appTypes.key, gym.key))
    expect(
      row!.nameEn,
      "the admin owns the wording: a deploy that renamed a live category would be a silent edit"
    ).toBe(edited)

    // Put the seeded name back: other files read it, and a leftover rename would make their failure
    // look like theirs.
    await db
      .update(appTypes)
      .set({ nameEn: gym.nameEn })
      .where(eq(appTypes.key, gym.key))
  })

  it("classifies the application only once that application exists, and says so when it cannot", async () => {
    // Before the composition: this is the state a fresh deploy was in when the seed ran first.
    const before = await seedAppTypes(db, { applicationKey: orderingKey })
    expect(
      before.classifiedGeneralBusiness,
      "nothing to classify yet, and the seed reports the miss instead of looking successful"
    ).toBe(false)

    const appId = await makeApp(orderingKey)

    const after = await seedAppTypes(db, { applicationKey: orderingKey })
    expect(after.classifiedGeneralBusiness).toBe(true)
    const [typed] = await db
      .select({ appTypeId: businessApplications.appTypeId })
      .from(businessApplications)
      .where(eq(businessApplications.id, appId))
    expect(typed!.appTypeId, "the application carries the ERP type").toBe(
      await erpId()
    )

    const third = await seedAppTypes(db, { applicationKey: orderingKey })
    expect(
      third.classifiedGeneralBusiness,
      "already classified is not classified again"
    ).toBe(false)
  })

  it("classifies no organisation, even one that already holds an application", async () => {
    const appId = await makeApp(`gb-org-${tag}`)
    const [version] = await db
      .insert(businessApplicationVersions)
      .values({ applicationId: appId, versionNumber: 1, status: "published" })
      .returning({ id: businessApplicationVersions.id })
    const assigned = await makeOrg("assigned")
    const unassigned = await makeOrg("unassigned")
    await db.insert(organizationBusinessApplications).values({
      organizationId: assigned,
      applicationId: appId,
      pinnedVersionId: version!.id,
      status: "active",
      isPrimary: true,
      source: "backfill",
    })

    await seedAppTypes(db, { applicationKey: orderingKey })

    const rows = await db
      .select({ id: organizations.id, appTypeId: organizations.appTypeId })
      .from(organizations)
      .where(inArray(organizations.id, [assigned, unassigned]))
    expect(
      rows.map((r) => r.appTypeId),
      "an organisation's type is the backfill's decision with its own dry run, never a deploy's"
    ).toEqual([null, null])
  })

  it("classifies the seeded General Business application when the composition exists", async () => {
    // The real deploy order from seed.ts: catalog snapshots, then the composition, then the types.
    // General Business is created by the composition seed, which is why the type seed cannot run
    // before it.
    await syncAppCatalogSnapshots(db)
    await seedGeneralBusiness(db)

    const run = await seedAppTypes(db)

    expect(
      run.classifiedGeneralBusiness,
      "on a database whose composition seed has run, the application exists and is classified"
    ).toBe(true)
    const [gb] = await db
      .select({ appTypeId: businessApplications.appTypeId })
      .from(businessApplications)
      .where(eq(businessApplications.key, BA_GENERAL_BUSINESS_KEY))
    expect(gb!.appTypeId, "General Business is the ERP application").toBe(
      await erpId()
    )
  })
})
