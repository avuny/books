/**
 * The P1-04 rehearsal (#1406): the costing migration applied to a database that already holds rows.
 *
 * `0037_inventory_costing_foundation` adds two tables, eleven columns of which four are `NOT NULL`
 * with a default, eleven foreign keys and two checks. Every other run of this migration in CI starts
 * from an empty schema - `db:audit-schema` on PGlite, the integration bootstrap on a real Postgres -
 * so none of that has ever met a row. This test stages the database as it stood before 0037, writes
 * legacy rows into it, applies 0037, and asserts what the migration did to those rows.
 *
 * What it is not: a gate sign-off. Gate 6 closes on the owner's post-deploy smoke and his sign-off.
 * A green rehearsal says the migration applies to data of the shape and size it declares, and
 * nothing about production's ledger, volumes or values.
 *
 * Its own job, not a per-PR shard: a volume run does not belong in the ten-minute drift job that
 * answers every code change. See `.github/workflows/costing-rehearsal.yml`.
 */
import { describe, expect, it } from "vitest"
import { sql } from "@avuny/db"
import { db } from "../db.js"
import { createInventoryCostingConversion } from "../modules/inventory-costing/index.js"
import { runCostingMigrationChecks, type CheckResult } from "./costing-migration-checks.js"
import {
  ASSUMED_SCALE,
  SCALE_SOURCE,
  describeScale,
  loadLegacyFixtures,
  loadMinimumReferenceData,
  profileFromEnv,
  type RehearsalReferences,
} from "./costing-rehearsal-fixtures.js"
import { applyMigrations, resetSchema } from "./database.js"

const TAG = "0037_inventory_costing_foundation"

const rowsOf = (result: unknown): Record<string, unknown>[] => {
  const shaped = result as { rows?: Record<string, unknown>[] } | Record<string, unknown>[]
  return Array.isArray(shaped) ? shaped : (shaped.rows ?? [])
}

/**
 * Reference data the fixture points at, read from the database rather than invented: the migration
 * is being rehearsed against a database that already has a unit and an adjustment reason in it.
 */
async function resolveReferences(): Promise<RehearsalReferences> {
  const [unit] = rowsOf(
    await db.execute(sql`select id from units where org_id is null order by name limit 1`)
  ) as { id: string }[]
  const [reason] = rowsOf(
    await db.execute(sql`select id from inventory_adjustment_reasons order by code limit 1`)
  ) as { id: string }[]
  if (!unit || !reason) {
    throw new Error(
      "the rehearsal needs reference data: run loadMinimumReferenceData before loading fixtures"
    )
  }
  return { currency: "USD", timezone: "UTC", baseUnitId: unit.id, adjustmentReasonId: reason.id }
}

/**
 * Lock waits sampled while a phase runs. Stated as what it is: a poll of `pg_stat_activity` through
 * the same driver, so a wait shorter than the interval is missed, the sampler's own queries count
 * towards the load, and a single-session rehearsal cannot create the contention a real deploy sees -
 * with one connection there is nobody else to wait for. The number is reported, not interpreted.
 */
async function sampleLockWaits<T>(
  run: () => Promise<T>,
  intervalMs = 50
): Promise<{ result: T; samples: number; cyclesWithLockWait: number; peakWaiting: number }> {
  let samples = 0
  let cyclesWithLockWait = 0
  let peakWaiting = 0
  let stopped = false
  const tick = async () => {
    if (stopped) return
    const [row] = rowsOf(
      await db.execute(sql`
        select count(*)::int as n from pg_stat_activity
        where wait_event_type = 'Lock' and datname = current_database()
      `)
    ) as { n: number | string }[]
    const waiting = Number(row?.n ?? 0)
    samples++
    if (waiting > 0) cyclesWithLockWait++
    peakWaiting = Math.max(peakWaiting, waiting)
  }
  const timer = setInterval(() => {
    void tick().catch(() => undefined)
  }, intervalMs)
  try {
    const result = await run()
    return { result, samples, cyclesWithLockWait, peakWaiting }
  } finally {
    stopped = true
    clearInterval(timer)
  }
}

