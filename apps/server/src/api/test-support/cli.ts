import { E2E_NEW_ORG_DEFAULTS } from "./e2e-defaults.js"
import { bootstrapDatabase, resetSchema } from "./database.js"
import { loadTestEnv } from "./env.js"

// pnpm --filter @avuny/books-server test:db:reset | test:db:drop
// Used by the web e2e run (Playwright globalSetup) so DB bootstrapping has ONE implementation.
loadTestEnv()
const { db } = await import("../db.js")
const { loadNewOrgDefaults, writeNewOrgDefaults } = await import("@avuny/entitlements")
const command = process.argv[2]

if (command === "reset") {
  // The browser suite runs on this database, and its organizations are created the way a
  // customer's are: through the create path, which reads the new-organization defaults.
  //
  // So the defaults are set ONCE here, before any spec runs, and every organization in the run
  // comes up on that plan through the real creation path - the path #1736 changed. Nothing moves
  // the platform-wide row while specs are running, so there is no window for one spec to catch
  // another's default, and nothing to serialise (#1217's race, avoided structurally).
  //
  // The plan is `max` because the journeys arrange data through every module the product has:
  // `createOrganization` in the browser helpers switches sales and purchasing on for every
  // organization it creates, and the assembly, costing and HR journeys need theirs. The shipped
  // default (Free: inventory and tax) would fail nearly all of them at arrange time. A spec that
  // needs to observe the shipped default instead sets `org.defaults` for itself in its own setup -
  // those are the specs in the `chromium-org-defaults` project - so the exception stays visible in
  // the spec that wants it rather than in the run everyone else shares.
  //
  // Change this deliberately, not by accident: E2E_NEW_ORG_DEFAULTS is asserted below, through the
  // same accessor the creation path reads, and a unit test beside it pins the modules the suite
  // depends on.
  await bootstrapDatabase(db)
  const written = await writeNewOrgDefaults(db, E2E_NEW_ORG_DEFAULTS)
  if (!written.ok) throw new Error(`could not write the e2e new-organization defaults: ${written.error}`)
  const applied = await loadNewOrgDefaults(db)
  if (applied.defaultPlanCode !== E2E_NEW_ORG_DEFAULTS.defaultPlanCode) {
    throw new Error(
      `the e2e database did not take the new-organization defaults: expected plan ` +
        `"${E2E_NEW_ORG_DEFAULTS.defaultPlanCode}", the accessor reads "${applied.defaultPlanCode}". ` +
        `Every organization in the run would be created on the wrong plan, so the run stops here.`
    )
  }
  console.log(
    `test database reset: schema + migrations + reference data; new organizations default to plan ` +
      `"${applied.defaultPlanCode}" with ${applied.trialDays} trial days`
  )
} else if (command === "drop") {
  await resetSchema(db)
  console.log("test database emptied")
} else {
  console.error("usage: cli.ts reset | drop")
  process.exit(1)
}
process.exit(0)
