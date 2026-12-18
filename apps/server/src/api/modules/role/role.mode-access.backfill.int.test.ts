import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import { rolePermissions, roles } from "@avuny/db"
import { db } from "../../db.js"
import { createTestApp, createUserWithOrganization, type TestApp } from "../../test-support/index.js"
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
 */
describe("mode-access backfill (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let orgId: string
  let roleId: string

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
  })

  it("plans an addition for this role and writes nothing on a dry run", async () => {
    const before = await statementCount()
    expect(before).toBe(1)

    const plan = await preflightModeAccessBackfill(db)
    const mine = plan.roles.find((r) => r.roleId === roleId)
    expect(mine).toBeDefined()
    expect(mine!.additions.map((a) => a.resourceId)).toEqual(["inventory"])

    const dry = await applyModeAccessBackfill(db, { apply: false })
    expect(dry.blocked).toBe(false)
    expect(dry.rolesChanged).toBe(0)
    expect(dry.statementsAdded).toBe(0)
    // The property that matters: the dry run left the table exactly as it was.
    expect(await statementCount()).toBe(before)
  })

  it("applies once, and a second run finds nothing to add", async () => {
    const first = await applyModeAccessBackfill(db, { apply: true })
    expect(first.blocked).toBe(false)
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
    expect(second.blocked).toBe(false)
    expect(await statementCount()).toBe(2)
  })
})