describe("P1-04 rehearsal: the costing migration meets populated tables (#1406)", { timeout: 900_000 }, () => {
  it("applies 0037 to legacy rows and reports every check with its counts and timings", async () => {
    const profile = profileFromEnv()
    const scale = profile.scale

    // Phase one: the schema as 0037 was written against, then reference data, then rows in it.
    await resetSchema(db)
    const phaseOne = await applyMigrations(db, { stopBefore: TAG })
    await loadMinimumReferenceData(db)
    const refs = await resolveReferences()
    const volume = await loadLegacyFixtures(db, scale, refs)

    // The rehearsal is worthless if it staged nothing: every check below would pass on an empty table.
    expect(volume.rows).toBeGreaterThan(0)
    expect(volume.costLayers).toBeGreaterThan(0)
    expect(volume.zeroValueLayers).toBeGreaterThan(0)

    // Phase two: the migration itself, with the rows in place, and a lock-wait sampler over it.
    const sampled = await sampleLockWaits(() => applyMigrations(db, { startAt: TAG }))
    const phaseTwo = sampled.result

    // W7: the zero-value layers are flagged by the readiness backfill, not by the migration.
    const conversion = createInventoryCostingConversion({ db })
    let flaggedLayers = 0
    for (const orgId of volume.organizationIds) {
      flaggedLayers += (await conversion.readinessReport(orgId)).flaggedLayers
    }

    const checks = await runCostingMigrationChecks(db)
    const failed = checks.filter((check) => !check.ok)

    const line = (check: CheckResult) => `${check.ok ? "ok  " : "FAIL"} ${check.name}: ${check.detail}`
    console.log(
      [
        `P1-04 rehearsal (${profile.name}) - ${describeScale(scale)}`,
        `volume: ${volume.rows} row(s) staged across ${Object.keys(volume).length - 1} tables ` +
          `(${volume.items} items, ${volume.stockMovements} movements, ${volume.stockMovementLines} lines, ` +
          `${volume.costLayers} cost layers of which ${volume.zeroValueLayers} legacy zero-value, ` +
          `${volume.costAllocations} allocations, ${volume.adjustmentLines} adjustment lines)`,
        `phase one: ${phaseOne.length} migration(s) before ${TAG}, ${phaseOne.reduce((n, m) => n + m.ms, 0)}ms total`,
        `phase two: ${phaseTwo.length} migration(s) from ${TAG} on, ${phaseTwo.reduce((n, m) => n + m.ms, 0)}ms total`,
        ...phaseTwo.map((m) => `  ${m.tag}: ${m.ms}ms`),
        `lock waits: ${sampled.cyclesWithLockWait} of ${sampled.samples} sample(s) saw a waiting session ` +
          `(peak ${sampled.peakWaiting}); sampled every 50ms through the same driver over a single ` +
          `session, so a shorter wait is missed and a real deploy's contention cannot appear here`,
        `W7 backfill: ${flaggedLayers} layer(s) flagged across ${volume.organizationIds.length} organization(s)`,
        ...checks.map(line),
        `scale source: ${SCALE_SOURCE}`,
      ].join("\n")
    )

    // The migration this rehearsal exists for actually ran, on this head.
    expect(phaseTwo.map((m) => m.tag)).toContain(TAG)
    // And it ran after the rows were there, not before.
    expect(phaseOne.map((m) => m.tag)).not.toContain(TAG)

    // The volume profile is the one that answers the deploy-window question: a migration that stops
    // being fast fails here with its own number rather than passing quietly.
    const costing = phaseTwo.find((m) => m.tag === TAG)
    expect(costing).toBeDefined()
    expect(
      costing!.ms,
      `${TAG} took ${costing!.ms}ms on ${volume.costLayers} legacy layer(s), over the ` +
        `${profile.costingMigrationBudgetMs}ms budget the ${profile.name} profile declares`
    ).toBeLessThanOrEqual(profile.costingMigrationBudgetMs)

    expect(flaggedLayers).toBe(volume.zeroValueLayers)
    expect(failed.map((check) => `${check.name}: ${check.detail}`)).toEqual([])
  })
})

describe("the assumed scale", () => {
  it("is a stated assumption, not a measurement", () => {
    expect(SCALE_SOURCE).toBe("scale assumed, not measured from production")
    // Guards the shape of the default rather than its size: a scale that stages nothing would make
    // the rehearsal above a second empty run that passes.
    expect(ASSUMED_SCALE.organizations).toBeGreaterThan(0)
    expect(ASSUMED_SCALE.itemsPerOrganization).toBeGreaterThan(0)
    expect(ASSUMED_SCALE.movementsPerItem).toBeGreaterThan(1)
    expect(ASSUMED_SCALE.layersPerMovement).toBeGreaterThan(0)
    expect(ASSUMED_SCALE.zeroValueLayersPerOrganization).toBeGreaterThan(0)
  })
})
