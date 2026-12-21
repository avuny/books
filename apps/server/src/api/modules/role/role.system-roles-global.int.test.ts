import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { ROLE_MAX_STATEMENTS, SYSTEM_ROLES } from "@avuny/contracts"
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
import { syncSystemRoles } from "./role.seed.js"

/**
 * #625 slice 3, criterion 5: global system roles remain global, and role migration is
 * reviewed and safe. TEST-PLAN §5 names the proof — "no tenant-specific mode rows added
 * to roles where org_id is null" — and until this file it did not exist as a test
 * (`syncSystemRoles` had no dedicated test file; the backfill tests never looked at a
 * global role).
 *
 * What runs here, against a real database, in order:
 *  1. a tenant-specific mode statement and an extra business statement are planted on a
 *     global role, a historical mode statement and a stale (registry-removed) statement
 *     on a custom role, then `syncSystemRoles` runs: every `org_id IS NULL` role must
 *     exactly match its `SYSTEM_ROLES` definition, the historical mode statement must
 *     survive, and the stale statement must be deleted (G5-3, pinned as intended);
 *  2. the mode-access backfill runs twice: the custom role gains its assigned mode
 *     exactly once, global roles are untouched, the second run adds nothing;
 *  3. a cap-breaching custom role blocks every backfill write, including another
 *     role's, until it is removed.
 *
 * Assertions are scoped to the roles this file creates or to the named system roles:
 * the backfill and the seed both run fleet-wide and vitest runs files in parallel
 * against one shard database, so global counts would assert about other tests' rows.
 * The one deliberate exception is the cap case, which is exactly a fleet-wide refusal;
 * the cap role exists only inside that case and is deleted in a `finally`. The file is
 * listed `exclusive` in `int-shard-plan.json`, so CI runs it alone before shard 1's
 * files and no concurrent file observes the planted global statement or the cap window.
 */
