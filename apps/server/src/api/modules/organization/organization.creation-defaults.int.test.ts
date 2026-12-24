import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { eq, sql } from "drizzle-orm"
import {
  accountMappings,
  accounts,
  appTypes,
  businessApplicationModes,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModes,
  businessApplicationVersionSections,
  businessApplicationVersions,
  businessApplications,
  assignFirstOrganizationApplication,
  organizationBusinessApplications,
  organizationEntitlements,
  organizations,
  plans,
  platformSettings,
  publishedApplicationForMode,
  subscriptions,
  type AssignmentTx,
} from "@avuny/db"
import { MODE_IDS, type ModeWorkspaceResponse } from "@avuny/contracts"
import { logger } from "@avuny/logger"
import { BA_GENERAL_BUSINESS_KEY } from "@avuny/contracts/platform-admin"
import { NEW_ORG_DEFAULTS_SETTING_KEY } from "@avuny/entitlements"
import {
  createOrganization,
  createTestApp,
  createUser,
  expectOk,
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
 * These tests drive the real HTTP route. Most configure `pro` explicitly, which since #1919 is also
 * the shipped starting plan - the tests that care about the shipped default delete the row instead,
 * because a configured value must never be what proves the shipped one.
 *
 * The platform settings row is global, so it is removed after every test. A test that leaves it
 * behind would hand every organization created by a concurrently running suite a subscription it
 * did not expect.
 */
describe("organization creation consumes the new-organization defaults (integration, #1089)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  /**
   * Fixtures this file creates (application, mode, version); removed in dependency order after every
   * test. Leftovers would matter: `publishedApplicationForMode` picks the newest published version
   * carrying a mode, so a stale fixture would make the assertion on the application id flaky.
   */
  const fixtures: { app: string; mode: string; version: string; section?: string }[] = []

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  afterEach(async () => {
    await db.delete(platformSettings).where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    for (const f of fixtures.splice(0)) {
      await db
        .delete(organizationBusinessApplications)
        .where(eq(organizationBusinessApplications.applicationId, f.app))
      if (f.section) {
        await db
          .delete(businessApplicationVersionModuleAssignments)
          .where(eq(businessApplicationVersionModuleAssignments.versionSectionId, f.section))
        await db
          .delete(businessApplicationVersionSections)
          .where(eq(businessApplicationVersionSections.id, f.section))
      }
      await db
        .delete(businessApplicationVersionModes)
        .where(eq(businessApplicationVersionModes.versionId, f.version))
      await db
        .delete(businessApplicationVersions)
        .where(eq(businessApplicationVersions.id, f.version))
      await db.delete(businessApplicationModes).where(eq(businessApplicationModes.id, f.mode))
      await db.delete(businessApplications).where(eq(businessApplications.id, f.app))
    }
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
   * A published application version carrying one real mode, created here rather than assumed: the
   * integration database seeds no business-application catalog, so a test that read one would fail
   * for a reason that has nothing to do with organization creation. The mode key is a real
   * `MODE_IDS` entry, because that is what the configured default holds.
   */
  const publishMode = async (appTypeId: string | null = null) => {
    const suffix = Math.random().toString(36).slice(2, 10)
    const [app] = await db
      .insert(businessApplications)
      .values({
        key: `it-${suffix}`,
        labelEn: "IT application",
        labelAr: "IT application",
        descriptionEn: "fixture",
        descriptionAr: "fixture",
        icon: "box",
        status: "active",
        appTypeId,
      })
      .returning({ id: businessApplications.id })
    const [mode] = await db
      .insert(businessApplicationModes)
      .values({ applicationId: app!.id, key: MODE_IDS[0] })
      .returning({ id: businessApplicationModes.id })
    const [version] = await db
      .insert(businessApplicationVersions)
      .values({ applicationId: app!.id, versionNumber: 1, status: "published" })
      .returning({ id: businessApplicationVersions.id })
    await db.insert(businessApplicationVersionModes).values({
      versionId: version!.id,
      modeId: mode!.id,
      labelEn: "Mode",
      labelAr: "Mode",
      icon: "box",
      sortOrder: 1,
    })
    fixtures.push({ app: app!.id, mode: mode!.id, version: version!.id })
    return { modeId: MODE_IDS[0] as string, applicationId: app!.id, versionId: version!.id }
  }

  /**
   * A published application under a chosen key, with one real mode. The integration database seeds
   * no business-application catalog, so a test that read the shipped General Business application
   * would fail for a reason that has nothing to do with organization creation; this publishes one
   * under the key the shipped default names (#1785).
   */
  const publishApplication = async (key: string) => {
    const [app] = await db
      .insert(businessApplications)
      .values({
        key,
        labelEn: "IT application",
        labelAr: "IT application",
        descriptionEn: "fixture",
        descriptionAr: "fixture",
        icon: "box",
        status: "active",
      })
      .returning({ id: businessApplications.id })
    const [mode] = await db
      .insert(businessApplicationModes)
      .values({ applicationId: app!.id, key: MODE_IDS[0] })
      .returning({ id: businessApplicationModes.id })
    const [version] = await db
      .insert(businessApplicationVersions)
      .values({ applicationId: app!.id, versionNumber: 1, status: "published" })
      .returning({ id: businessApplicationVersions.id })
    const [versionMode] = await db
      .insert(businessApplicationVersionModes)
      .values({
        versionId: version!.id,
        modeId: mode!.id,
        labelEn: "Mode",
        labelAr: "Mode",
        icon: "box",
        sortOrder: 1,
        isDefault: true,
      })
      .returning({ id: businessApplicationVersionModes.id })
    // A section with one destination the shipped starter plan entitles (`general.items` is an
    // inventory destination and the starter plan includes inventory), so the workspace response
    // the mode switcher reads can offer this mode. A mode with no surviving section is filtered
    // out of `availableModes` however correct the assignment row is (#1854).
    const [section] = await db
      .insert(businessApplicationVersionSections)
      .values({
        versionModeId: versionMode!.id,
        key: "catalog",
        labelEn: "Catalog",
        labelAr: "Catalog",
        icon: "box",
        sortOrder: 1,
      })
      .returning({ id: businessApplicationVersionSections.id })
    await db.insert(businessApplicationVersionModuleAssignments).values({
      versionSectionId: section!.id,
      moduleKey: "general.items",
      sortOrder: 1,
    })
    fixtures.push({ app: app!.id, mode: mode!.id, version: version!.id, section: section!.id })
    return { applicationId: app!.id, versionId: version!.id }
  }

  /**
   * An app type for the creation coupling (#1772). One row for the file, never deleted: organizations
   * created here keep pointing at it and the foreign key is `restrict`, so a cleanup would fail on
   * rows this file does not own. A leftover type is inert - nothing resolves a type by name.
   */
  let appTypeId = ""
  beforeAll(async () => {
    const suffix = Math.random().toString(36).slice(2, 10)
    const [row] = await db
      .insert(appTypes)
      .values({ key: `it-type-${suffix}`, nameEn: "IT type", nameAr: "IT type" })
      .returning({ id: appTypes.id })
    appTypeId = row!.id
  })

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

  it("comes out of creation able to post: a chart of accounts and its default mappings (#1552)", async () => {
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const accountRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(accounts)
      .where(eq(accounts.orgId, org.id))
    const mappingRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(accountMappings)
      .where(eq(accountMappings.orgId, org.id))
    const accountCount = accountRows[0]?.count ?? 0
    const mappingCount = mappingRows[0]?.count ?? 0

    // Without these, every posting document in the organization fails on a missing mapping, and a
    // goods receipt - the only route to a vendor bill - fails with it (#1552).
    expect(accountCount, "a new organization must have its chart of accounts").toBeGreaterThan(0)
    expect(mappingCount, "a new organization must have its default account mappings").toBeGreaterThan(0)
  })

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

  it("subscribes to the shipped default when no admin has saved the setting (#1736, #1785)", async () => {
    // No row at all: the state of every environment until an admin saves one, and the state of the
    // clone in #1785. `loadNewOrgDefaults` answers with the shipped default there, and consuming that
    // answer is now the point rather than the hazard. With #1736 an organization with no subscription
    // resolves with no modules, so a creation path that declined to subscribe would hand every new
    // organization an empty product. What #1039 forbids is the *configured* plan being handed out
    // where no admin chose it, so the assertion is that the organization lands on the shipped default
    // and never on the plan this file configures.
    await db.delete(platformSettings).where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const subs = await subscriptionsOf(org.id)
    expect(subs, "a new organization always has a subscription, or it has no modules").toHaveLength(1)
    expect(subs[0]!.planId, "the shipped default, not the plan a test configured").toBe(await planId("pro"))
    expect(subs[0]!.status, "the shipped default is a trial, so it starts trialing").toBe("trialing")
    expect(subs[0]!.trialEndsAt, "and it carries the plan's own trial length").not.toBeNull()
    expect(await snapshotOf(org.id)).toBeDefined()
  })

  it("lands a new organization on Pro with its 14-day trial, so a first sale is possible (#1919)", async () => {
    // A fleet default from #2012, not an owner ruling: a new organisation lands on Pro with a 14-day
    // trial. The owner's direction, 8 Dec, is that the plan a trial is on and its length are
    // configured in platform admin; this is the shipped default that setting resolves to when no
    // admin has saved a row. It used to land on the plan flagged `isDefaultForNewOrgs` - Free - so
    // with a configured trial length it started a trial of Free: sales off, no Sales mode, no first
    // sale.
    await db.delete(platformSettings).where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const [sub] = await subscriptionsOf(org.id)
    expect(sub, "a new organization always has a subscription").toBeDefined()
    expect(sub!.planId, "the starting plan is Pro").toBe(await planId("pro"))
    expect(sub!.status).toBe("trialing")
    const days = (sub!.trialEndsAt!.getTime() - sub!.createdAt.getTime()) / 86_400_000
    expect(days, "Pro's own trial length, not a number copied from elsewhere").toBeGreaterThan(13.9)
    expect(days).toBeLessThan(14.1)

    const snapshot = await snapshotOf(org.id)
    const modules = (
      snapshot!.resolved as {
        modules?: Record<string, { state: string; entitled: boolean }>
      }
    ).modules
    // Entitled, not necessarily switched on: a module the plan includes starts `off` and the admin
    // turns it on. What #1919 is about is the step before that - on Free `sales` was `locked`, so the
    // Sales mode was not offered at all and there was nothing to switch on.
    expect(modules?.sales?.entitled, "sales is included by the starting plan").toBe(true)
    expect(modules?.sales?.state, "and not locked").not.toBe("locked")
  })

  it("warns when a saved row disagrees with the shipped default (#1919)", async () => {
    // The state QA found: a saved `org.defaults` row saying free + 14 days. The row outranks the
    // shipped default by design, so code cannot fix that environment - but silence would make a
    // corrected creation path look like a failed one there. The warning names both plans at the
    // moment the row decides the outcome.
    await setDefaults({ defaultPlanCode: "free", trialDays: 14, defaultAppMode: null })
    const warn = vi.spyOn(logger, "warn")
    try {
      const owner = await createUser(t.app)
      const org = await createOrganization(owner)
      const [sub] = await subscriptionsOf(org.id)
      expect(sub!.planId, "the saved row still wins, as it must").toBe(await planId("free"))

      const call = warn.mock.calls.find(
        ([fields]) =>
          (fields as { event?: string }).event === "organization.saved_defaults_override"
      )
      expect(call, "the override is reported, not silent").toBeDefined()
      expect(call![0]).toMatchObject({
        savedPlanCode: "free",
        shippedPlanCode: "pro",
        trialDays: 14,
      })
    } finally {
      warn.mockRestore()
    }
  })

  it("falls back to the shipped default when the saved row no longer parses (#1039, #1736)", async () => {
    // A corrupt row is not an admin decision, so it must not hand out the plan it names - that is
    // #1039's hole, and it stays closed. What it falls back to is the shipped default, because the
    // alternative under #1736 is an organization with no subscription and therefore no modules.
    await db
      .insert(platformSettings)
      .values({ key: NEW_ORG_DEFAULTS_SETTING_KEY, value: { defaultPlanCode: "pro", trialDays: "fourteen" } })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: { defaultPlanCode: "pro", trialDays: "fourteen" } },
      })
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const subs = await subscriptionsOf(org.id)
    expect(subs, "a corrupt row still leaves the organization on something").toHaveLength(1)
    expect(subs[0]!.planId, "the shipped default, never the plan the corrupt row names").toBe(await planId("pro"))
    expect(subs[0]!.status, "and it is the shipped default's trial").toBe("trialing")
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
    const secondSubs = await subscriptionsOf(second.id)
    // Since #1919 "start nothing" would leave a second organization with no plan modules at all,
    // because the shipped default is now a paid plan whose trial this owner has already used. It
    // lands on the fallback plan with no trial instead: never the configured plan for free, and
    // never an empty product either.
    expect(secondSubs, "one subscription on the fallback plan, not the configured one").toHaveLength(1)
    expect(secondSubs[0]!.planId, "not the configured plan").toBe(await planId("free"))
    expect(secondSubs[0]!.status, "and no trial").toBe("created")
    expect(secondSubs[0]!.trialEndsAt).toBeNull()
    expect(await snapshotOf(second.id), "the fallback path still owes the second organization a snapshot").toBeDefined()
  })

  it("assigns the configured default mode as the organization's first assignment (#1526)", async () => {
    const { modeId, applicationId, versionId } = await publishMode()
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: modeId })
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const rows = await assignmentsOf(org.id)
    expect(rows, "exactly one assignment, the configured default").toHaveLength(1)
    const row = rows[0]!
    expect(row.source, "the configured default wrote it, not an admin and not the backfill").toBe("creation")
    expect(row.isPrimary, "a first assignment is the primary one").toBe(true)
    expect(row.status).toBe("active")
    expect(row.assignedBy, "no platform admin made this decision").toBeNull()
    expect(row.applicationId, "the application the configured mode belongs to").toBe(applicationId)
    expect(row.pinnedVersionId, "pinned to the published version that carries it").toBe(versionId)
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
    const { modeId } = await publishMode()
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: modeId })
    const first = await createOrganization(await createUser(t.app))
    const second = await createOrganization(await createUser(t.app))

    const firstRows = await assignmentsOf(first.id)
    const secondRows = await assignmentsOf(second.id)
    expect(firstRows).toHaveLength(1)
    expect(secondRows).toHaveLength(1)
    expect(firstRows[0]!.organizationId).toBe(first.id)
    expect(secondRows[0]!.organizationId).toBe(second.id)
  })

  it("gives the new organization the type of the application it was assigned (#1772)", async () => {
    const { modeId } = await publishMode(appTypeId)
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: modeId })
    const org = await createOrganization(await createUser(t.app))

    const [row] = await db
      .select({ appTypeId: organizations.appTypeId })
      .from(organizations)
      .where(eq(organizations.id, org.id))
    expect(
      row!.appTypeId,
      "creation copies the application's type, so no organization comes out holding an application and no type"
    ).toBe(appTypeId)
  })

  it("leaves the new organization untyped when the application is untyped, and warns (#1772, #1965)", async () => {
    const { modeId, applicationId } = await publishMode(null)
    await setDefaults({ defaultPlanCode: "pro", trialDays: 14, defaultAppMode: modeId })
    const warn = vi.spyOn(logger, "warn")
    try {
      const org = await createOrganization(await createUser(t.app))

      const [row] = await db
        .select({ appTypeId: organizations.appTypeId })
        .from(organizations)
        .where(eq(organizations.id, org.id))
      expect(
        row!.appTypeId,
        "an unclassified application leaves the organization unclassified: null means not classified yet"
      ).toBeNull()
      expect(
        await assignmentsOf(org.id),
        "the assignment still lands: only the type is missing"
      ).toHaveLength(1)
      // Not silently (#1965): the warning is the trace that distinguishes an unclassified
      // application from a creation path that never adopted a type.
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          event: "organization.default_application_untyped",
          orgId: org.id,
          applicationId,
        }),
        expect.any(String)
      )
    } finally {
      warn.mockRestore()
    }
  })

  it("refuses a mode no published version carries, rather than guessing one", async () => {
    // Creation skips this case rather than failing a signup, so the refusal itself is proved here,
    // on the shared helper, where the reason is visible.
    const result = await publishedApplicationForMode(
      db as unknown as AssignmentTx,
      "no-mode-carries-this-key"
    )
    expect(result).toEqual({ ok: false, reason: "MODE_NOT_PUBLISHED" })
  })
  it("assigns the shipped default application when nothing is configured (#1785)", async () => {
    // The state of every database where the platform admin screen was never opened, and the state a
    // brand-new customer's organization lands in. Without this the organization opens with no modes
    // and no switcher: the shell is there and there is nothing to switch between.
    const { applicationId, versionId } = await publishApplication(BA_GENERAL_BUSINESS_KEY)
    await db.delete(platformSettings).where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const rows = await assignmentsOf(org.id)
    expect(rows, "a brand-new organization has something to open").toHaveLength(1)
    expect(rows[0]).toMatchObject({
      applicationId,
      pinnedVersionId: versionId,
      status: "active",
      isPrimary: true,
      source: "creation",
    })

    // The switcher lists the modes the pinned version carries, so the assignment is only worth
    // anything if that version has one.
    const modes = await db
      .select({ id: businessApplicationVersionModes.id })
      .from(businessApplicationVersionModes)
      .where(eq(businessApplicationVersionModes.versionId, versionId))
    expect(modes.length, "the assigned version carries a mode").toBeGreaterThan(0)

    // An assignment decides what appears, never what is entitled (owner's rule, 5 Dec 2026): the
    // snapshot is still the plan's, and nothing was granted by assigning an application.
    expect(await snapshotOf(org.id), "the snapshot still comes from the plan").toBeDefined()
  })

  it("does not double-assign when the same organization is assigned again (#1785)", async () => {
    const { applicationId, versionId } = await publishApplication(BA_GENERAL_BUSINESS_KEY)
    await db.delete(platformSettings).where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)
    const [first] = await assignmentsOf(org.id)

    const again = await db.transaction((tx) =>
      assignFirstOrganizationApplication(tx, { organizationId: org.id, applicationId, versionId })
    )
    expect(again.id, "the existing row, not a second one").toBe(first!.id)
    expect(await assignmentsOf(org.id)).toHaveLength(1)
  })

  it("comes up on the default mode through the workspace the switcher reads (#1854)", async () => {
    // The done-when in one pass, on the real route with no `org.defaults` row: the same
    // `POST /organizations` a direct API caller makes (the form sends no mode field either) must
    // produce the assignment row, the shipped starter subscription, and a workspace response whose
    // `availableModes` - the only thing the mode switcher renders from - offers the default mode.
    // Asserting the assignment row alone is what let an organization with a row but no switcher,
    // or no row at all, pass unnoticed.
    const { applicationId, versionId } = await publishApplication(BA_GENERAL_BUSINESS_KEY)
    await db.delete(platformSettings).where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    const owner = await createUser(t.app)
    const org = await createOrganization(owner)

    const rows = await assignmentsOf(org.id)
    expect(rows, "exactly one assignment, written at creation").toHaveLength(1)
    expect(rows[0]).toMatchObject({
      applicationId,
      pinnedVersionId: versionId,
      status: "active",
      isPrimary: true,
      source: "creation",
    })

    const subs = await subscriptionsOf(org.id)
    expect(subs, "the shipped starter subscription, same as the form path").toHaveLength(1)
    expect(subs[0]!.planId).toBe(await planId("pro"))
    expect(subs[0]!.status).toBe("trialing")

    const workspace = expectOk(
      await owner.api.get<ModeWorkspaceResponse>(`/organizations/${org.id}/workspace`),
      200
    )
    expect(
      workspace.availableModes.length,
      "the switcher renders only when availableModes is non-empty"
    ).toBeGreaterThan(0)
    const defaultMode = workspace.availableModes.find((mode) => mode.isDefault)
    expect(defaultMode?.modeId, "the default mode is offered").toBe(MODE_IDS[0])
    expect(workspace.selectedModeId, "and it is the mode the organization opens on").toBe(
      MODE_IDS[0]
    )
  })

  it("warns, and still creates, when the shipped default application does not resolve (#1854)", async () => {
    // The unseeded-stack state behind #1854: no `org.defaults` row and no published General
    // Business. Creation must not fail on a misconfigured default, but the skip must not be
    // silent either - the warning is the only trace that distinguishes this state from an
    // organization that was assigned and then filtered out of the workspace.
    await db.delete(platformSettings).where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    const warn = vi.spyOn(logger, "warn")
    try {
      const owner = await createUser(t.app)
      const org = await createOrganization(owner)

      expect(await assignmentsOf(org.id), "nothing to assign, so no row").toHaveLength(0)
      const subs = await subscriptionsOf(org.id)
      expect(subs, "creation still succeeds and subscribes").toHaveLength(1)
      expect(subs[0]!.status, "the shipped default is a trial since #1919").toBe("trialing")
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          event: "organization.default_application_unresolved",
          orgId: org.id,
          defaultApplicationKey: BA_GENERAL_BUSINESS_KEY,
          reason: "APPLICATION_NOT_PUBLISHED",
        }),
        expect.any(String)
      )
    } finally {
      warn.mockRestore()
    }
  })
})
