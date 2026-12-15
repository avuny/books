import { beforeAll, describe, expect, it } from "vitest"

import { eq, organizationEntitlements, plans, sql } from "@avuny/db"

import { db } from "./db.js"
import { backfillDefaultPlan } from "./plan.seed.js"
import {
  createOrganization,
  createTestApp,
  createUser,
  type RequestableApp,
  type TestUser,
} from "./test-support/index.js"

/**
 * What a brand new organization resolves to, on the real database, with nobody touching it in
 * between (#1039). The stored snapshot is read directly: a lazy recompute would hide exactly the
 * bug these cases exist for.
 *
 * This file is listed under `exclusive` in apps/server/int-shard-plan.json, so CI runs it in its own
 * process before any shard's files. The second case clears a committed global flag that the product
 * reads while it creates an organization, and every organization created while that flag is off
 * legitimately comes out locked out (#1039), so a file sharing a process with this one would fail
 * for a reason that has nothing to do with it (#1249). Do not move it back into a shard.
 */

type Modules = Record<string, { state: string; entitled: boolean }>

/** Modules the Free plan includes. `free.modules` in @avuny/contracts/entitlement. */
const FREE_MODULES = ["inventory", "tax"]

const snapshotModules = async (orgId: string): Promise<Modules | null> => {
  const [row] = await db
    .select()
    .from(organizationEntitlements)
    .where(eq(organizationEntitlements.orgId, orgId))
  const resolved = row?.resolved as { modules?: Modules } | undefined
  return resolved?.modules ?? null
}

const clearDefaultFlag = () =>
  db
    .update(plans)
    .set({ metadata: sql`${plans.metadata} - 'defaultForNewOrgs'` })

describe("a new organization's plan (real database)", () => {
  let app: RequestableApp
  let owner: TestUser

  beforeAll(async () => {
    const t = await createTestApp()
    app = t.app
    owner = await createUser(app)
  })

  it("carries the free plan's modules, with no subscription and no manual recompute", async () => {
    const org = await createOrganization(owner)
    const modules = await snapshotModules(org.id)
    expect(modules, "the creation path must write a snapshot row").toBeTruthy()
    for (const key of FREE_MODULES) {
      expect(modules![key]?.state, key).toBe("enabled")
    }
    // A module Free does not include stays off: the snapshot is the plan, not a blanket yes.
    expect(modules!.accounting?.state).not.toBe("enabled")
  })

  it("is locked out of every switchable module when no plan carries the flag (#1039)", async () => {
    await clearDefaultFlag()
    let orgId: string
    try {
      orgId = (await createOrganization(owner)).id
    } finally {
      // Put the flag back at once: every other file in this suite creates organizations too, and
      // this is the only window in which one of them could come out with nothing enabled.
      await backfillDefaultPlan(db)
    }
    const modules = await snapshotModules(orgId!)
    expect(
      modules,
      "a row with every module refused, not a missing row: a missing row is a different bug"
    ).toBeTruthy()
    // `core` cannot be switched off (SPEC 2.4), so it stays on and is not part of the refusal.
    expect(modules!.core?.state).toBe("enabled")
    const switchable = Object.entries(modules!).filter(
      ([key]) => key !== "core"
    )
    expect(switchable.length).toBeGreaterThan(0)
    expect(switchable.filter(([, m]) => m.state === "enabled")).toEqual([])
  })
})
