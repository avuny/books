import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { organizationEntitlementOverrides, subscriptions } from "@avuny/db"
import {
  recomputeEntitlements,
  setOrganizationModuleSwitch,
} from "@avuny/entitlements"

import { db } from "../../db.js"
import { moduleFactsProvider } from "./module-facts.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

type ListBody = {
  modules: { key: string; state: string; entitled: boolean }[]
  planEnded: "trial" | "plan" | null
}

const stateOf = (body: ListBody, key: string) =>
  body.modules.find((m) => m.key === key)?.state

describe(
  "organization module routes (integration)",
  { timeout: 120_000 },
  () => {
    let t: TestApp
    let orgId: string
    let owner: Awaited<ReturnType<typeof createUserWithOrganization>>["owner"]
    const base = () => `/organizationModule/organizations/${orgId}/modules`

    const grant = async (keys: string[]) => {
      // Two cases grant `module.crm` and the (org_id, key) index is unique, so a second grant has to
      // be a no-op instead of a duplicate insert. CI caught the duplicate as a 23505.
      await db
        .insert(organizationEntitlementOverrides)
        .values(
          keys.map((key) => ({
            orgId,
            key,
            kind: "module" as const,
            value: true,
            reason: "module route test",
          }))
        )
        .onConflictDoNothing()
      await recomputeEntitlements(db, orgId, { cause: "test" })
    }

    beforeAll(async () => {
      t = await createTestApp()
      const made = await createUserWithOrganization(t.app)
      orgId = made.org.id
      owner = made.owner
    })

    it("lists every module with the plan's state", async () => {
      const listed = expectOk(await owner.api.get<ListBody>(base()))
      // A new organization is on Free: inventory and tax are in, CRM and HR are not.
      expect(stateOf(listed, "inventory")).toBe("enabled")
      expect(stateOf(listed, "crm")).toBe("locked")
      expect(stateOf(listed, "hr_core")).toBe("locked")
      // A live (free) subscription is not an ended one (#1995).
      expect(listed.planEnded).toBeNull()
    })

    it("names a lapsed trial as ended once no live subscription remains (#1995)", async () => {
      // The creation-path subscription is the live row; ending it as a lapsed trial is the state
      // the Modules screen used to mislabel with free-plan wording.
      const [live] = await db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(eq(subscriptions.orgId, orgId))
      expect(live).toBeDefined()
      await db
        .update(subscriptions)
        .set({ status: "expired", trialLapsedAt: new Date() })
        .where(eq(subscriptions.id, live!.id))
      try {
        const listed = expectOk(await owner.api.get<ListBody>(base()))
        expect(listed.planEnded).toBe("trial")
      } finally {
        await db
          .update(subscriptions)
          .set({ status: "created", trialLapsedAt: null })
          .where(eq(subscriptions.id, live!.id))
      }
    })

    it("refuses a module the plan does not include", async () => {
      const res = await owner.api.put(`${base()}/crm`, {
        json: { enabled: true },
      })
      expectFailure(res, 409)
    })

    it("refuses core, which is never switchable", async () => {
      const res = await owner.api.put(`${base()}/core`, {
        json: { enabled: false },
      })
      expectFailure(res, 409)
    })

    it("switches an entitled module off and on again", async () => {
      await grant(["module.crm"])

      const on = expectOk(
        await owner.api.put<ListBody>(`${base()}/crm`, {
          json: { enabled: true },
        })
      )
      expect(stateOf(on, "crm")).toBe("enabled")

      const off = expectOk(
        await owner.api.put<ListBody>(`${base()}/crm`, {
          json: { enabled: false },
        })
      )
      // A module that was live winds down before it reads as off (Q6); nothing is deleted meanwhile.
      expect(stateOf(off, "crm")).toBe("winding_down")

      const back = expectOk(
        await owner.api.put<ListBody>(`${base()}/module.crm`, {
          json: { enabled: true },
        })
      )
      expect(stateOf(back, "crm")).toBe("enabled")
    })

    it("refuses a module whose dependency is not enabled, naming it", async () => {
      await grant(["module.hr_core", "module.hr_leave"])

      // The refusal names the first dependency in the module's own order that is not enabled, so
      // the premises are set and asserted first: hr_core is switched on through the route, and
      // hr_attendance is the one still missing.
      const hrCoreOn = expectOk(
        await owner.api.put<ListBody>(`${base()}/hr_core`, {
          json: { enabled: true },
        })
      )
      expect(stateOf(hrCoreOn, "hr_core")).toBe("enabled")
      const before = expectOk(await owner.api.get<ListBody>(base()))
      expect(stateOf(before, "hr_core")).toBe("enabled")
      expect(stateOf(before, "hr_attendance")).not.toBe("enabled")

      const refused = await owner.api.put(`${base()}/hr_leave`, {
        json: { enabled: true },
      })
      const failure = expectFailure(
        refused,
        409,
        "MODULE_BLOCKED_BY_DEPENDENCY"
      )
      expect((failure as { module?: string }).module).toBe("hr_attendance")

      // Being entitled is not the same as being on: hr_attendance starts off until it is switched.
      await grant(["module.hr_attendance"])
      const attendanceOn = expectOk(
        await owner.api.put<ListBody>(`${base()}/hr_attendance`, {
          json: { enabled: true },
        })
      )
      expect(stateOf(attendanceOn, "hr_attendance")).toBe("enabled")

      const on = expectOk(
        await owner.api.put<ListBody>(`${base()}/hr_leave`, {
          json: { enabled: true },
        })
      )
      expect(stateOf(on, "hr_leave")).toBe("enabled")
    })

    it("refuses a switch-off when the module reports it is still in use (#979)", async () => {
      await grant(["module.crm"])
      expectOk(
        await owner.api.put<ListBody>(`${base()}/crm`, {
          json: { enabled: true },
        })
      )

      const blocker = {
        code: "OPEN_PERIOD",
        message: "A CRM campaign is still running.",
      }
      const refused = await setOrganizationModuleSwitch(
        db,
        { facts: async () => [blocker] },
        { orgId, moduleKey: "crm", enabled: false, actorId: null }
      )
      expect(refused).toEqual({
        ok: false,
        code: "MODULE_IN_USE",
        blockers: [blocker],
      })

      // The registry that ships is empty, so a module with no facts is the plain switch #978 added.
      const allowed = await setOrganizationModuleSwitch(db, moduleFactsProvider, {
        orgId,
        moduleKey: "crm",
        enabled: false,
        actorId: null,
      })
      expect(allowed.ok).toBe(true)

      // Leave the organization as the other tests expect it.
      await owner.api.put(`${base()}/crm`, { json: { enabled: true } })
    })
  }
)
