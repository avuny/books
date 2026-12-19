import { loadTestEnv, assertSafeTestDatabase } from "./env.js"

/**
 * Test process only, never mounted as an HTTP endpoint (#1708). Uses the same test DB guard as the
 * workspace fixture: the capture harness creates its organization through the tenant API, and no
 * tenant endpoint grants a plan feature, so the entitlement is written here.
 *
 * Why the Features screen photographs empty without this: the test database's reference seed
 * (`seedReferenceData`) syncs the catalog and the system plans but does not run the deploy seed's
 * `backfillStarterFeatures`, so no plan in the test database carries any `feature.*` entitlement
 * and `listOrganizationFeatures` returns an empty list for every organization the harness creates.
 * The screen is not broken; the capture organization simply has no switchable feature to draw.
 *
 * The grant is an organization entitlement override, scoped to the one organization the settings
 * capture group arranged, rather than a plan-level backfill: a backfill would switch features on
 * for every organization in every e2e run and change what unrelated screens photograph. The
 * override replaces the resolved value last (resolver R1), and the recompute stores the snapshot
 * the features route reads.
 *
 * `feature.attachments` is the seeded row: it is a starter feature on every system plan in
 * production (`STARTER_FEATURES`), it is not opt-in, and switching it on needs no confirmation
 * dialog (`feature.multi_warehouse` is the confirm-on feature), so the row photographs as a plain
 * live switch for the owner and a disabled switch with the read-only line for a Viewer.
 */
loadTestEnv()
assertSafeTestDatabase(process.env.DATABASE_URL ?? "")
const orgId = process.argv[2]
if (!orgId || !/^[0-9a-f-]{36}$/i.test(orgId))
  throw new Error("Expected organization UUID")

const { db } = await import("../db.js")
const { organizationEntitlementOverrides } = await import("@avuny/db")
const { recomputeEntitlements, getEntitlementSnapshot } =
  await import("@avuny/entitlements")

await db
  .insert(organizationEntitlementOverrides)
  .values({
    orgId,
    key: "feature.attachments",
    kind: "feature",
    value: true,
    reason: "features capture fixture (#1708)",
  })
  .onConflictDoNothing()
await recomputeEntitlements(db, orgId, { cause: "features_capture_e2e" })

// Fail loudly here rather than photographing the empty state again: the whole point of the
// fixture is that the snapshot the features route reads now carries the row.
const snapshot = await getEntitlementSnapshot(db, orgId)
if (snapshot.featureStates?.["feature.attachments"] !== "enabled") {
  throw new Error(
    `features capture fixture: feature.attachments should resolve enabled for ${orgId}, got ${JSON.stringify(snapshot.featureStates ?? {})}`
  )
}
console.log(
  `features capture fixture: feature.attachments enabled for ${orgId}`
)
process.exit(0)
