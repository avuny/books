import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import {
  businessApplicationModes,
  businessApplicationVersionModes,
  businessApplicationVersions,
  businessApplications,
  organizationBusinessApplications,
  rolePermissions,
  roles,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createTestApp,
  createUserWithOrganization,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"
import {
  applyModeAccessBackfill,
  preflightModeAccessBackfill,
} from "./role.mode-access.seed.js"

/**
 * #735 criterion 7: the mode-access backfill is dry-run first, idempotent, and refuses to write
 * anything when a role would exceed the statement cap.
 *
 * The pure planner is pinned in `role.mode-access.spec.ts`. What only a real database can show is
 * the pair of properties the criterion is actually about: a dry run writes nothing, and a second
 * apply finds nothing left to add. Both are asserted here against a role this test creates, with
 * every count scoped to that role so the rest of the test database cannot affect the result.
 *
 * #625 slice 3 (G5-2): the organization is staged with an assigned application whose only
 * mode is `inventory`, so the loader's catalog join is exercised end to end — the inventory
 * role is granted, and a second role that reaches only the unassigned `sales` mode is not.
 */
describe("mode-access backfill (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let orgId: string
  let roleId: string
  let unassignedRoleId: string

  /** Statements this role carries right now, straight from the table. */
  async function statementCount() {
    const rows = await db
      .select({ id: rolePermissions.id })
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, roleId))
    return rows.length
  }

  beforeAll(async () => {
    t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)
    orgId = org.id

    // Isolate the catalog this file stages (#625 cure, dev `80b6e357` red): organization
    // creation assigns the configured default application when a seed file has already
    // run in this shard database, and that application's modes (including `sales`) then
    // leak into this organization's catalog — the unassigned probe below was planned a
    // `sales` grant on the dev subset shard, where seed files ran first, while the PR
    // head's shard had no seeded default and stayed green. Clearing the creation-time
    // assignments makes the staged assignment the organization's whole catalog on every
    // shard composition.
    await db
      .delete(organizationBusinessApplications)
      .where(eq(organizationBusinessApplications.organizationId, orgId))

    const [role] = await db
      .insert(roles)
      .values({ orgId, name: "Backfill probe (slice 2)" })
      .returning()
    roleId = role!.id

    // A collection-level grant that opens the inventory workspace today, so the planner has exactly
    // one mode to propose for this role.
    await db.insert(rolePermissions).values({
      roleId,
      effect: "allow",
      resource: "item",
      action: "read",
      resourceId: "*",
    })

    // Stage the organization's assigned catalog: one active application, pinned published
    // version, whose only mode is `inventory` (#625 slice 3, G5-2).
    const [application] = await db
      .insert(businessApplications)
      .values({
        key: `backfill-probe-${uniqueId()}`,
        labelEn: "Backfill probe",
        labelAr: "Backfill probe",
        descriptionEn: "Backfill probe",
        descriptionAr: "Backfill probe",
        icon: "box",
      })
      .returning()
    const [version] = await db
      .insert(businessApplicationVersions)
      .values({
        applicationId: application!.id,
        status: "published",
        versionNumber: 1,
        publishedAt: new Date(),
      })
      .returning()
    const [mode] = await db
      .insert(businessApplicationModes)
      .values({ applicationId: application!.id, key: "inventory" })
      .returning()
    await db.insert(businessApplicationVersionModes).values({
      versionId: version!.id,
      modeId: mode!.id,
      labelEn: "Inventory",
      labelAr: "Inventory",
      icon: "box",
      sortOrder: 0,
      isDefault: true,
    })
    await db.insert(organizationBusinessApplications).values({
      organizationId: orgId,
      applicationId: application!.id,
      pinnedVersionId: version!.id,
      isPrimary: false,
      status: "active",
    })

    // A role that reaches only `sales`, which this organization is not assigned: the
    // backfill must leave it ungranted and say why in the plan notes.
    const [unassignedRole] = await db
      .insert(roles)
      .values({ orgId, name: "Backfill unassigned probe (slice 3)" })
      .returning()
    unassignedRoleId = unassignedRole!.id
    await db.insert(rolePermissions).values({
      roleId: unassignedRoleId,
      effect: "allow",
      resource: "sales_invoice",
      action: "read",
      resourceId: "*",
    })
  })

  it("plans an addition for this role and writes nothing on a dry run", async () => {
    const before = await statementCount()
    expect(before).toBe(1)

    const plan = await preflightModeAccessBackfill(db)
    const mine = plan.roles.find((r) => r.roleId === roleId)
    expect(mine).toBeDefined()
    expect(mine!.additions.map((a) => a.resourceId)).toEqual(["inventory"])

    const dry = await applyModeAccessBackfill(db, { apply: false })
    // Scoped to this role on purpose, for the same reason the second case is: the backfill plans
    // over every custom role in the database and vitest runs files in parallel against one shard
    // database, so a global `blocked`/`rolesChanged`/`statementsAdded` would be asserting about
    // other tests' roles and could fail for a reason that has nothing to do with the dry run.
    // (`rolesChanged`/`statementsAdded` are 0 by construction on a dry run, so the table checks
    // below are what actually prove nothing was written.)
    const mineDry = dry.plan.roles.find((r) => r.roleId === roleId)
    expect(mineDry!.capExceeded).toBe(false)
    expect(mineDry!.additions.map((a) => a.resourceId)).toEqual(["inventory"])
    expect(await statementCount()).toBe(before)
    const modeRows = await db
      .select({ id: rolePermissions.id })
      .from(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.resource, "mode"),
          eq(rolePermissions.action, "access")
        )
      )
    expect(modeRows).toEqual([])

    const unassigned = plan.roles.find((r) => r.roleId === unassignedRoleId)
    expect(unassigned).toBeDefined()
    expect(unassigned!.additions).toEqual([])
    expect(unassigned!.notes).toContain(
      "sales: not in the organization's assigned catalog, left ungranted"
    )
  })

  it("applies once, and a second run finds nothing to add", async () => {
    const first = await applyModeAccessBackfill(db, { apply: true })
    expect(first.plan.roles.find((r) => r.roleId === roleId)!.capExceeded).toBe(
      false
    )
    expect(first.statementsAdded).toBeGreaterThan(0)
    expect(await statementCount()).toBe(2)

    const stored = await db
      .select()
      .from(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.resource, "mode"),
          eq(rolePermissions.action, "access")
        )
      )
    expect(stored.map((s) => s.resourceId)).toEqual(["inventory"])
    expect(stored.every((s) => s.effect === "allow")).toBe(true)

    // Scoped to this role on purpose: the backfill runs over every custom role in the database and
    // vitest runs files in parallel, so a global "nothing to add" would be asserting about other
    // tests' roles too. For this role the claim is exact.
    const replanned = await preflightModeAccessBackfill(db)
    const mineAgain = replanned.roles.find((r) => r.roleId === roleId)
    expect(mineAgain!.additions).toEqual([])
    expect(mineAgain!.capExceeded).toBe(false)

    const second = await applyModeAccessBackfill(db, { apply: true })
    expect(
      second.plan.roles.find((r) => r.roleId === roleId)!.capExceeded
    ).toBe(false)
    expect(await statementCount()).toBe(2)

    // The unassigned-mode role was never granted anything, on either apply.
    const unassignedRows = await db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, unassignedRoleId))
    expect(unassignedRows).toHaveLength(1)
    expect(unassignedRows[0]!.resource).toBe("sales_invoice")
  })
})
