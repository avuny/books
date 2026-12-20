import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import {
  currencies,
  organizationEntitlementOverrides,
  organizationEntitlements,
  organizationInvitations,
  organizationUsers,
  organizations,
  platformInvites,
  timezones,
  users,
} from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"
import { db } from "../../db.js"
import { platformJobRegistry } from "./platform-job.jobs.js"
import {
  checkEntitlementDrift,
  cleanupInvites,
} from "./platform-job.maintenance.js"

/**
 * PAC9/SPEC 10 for the maintenance jobs: the drift check reports a mismatch and changes nothing,
 * and invite cleanup flips lapsed tenant invitations and deletes lapsed admin ones.
 */
const tag = `m${Date.now()}`
const NOW = new Date("2026-12-10T10:00:00Z")
const PAST = new Date("2026-11-01T00:00:00Z")
const SOON = new Date("2026-11-02T00:00:00Z")
let driftOrg = ""
let cleanOrg = ""
let overrideOrg = ""
let ownerOrgUserId = ""
const orgIds: string[] = []
const userIds: string[] = []
const platformInviteIds: string[] = []

const makeOrg = async (code: string) => {
  const [org] = await db
    .insert(organizations)
    .values({
      code,
      name: `Maint ${code}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning()
  orgIds.push(org!.id)
  return org!.id
}

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()

  const [owner] = await db
    .insert(users)
    .values({ name: "Owner", passwordHash: "x" })
    .returning()
  userIds.push(owner!.id)

  driftOrg = await makeOrg(`mdr${tag}`)
  cleanOrg = await makeOrg(`mcl${tag}`)
  overrideOrg = await makeOrg(`mov${tag}`)
  for (const orgId of [driftOrg, cleanOrg, overrideOrg]) {
    const [ou] = await db
      .insert(organizationUsers)
      .values({ orgId, userId: owner!.id, type: "owner", username: "owner" })
      .returning()
    if (orgId === driftOrg) ownerOrgUserId = ou!.id
  }

  // The clean organization gets a real stored snapshot.
  await recomputeEntitlements(db, cleanOrg, { now: NOW, cause: "test_seed" })

  // The drifted one gets a snapshot that no longer matches its inputs: one limit changed behind
  // the recompute's back, which is exactly what drift looks like in production.
  const stored = await recomputeEntitlements(db, driftOrg, {
    now: NOW,
    cause: "test_seed",
  })
  await db
    .update(organizationEntitlements)
    .set({
      resolved: {
        modules: stored.snapshot.modules,
        features: stored.snapshot.features,
        featureStates: stored.snapshot.featureStates,
        limits: { ...stored.snapshot.limits, "limit.users": 999 },
        accessState: stored.snapshot.accessState,
      },
    })
    .where(eq(organizationEntitlements.orgId, driftOrg))

  // An override that expires an hour after the snapshot is taken: between then and the next
  // hourly override.expiry run the stored snapshot still carries it, which is not drift.
  await db.insert(organizationEntitlementOverrides).values({
    orgId: overrideOrg,
    key: "limit.users",
    kind: "limit",
    value: 50,
    reason: "drift check fixture",
    expiresAt: new Date(NOW.getTime() + 3_600_000),
  })
  await recomputeEntitlements(db, overrideOrg, { now: NOW, cause: "test_seed" })

  // Tenant invitations: one lapsed and pending, one still live.
  await db.insert(organizationInvitations).values([
    {
      orgId: driftOrg,
      identifier: `lapsed${tag}@m.example`,
      invitedBy: ownerOrgUserId,
      tokenHash: `t-lapsed-${tag}`,
      expiresAt: SOON,
      createdAt: PAST,
      lastSentAt: PAST,
    },
    {
      orgId: driftOrg,
      identifier: `live${tag}@m.example`,
      invitedBy: ownerOrgUserId,
      tokenHash: `t-live-${tag}`,
      // Both dates are relative to this file's fixed clock, never to the wall clock (#1879).
      // The expiry used to be the literal `new Date("2026-12-20T00:00:00Z")`, which was in the
      // future when it was written and went into the past at 00:00 UTC on 2026-12-20: from then
      // on `createdAt` (left to its default of now) was later than `expiresAt`, so the row broke
      // `ck_org_invitation_expiry` before the test could run. An hour past NOW is live for the
      // assertion and cannot rot.
      createdAt: PAST,
      expiresAt: new Date(NOW.getTime() + 3_600_000),
    },
  ])

  // Admin invitations: one lapsed and unaccepted, one accepted before it lapsed.
  const adminRows = await db
    .insert(platformInvites)
    .values([
      {
        email: `lapsed${tag}@m.example`,
        roleIds: ["00000000-0000-0000-0000-000000000001"],
        tokenHash: `p-lapsed-${tag}`,
        expiresAt: SOON,
        createdAt: PAST,
      },
      {
        email: `taken${tag}@m.example`,
        roleIds: ["00000000-0000-0000-0000-000000000001"],
        tokenHash: `p-taken-${tag}`,
        expiresAt: SOON,
        createdAt: PAST,
        acceptedAt: PAST,
      },
    ])
    .returning({ id: platformInvites.id })
  for (const r of adminRows) platformInviteIds.push(r.id)
})

afterAll(async () => {
  await db
    .delete(organizationInvitations)
    .where(eq(organizationInvitations.orgId, driftOrg))
  await db
    .delete(platformInvites)
    .where(eq(platformInvites.tokenHash, `p-lapsed-${tag}`))
  await db
    .delete(platformInvites)
    .where(eq(platformInvites.tokenHash, `p-taken-${tag}`))
  for (const orgId of orgIds) {
    await db
      .delete(organizationEntitlementOverrides)
      .where(eq(organizationEntitlementOverrides.orgId, orgId))
    await db
      .delete(organizationEntitlements)
      .where(eq(organizationEntitlements.orgId, orgId))
    await db.delete(organizationUsers).where(eq(organizationUsers.orgId, orgId))
    await db.delete(organizations).where(eq(organizations.id, orgId))
  }
  for (const id of userIds) await db.delete(users).where(eq(users.id, id))
})

describe("entitlement.drift_check", () => {
  it("reports the organization whose stored snapshot no longer matches, and leaves it alone", async () => {
    const report = await checkEntitlementDrift(db, NOW)
    const hit = report.drifted.find((d) => d.orgId === driftOrg)
    expect(hit).toBeTruthy()
    expect(hit!.code).toBe(`mdr${tag}`)
    expect(report.drifted.some((d) => d.orgId === cleanOrg)).toBe(false)
    expect(report.checked).toBeGreaterThanOrEqual(2)

    // Nothing was repaired: the stale limit is still stored.
    const [row] = await db
      .select()
      .from(organizationEntitlements)
      .where(eq(organizationEntitlements.orgId, driftOrg))
    const stored = row!.resolved as { limits: Record<string, number> }
    expect(stored.limits["limit.users"]).toBe(999)
  })

  it("does not call a snapshot drift when an override lapsed since it was computed", async () => {
    // Two hours later the override is past its expiry, but the hourly override.expiry job has not
    // removed it yet. Recomputing at the run's time would differ; at the snapshot's own time it
    // does not, so the organization is not reported.
    const report = await checkEntitlementDrift(
      db,
      new Date(NOW.getTime() + 2 * 3_600_000)
    )
    expect(report.drifted.some((d) => d.orgId === overrideOrg)).toBe(false)
  })

  it("reports nothing for an organization whose snapshot is current", async () => {
    const report = await checkEntitlementDrift(db, NOW)
    expect(report.drifted.some((d) => d.orgId === cleanOrg)).toBe(false)
  })
})

describe("invite.cleanup", () => {
  it("expires a lapsed pending tenant invitation and leaves a live one pending", async () => {
    await cleanupInvites(db, NOW)
    const rows = await db
      .select({
        tokenHash: organizationInvitations.tokenHash,
        status: organizationInvitations.status,
      })
      .from(organizationInvitations)
      .where(eq(organizationInvitations.orgId, driftOrg))
    const byToken = Object.fromEntries(rows.map((r) => [r.tokenHash, r.status]))
    expect(byToken[`t-lapsed-${tag}`]).toBe("expired")
    expect(byToken[`t-live-${tag}`]).toBe("pending")
  })

  it("deletes a lapsed admin invitation but keeps one that was accepted", async () => {
    await cleanupInvites(db, NOW)
    const rows = await db
      .select({ id: platformInvites.id })
      .from(platformInvites)
      .where(and(eq(platformInvites.email, `taken${tag}@m.example`)))
    expect(rows).toHaveLength(1)
    const gone = await db
      .select({ id: platformInvites.id })
      .from(platformInvites)
      .where(eq(platformInvites.email, `lapsed${tag}@m.example`))
    expect(gone).toHaveLength(0)
  })

  it("changes nothing on a second run", async () => {
    // The handler works over the whole table, so the assertion stays on this fixture's rows:
    // a concurrent suite may add a lapsed invitation of its own between the two runs.
    await cleanupInvites(db, NOW)
    const rows = await db
      .select({
        tokenHash: organizationInvitations.tokenHash,
        status: organizationInvitations.status,
      })
      .from(organizationInvitations)
      .where(eq(organizationInvitations.orgId, driftOrg))
    const byToken = Object.fromEntries(rows.map((r) => [r.tokenHash, r.status]))
    expect(byToken[`t-lapsed-${tag}`]).toBe("expired")
    expect(byToken[`t-live-${tag}`]).toBe("pending")
  })
})

describe("registry", () => {
  it("registers both jobs so the admin app lists them", () => {
    expect(platformJobRegistry.has("entitlement.drift_check")).toBe(true)
    expect(platformJobRegistry.has("invite.cleanup")).toBe(true)
  })
})
