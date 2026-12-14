import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  businessApplicationVersionModes,
  businessApplicationVersions,
  organizationBusinessApplications,
  organizationEntitlements,
  plans,
  platformSettings,
  publishedApplicationForMode,
  subscriptions,
  type AssignmentTx,
} from "@avuny/db"
import { NEW_ORG_DEFAULTS_SETTING_KEY } from "@avuny/entitlements"
import {
  createOrganization,
  createTestApp,
  createUser,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1089: a new organization comes out of creation configured, not empty.
 *
 * Before this, creation never started a subscription: the organization landed on the plan flagged
 * `metadata.defaultForNewOrgs` through the entitlement recompute, so it was not trialing, nothing
 * for the lifecycle sweep (#188) had a trial to end, and the admin screen that sets the
 * new-organization defaults had no effect on anything.
 *
 * These tests drive the real HTTP route. `pro` is configured as the default plan rather than `free`
 * on purpose: `free` is the plan the fallback path resolves, so configuring it would let a broken
 * implementation pass by accident.
 *
 * The platform settings row is global, so it is removed after every test. A test that leaves it
 * behind would hand every organization created by a concurrently running suite a subscription it
 * did not expect.
 */
describe("organization creation consumes the new-organization defaults (integration, #1089)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  afterEach(async () => {
    await db.delete(platformSettings).where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
  })

  const setDefaults = async (value: {
    defaultPlanCode: string | null
    trialDays: number
    defaultAppMode: string | null
  }) => {
    await db
      .insert(platformSettings)
      .values({ key: NEW_ORG_DEFAULTS_SETTING_KEY, value })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value } })
  }

  const assignmentsOf = (orgId: string) =>
    db
      .select()
      .from(organizationBusinessApplications)
      .where(eq(organizationBusinessApplications.organizationId, orgId))

  /**
   * A mode some published version actually carries, read from the database rather than hardcoded:
   * the seeded catalog is the only thing that knows which modes exist, and a hardcoded id would make
   * this suite fail for the wrong reason the day the catalog changes.
   */
  const anyPublishedMode = async () => {
    const [row] = await db
      .select({ modeId: businessApplicationVersionModes.modeId })
      .from(businessApplicationVersionModes)
      .innerJoin(
        businessApplicationVersions,
        eq(businessApplicationVersions.id, businessApplicationVersionModes.versionId)
      )
      .where(eq(businessApplicationVersions.status, "published"))
      .limit(1)
    if (!row) throw new Error("no published mode is seeded, so this test cannot run")
    return row.modeId
  }

  const planId = async (code: string) => {
    const [plan] = await db.select({ id: plans.id }).from(plans).where(eq(plans.code, code))
    if (!plan) throw new Error(`plan "${code}" is not seeded, so this test cannot run`)
    return plan.id
  }

  const subscriptionsOf = (orgId: string) =>
    db.select().from(subscriptions).where(eq(subscriptions.orgId, orgId))

  const snapshotOf = async (orgId: string) => {
    const [row] = await db
      .select()
      .from(organizationEntitlements)
      .where(eq(organizationEntitlements.orgId, orgId))
    return row
  }

  it("arrives trialing on the configured plan with the configured length", async () => {
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: null })
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const subs = await subscriptionsOf(org.id)
    expect(subs, "creation must start exactly one subscription").toHaveLength(1)
    expect(subs[0]!.planId).toBe(await planId("pro"))
    expect(subs[0]!.status, "the organization is trialing, not silently on the default plan").toBe("trialing")
    expect(subs[0]!.trialEndsAt).not.toBeNull()

    // The configured length, not the plan's own: 14 days from the subscription's creation.
    const days =
      (subs[0]!.trialEndsAt!.getTime() - subs[0]!.createdAt.getTime()) / 86_400_000
    expect(days).toBeGreaterThan(13.9)
    expect(days).toBeLessThan(14.1)
  })

  it("writes the snapshot after the subscription exists, not before it", async () => {
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: null })
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const [sub] = await subscriptionsOf(org.id)
    const snapshot = await snapshotOf(org.id)
    expect(snapshot, "R8: an organization always has a snapshot").toBeDefined()
    expect(
      snapshot!.computedAt.getTime(),
      "a snapshot written before the subscription would describe the fallback plan"
    ).toBeGreaterThanOrEqual(sub!.createdAt.getTime())
  })

  it("creates the subscription without a trial when the configured length is 0", async () => {
    await setDefaults({ defaultPlanCode: "pro", trialDays: 0, defaultAppMode: null })
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const subs = await subscriptionsOf(org.id)
    expect(subs).toHaveLength(1)
    expect(subs[0]!.status).toBe("created")
    expect(subs[0]!.trialEndsAt).toBeNull()
    expect(await snapshotOf(org.id)).toBeDefined()
  })

  it("falls back to the default-flagged plan when no plan is configured", async () => {
    await setDefaults({ defaultPlanCode: null, trialDays: 14, defaultAppMode: null })
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    expect(
      await subscriptionsOf(org.id),
      "clearing the plan is a state the admin screen allows, and it must not start anything"
    ).toHaveLength(0)
    expect(await snapshotOf(org.id), "the fallback path still owes the organization a snapshot").toBeDefined()
  })

  it("starts nothing when no admin has saved the setting, so #1039 keeps holding", async () => {
    // No row at all: this is the state of every environment until an admin saves one, and it has to
    // stay byte-identical to the behaviour before #1089. `loadNewOrgDefaults` answers with the
    // starter plan in that case, and consuming that answer would subscribe organizations to a plan
    // even where no plan carries the default flag.
    await db.delete(platformSettings).where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    expect(await subscriptionsOf(org.id), "an unsaved setting changes nothing").toHaveLength(0)
    expect(await snapshotOf(org.id)).toBeDefined()
  })

  it("starts nothing when the saved row no longer parses (#1039, second branch)", async () => {
    // A corrupt row is not an admin decision. The accessor falls back to the starter defaults for
    // display; the creation path must not, or a malformed value would subscribe every new
    // organization to the starter plan - the same hole as the no-row case, one branch over.
    await db
      .insert(platformSettings)
      .values({ key: NEW_ORG_DEFAULTS_SETTING_KEY, value: { defaultPlanCode: "pro", trialDays: "fourteen" } })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: { defaultPlanCode: "pro", trialDays: "fourteen" } },
      })
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    expect(await subscriptionsOf(org.id), "a row that does not parse starts nothing").toHaveLength(0)
    expect(await snapshotOf(org.id)).toBeDefined()
  })

  it("starts nothing for an owner who already used their trial (Q11)", async () => {
    // The first organization takes the configured trial and burns `trialUsedAt`. A second one cannot
    // have a trial, and a subscription with no trial has no period end: starting one would hand the
    // configured plan out for free and indefinitely, with nothing for the lifecycle sweep to end.
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: null })
    const owner = await createUser(t.app)
    const first = await createOrganization(owner)
    expect((await subscriptionsOf(first.id))[0]!.status).toBe("trialing")

    const second = await createOrganization(owner)
    expect(
      await subscriptionsOf(second.id),
      "an owner who used their trial does not get the configured plan for free"
    ).toHaveLength(0)
    expect(await snapshotOf(second.id), "the fallback path still owes the second organization a snapshot").toBeDefined()
  })

  it("assigns the configured default mode as the organization's first assignment (#1526)", async () => {
    const mode = await anyPublishedMode()
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: mode })
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const rows = await assignmentsOf(org.id)
    expect(rows, "exactly one assignment, the configured default").toHaveLength(1)
    const row = rows[0]!
    expect(row.source, "the configured default wrote it, not an admin and not the backfill").toBe("creation")
    expect(row.isPrimary, "a first assignment is the primary one").toBe(true)
    expect(row.status).toBe("active")
    expect(row.assignedBy, "no platform admin made this decision").toBeNull()
  })

  it("starts with no assignment when the default mode is null, which is the shipped default", async () => {
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: null })
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    expect(
      await assignmentsOf(org.id),
      "a null mode means the organization starts with none, and that must stay a no-op"
    ).toHaveLength(0)
  })

  it("keeps each organization's assignment to itself", async () => {
    const mode = await anyPublishedMode()
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: mode })
    const first = await createOrganization(await createUser(t.app))
    const second = await createOrganization(await createUser(t.app))

    const firstRows = await assignmentsOf(first.id)
    const secondRows = await assignmentsOf(second.id)
    expect(firstRows).toHaveLength(1)
    expect(secondRows).toHaveLength(1)
    expect(firstRows[0]!.organizationId).toBe(first.id)
    expect(secondRows[0]!.organizationId).toBe(second.id)
  })

  it("refuses a mode no published version carries, rather than guessing one", async () => {
    // Creation skips this case rather than failing a signup, so the refusal itself is proved here,
    // on the shared helper, where the reason is visible.
    const result = await publishedApplicationForMode(
      db as unknown as AssignmentTx,
      "00000000-0000-4000-8000-000000000000"
    )
    expect(result).toEqual({ ok: false, reason: "MODE_NOT_PUBLISHED" })
  })
})
