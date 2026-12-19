import { describe, expect, it } from "vitest"

import { SYSTEM_PLANS } from "@avuny/contracts/entitlement"

import { E2E_NEW_ORG_DEFAULTS } from "./e2e-defaults.js"

/**
 * The browser suite runs on `E2E_NEW_ORG_DEFAULTS`, and this is the test that says so.
 *
 * It fails when the plan stops carrying what the journeys arrange data through, and it fails when
 * the constant drifts back to the shipped default - which would take the whole suite down at arrange
 * time rather than here, where the reason is readable. `cli.ts reset` writes the row and reads it
 * back through the accessor the creation path uses; this pins the content.
 */
describe("the browser suite's new-organization defaults", () => {
  const plan = SYSTEM_PLANS.find((p) => p.code === E2E_NEW_ORG_DEFAULTS.defaultPlanCode)
  const modules: readonly string[] = plan?.modules ?? []

  it("names a plan the catalog knows", () => {
    expect(plan, `no plan with code "${E2E_NEW_ORG_DEFAULTS.defaultPlanCode}"`).toBeDefined()
  })

  it("carries the modules the browser helpers switch on for every organization", () => {
    // `createOrganization` in apps/web/e2e/support/api.ts switches these on for every organization
    // it creates, so a plan without them fails every spec that arranges an organization.
    for (const key of ["sales", "purchasing"]) {
      expect(
        modules,
        `the e2e default plan must carry "${key}" or every organization the helpers create fails at arrange`
      ).toContain(key)
    }
  })

  it("is not the shipped default, so the suite would notice it silently became Free", () => {
    const shipped = SYSTEM_PLANS.find((p) => p.isDefaultForNewOrgs)
    expect(
      E2E_NEW_ORG_DEFAULTS.defaultPlanCode,
      "the browser suite needs more than the shipped default carries; a spec that wants the shipped default sets org.defaults itself"
    ).not.toBe(shipped?.code ?? null)
  })

  it("grants no trial, so nothing expires in the middle of a run", () => {
    expect(E2E_NEW_ORG_DEFAULTS.trialDays).toBe(0)
  })

  it("leaves the app mode to the shipped default", () => {
    expect(E2E_NEW_ORG_DEFAULTS.defaultAppMode).toBeNull()
  })
})