describe("global system roles (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let orgId: string
  let customRoleId: string
  const run = uniqueId()
  const tenantModeId = `tenant-only-${run}`
  const historicalModeId = `historical-${run}`
  const staleResource = `removed_probe_${run}`

  const keyOf = (s: {
    effect: string
    resource: string
    action: string
    resourceId: string
  }) => `${s.effect}|${s.resource}|${s.action}|${s.resourceId}`

  async function statementsOf(roleId: string) {
    const rows = await db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, roleId))
    return rows.map(keyOf).sort()
  }

  /** Every named system role's stored statements must equal its definition exactly. */
  async function expectSystemRolesExact() {
    for (const def of SYSTEM_ROLES) {
      const [role] = await db
        .select({ id: roles.id, orgId: roles.orgId })
        .from(roles)
        .where(and(isNull(roles.orgId), eq(roles.name, def.name)))
      expect(role, `system role "${def.name}" exists`).toBeDefined()
      expect(role!.orgId).toBeNull()
      expect(
        await statementsOf(role!.id),
        `system role "${def.name}" statements`
      ).toEqual(def.statements.map(keyOf).sort())
    }
  }

  beforeAll(async () => {
    t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)
    orgId = org.id

    // The organization's assigned catalog: one active application whose only mode is
    // `inventory`, so the backfill has exactly one assigned mode to grant.
    const [application] = await db
      .insert(businessApplications)
      .values({
        key: `global-roles-probe-${run}`,
        labelEn: "Global roles probe",
        labelAr: "Global roles probe",
        descriptionEn: "Global roles probe",
        descriptionAr: "Global roles probe",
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

    const [custom] = await db
      .insert(roles)
      .values({ orgId, name: `Global probe ${run}` })
      .returning()
    customRoleId = custom!.id
    await db.insert(rolePermissions).values([
      {
        roleId: customRoleId,
        effect: "allow",
        resource: "item",
        action: "read",
        resourceId: "*",
      },
      // Historical mode grant: the mode is in no assigned catalog, and it must survive
      // both the seed sync and the backfill untouched (BA-D10).
      {
        roleId: customRoleId,
        effect: "allow",
        resource: "mode",
        action: "access",
        resourceId: historicalModeId,
      },
      // Stale grant: the registry grants no such resource, so the seed deletes it
      // even from a custom role (G5-3). Cast because the column is registry-typed.
      {
        roleId: customRoleId,
        effect: "allow",
        resource: staleResource as never,
        action: "read",
        resourceId: "*",
      },
    ])
  })

  it("seed sync makes global roles exact and keeps custom historical mode grants", async () => {
    await syncSystemRoles(db)
    const [viewer] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(and(isNull(roles.orgId), eq(roles.name, "Viewer")))
    expect(viewer).toBeDefined()

    // Plant what a tenant-specific migration must never leave behind: a mode only one
    // organization could name, plus a business grant Viewer does not carry.
    await db.insert(rolePermissions).values([
      {
        roleId: viewer!.id,
        effect: "allow",
        resource: "mode",
        action: "access",
        resourceId: tenantModeId,
      },
      {
        roleId: viewer!.id,
        effect: "allow",
        resource: "item",
        action: "create",
        resourceId: "*",
      },
    ])

    await syncSystemRoles(db)

    await expectSystemRolesExact()
    expect(await statementsOf(viewer!.id)).not.toContain(
      `allow|mode|access|${tenantModeId}`
    )

    const custom = await statementsOf(customRoleId)
    expect(custom).toContain(`allow|mode|access|${historicalModeId}`)
    expect(custom).toContain("allow|item|read|*")
    expect(custom).not.toContain(`allow|${staleResource}|read|*`)
  })

  it("backfill grants the assigned mode once, leaves global roles alone, then adds nothing", async () => {
    const first = await applyModeAccessBackfill(db, { apply: true })
    const mine = first.plan.roles.find((r) => r.roleId === customRoleId)
    expect(mine).toBeDefined()
    expect(mine!.additions.map((a) => a.resourceId)).toEqual(["inventory"])
    // The loader reads custom roles only: no global role is ever in the plan.
    expect(first.plan.roles.every((r) => r.orgId !== null)).toBe(true)

    const afterFirst = await statementsOf(customRoleId)
    expect(afterFirst).toContain("allow|mode|access|inventory")
    expect(afterFirst).toContain(`allow|mode|access|${historicalModeId}`)
    await expectSystemRolesExact()

    const replanned = await preflightModeAccessBackfill(db)
    expect(
      replanned.roles.find((r) => r.roleId === customRoleId)!.additions
    ).toEqual([])

    await applyModeAccessBackfill(db, { apply: true })
    expect(await statementsOf(customRoleId)).toEqual(afterFirst)
    await expectSystemRolesExact()
  })

  it("a cap-breaching role blocks every backfill write until it is removed", async () => {
    const [cap] = await db
      .insert(roles)
      .values({ orgId, name: `Cap probe ${run}` })
      .returning()
    const [probe] = await db
      .insert(roles)
      .values({ orgId, name: `Cap witness ${run}` })
      .returning()
    try {
      // At the cap already, with one assigned mode still to grant: one over.
      await db.insert(rolePermissions).values([
        {
          roleId: cap!.id,
          effect: "allow",
          resource: "item",
          action: "read",
          resourceId: "*",
        },
        ...Array.from({ length: ROLE_MAX_STATEMENTS - 1 }, (_, i) => ({
          roleId: cap!.id,
          effect: "allow" as const,
          resource: "item" as const,
          action: "read" as const,
          resourceId: `cap-filler-${i}`,
        })),
        {
          roleId: probe!.id,
          effect: "allow",
          resource: "item",
          action: "read",
          resourceId: "*",
        },
      ])

      const blocked = await applyModeAccessBackfill(db, { apply: true })
      expect(blocked.blocked).toBe(true)
      expect(blocked.rolesChanged).toBe(0)
      expect(blocked.statementsAdded).toBe(0)
      expect(
        blocked.plan.roles.find((r) => r.roleId === cap!.id)!.capExceeded
      ).toBe(true)
      // The witness role would have been granted inventory; nothing was written.
      expect(await statementsOf(probe!.id)).toEqual(["allow|item|read|*"])
      expect(await statementsOf(cap!.id)).toHaveLength(ROLE_MAX_STATEMENTS)
    } finally {
      await db
        .delete(rolePermissions)
        .where(eq(rolePermissions.roleId, cap!.id))
      await db
        .delete(rolePermissions)
        .where(eq(rolePermissions.roleId, probe!.id))
      await db.delete(roles).where(eq(roles.id, cap!.id))
      await db.delete(roles).where(eq(roles.id, probe!.id))
    }
  })
})
