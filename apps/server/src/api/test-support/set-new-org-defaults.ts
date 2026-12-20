import { assertLocalTestDatabase, loadTestEnv } from "./env.js"

// Test-only script: write the platform's new-organization defaults (#1736).
//
//   pnpm --filter @avuny/books-server exec tsx src/api/test-support/set-new-org-defaults.ts <planCode> [trialDays] [appMode]
//
// Called by the Playwright helper `apps/web/e2e/support/org-defaults.ts` from a spec that genuinely
// needs modules the shipped default does not carry. The browser suite otherwise creates
// organisations exactly as a customer does, on the shipped default (Free), so nothing gets modules
// it did not ask for and the suite walks the path a real signup walks.
//
// It writes through `writeNewOrgDefaults`, the same function the platform admin service calls, so
// the shape check, the bounds and the plan-exists check cannot drift from the admin screen's. It
// writes no audit row: the admin service owns that, because it knows who saved the setting and from
// where. Here there is no actor, and a row saying nobody did it is worse than no row.
//
// Safety: loadTestEnv() refuses to run unless TEST_DATABASE_URL points at a test database, and the
// strict check below refuses anything that is not local, whatever the environment says - the
// loadTestEnv check can be widened with TEST_DB_ALLOW_REMOTE=1 for a dedicated Neon test branch, and
// this writer's claim is that it never touches anything live, so it must not inherit that hatch.
// `writeNewOrgDefaults` is reachable only from this script, which is not part of any deployed build.
loadTestEnv()
assertLocalTestDatabase(process.env.TEST_DATABASE_URL!)

const { db } = await import("../db.js")
const { loadNewOrgDefaults, writeNewOrgDefaults } = await import("@avuny/entitlements")

const [planCode, trialDaysArg, appModeArg] = process.argv.slice(2)
// Read mode (#1859): print the stored row as one JSON line, through the same accessor the
// creation path uses, so a spec can assert a reset actually restored the suite default instead
// of trusting that the write did not throw. Same local-test-database guards as the write.
if (planCode === "--read") {
  console.log(JSON.stringify(await loadNewOrgDefaults(db)))
  process.exit(0)
}
if (!planCode) {
  console.error(
    "usage: set-new-org-defaults.ts <planCode> [trialDays] [appMode]"
  )
  process.exit(2)
}
const trialDays = trialDaysArg ? Number(trialDaysArg) : 0
if (!Number.isInteger(trialDays) || trialDays < 0) {
  console.error("trialDays must be a whole number of days, 0 or more")
  process.exit(2)
}

const written = await writeNewOrgDefaults(db, {
  defaultPlanCode: planCode,
  trialDays,
  defaultAppMode: (appModeArg ?? null) as never,
})
if (!written.ok) {
  console.error(`refused: ${written.error}`)
  process.exit(1)
}
console.log(
  `new-organization defaults set: plan ${planCode}, ${trialDays} trial days, mode ${appModeArg ?? "none"}`
)
process.exit(0)
