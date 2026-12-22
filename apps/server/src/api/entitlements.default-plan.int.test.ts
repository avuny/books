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

/**
 * Modules the plan a new organization lands on includes. `pro.modules` in
 * @avuny/contracts/entitlement, which is the shipped starting plan since #1919.
 */
const PRO_MODULES = [
  "inventory",
  "inventory_advanced",
  "purchasing",
  "sales",
  "accounting",
  "tax",
]

/** Modules Pro does not include; the snapshot is the plan, not a blanket yes. */
const NOT_ON_PRO = ["inventory_costing", "assembly"]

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

  it("entitles the starting plan's modules, so a first sale is possible (#1919)", async () => {
    const org = await createOrganization(owner)
    const modules = await snapshotModules(org.id)
    expect(modules, "the creation path must write a snapshot row").toBeTruthy()
    // Entitled, not switched on: a module the plan includes starts `off` and the admin turns it on.
    for (const key of PRO_MODULES) {
      expect(modules![key]?.entitled, key).toBe(true)
      expect(modules![key]?.state, key).not.toBe("locked")
    }
    // `sales` is the one #1919 is about: on Free it was `locked`, so the Sales mode was never offered
    // and a brand-new tenant could hold stock and never sell any of it.
    expect(modules!.sales?.entitled, "sales").toBe(true)
    // A module the starting plan does not include stays locked: the snapshot is the plan, not a yes.
    for (const key of NOT_ON_PRO) {
      expect(modules![key]?.state, key).toBe("locked")
    }
  })

  it("comes up on the shipped default even when no plan carries the flag in the database (#1785)", async () => {
    // #1039 asserted the opposite: with no flagged plan a new organisation was locked out of every
    // switchable module. Since #1736 an organisation with no subscription resolves with no modules
    // at all, so a creation path that declined to subscribe would produce an organisation with
    // nothing. The creation path now consumes the shipped default instead (owner's rule of
    // 2026-12-08 that the plan grants the modules), and this is the criterion that pins it: a clone
    // whose platform_settings has no org.defaults row still creates usable organisations.
    await clearDefaultFlag()
    // A fresh owner: the shipped default carries a trial, and an owner who already used theirs takes
    // the fallback path instead, which would prove something else entirely.
    const freshOwner = await createUser(app)
    let orgId: string
    try {
      orgId = (await createOrganization(freshOwner)).id
    } finally {
      await backfillDefaultPlan(db)
    }
    const modules = await snapshotModules(orgId!)
    expect(modules, "the creation path must write a snapshot row").toBeTruthy()
    for (const key of PRO_MODULES) {
      expect(modules![key]?.entitled, key).toBe(true)
      expect(modules![key]?.state, key).not.toBe("locked")
    }
    for (const key of NOT_ON_PRO) {
      expect(modules![key]?.state, key).toBe("locked")
    }
  })
})
