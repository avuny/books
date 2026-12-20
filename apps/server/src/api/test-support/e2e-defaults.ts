import type { NewOrgDefaults } from "@avuny/contracts/entitlement"

/**
 * The new-organization defaults the browser suite runs on, written once by `cli.ts reset` before
 * any spec starts.
 *
 * Every organization in the run is created through the real creation path, which reads this row, so
 * the whole suite runs on one plan that carries the modules its journeys arrange data through. That
 * is why the plan is `max`: `createOrganization` in the browser helpers switches sales and
 * purchasing on for every organization it creates, and the assembly, costing, HR and CRM journeys
 * need theirs. The shipped default (Free: inventory and tax) fails nearly all of them at arrange.
 *
 * A spec that needs to observe the shipped default sets `org.defaults` for itself, which is what the
 * `chromium-org-defaults` Playwright project runs - so the exception is visible in the spec that
 * wants it, and no spec catches another's default.
 *
 * Changing this is a decision, not a tweak: `cli.ts reset` reads the row back through the accessor
 * the creation path uses and stops the run if it did not take, and `e2e-defaults.test.ts` pins the
 * modules the suite depends on.
 */
export const E2E_NEW_ORG_DEFAULTS: NewOrgDefaults = {
  defaultPlanCode: "max",
  // No trial: a trial that expires mid-run would change what a spec sees halfway through it.
  trialDays: 0,
  // The shipped default. A spec that needs a mode asserts it for itself, like the plan.
  defaultAppMode: null,
  // The shipped default application (#1785), explicit so the written row reads back as written.
  defaultApplicationKey: "general-business",
}
