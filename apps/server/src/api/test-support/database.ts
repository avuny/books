import { readFileSync } from "node:fs"
import { join } from "node:path"
import { currencies, plans, sql, timezones, type Database } from "@avuny/db"
import {
  ENTITLEMENT_FEATURE_CATALOG,
  ENTITLEMENT_LIMIT_CATALOG,
  ENTITLEMENT_MODULE_CATALOG,
  SYSTEM_PLANS,
} from "@avuny/contracts/entitlement"
import { syncCatalog } from "@avuny/entitlements"
import {
  backfillDefaultPlan,
  backfillStarterLimits,
  syncSystemPlans,
} from "../plan.seed.js"
import { syncAccountingDefaults } from "../modules/accounting/accounting.seed.js"
import { seedInventoryAdjustmentReasons } from "../modules/inventory-adjustment/inventory-adjustment.seed.js"
import { syncSystemRoles } from "../modules/role/role.seed.js"
import { seedSidebar } from "../modules/sidebar/sidebar.seed.js"
import { syncSystemUnits } from "../modules/unit/unit.seed.js"
import { assertSafeTestDatabase, MIGRATIONS_DIR } from "./env.js"

/** Drops everything: tables, enums, data. The test database holds nothing worth keeping. */
export async function resetSchema(db: Database): Promise<void> {
  // The e2e teardown drops the schema while the API server is still up. Its last queries can
  // deadlock with DROP ... CASCADE (Postgres picks one side as the victim, code 40P01, issue #284).
  // The drop is safe to run again, so retry that one error a few times.
  // First end every other session on this test database, so a query still running in the API
  // server cannot hold a lock the drop needs. The retry stays as a second guard.
  await retryOnDeadlock(async () => {
    // Guard 1: the configured URL must be a local host and a test-named database (same check
    // the suite runs before it resets anything). It throws for any other database.
    assertSafeTestDatabase(process.env.DATABASE_URL ?? "")
    // Guard 2: the server we are really connected to must report a test-named database too.
    const current = (await db.execute(sql`SELECT current_database() AS name`)) as unknown as {
      rows?: { name: string }[]
    } | { name: string }[]
    const rows = Array.isArray(current) ? current : (current.rows ?? [])
    const name = rows[0]?.name ?? ""
    if (!/(^|[_-])(test|e2e)($|[_-])/i.test(name)) {
      throw new Error(`Refusing to end sessions on database "${name}": the name must contain "test" or "e2e".`)
    }
    await db.execute(
      sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()`
    )
    await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`)
  })
  await db.execute(sql`CREATE SCHEMA public`)
}

const DEADLOCK_CODE = "40P01"

/** Runs `fn`, and runs it again after a short wait when Postgres reports a deadlock (40P01). */
export async function retryOnDeadlock<T>(
  fn: () => Promise<T>,
  attempts = 5,
  waitMs = 500
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn()
    } catch (error) {
      const code = (error as { code?: string } | null)?.code
      if (code !== DEADLOCK_CODE || attempt >= attempts) throw error
      await new Promise((resolve) => setTimeout(resolve, waitMs * attempt))
    }
  }
}

export interface AppliedMigration {
  tag: string
  /** Wall time for the whole file, statements included. */
  ms: number
}

/**
 * Applies packages/db/drizzle/*.sql in journal order, one statement per request (the HTTP
 * driver has no sessions). Running the real migrations on an empty database every run also
 * proves they apply cleanly from scratch.
 *
 * `stopBefore` stops at one tag, applying everything before it and nothing from it on, and
 * `startAt` begins at one tag: the P1-04 rehearsal (#1406) needs a database in the state a
 * migration was written against, with rows in it, before that migration runs, and then the rest of
 * the journal from that migration on. A tag that is not in the journal throws rather than falling
 * through to a full apply, because "apply everything" is exactly the state the caller asked not to
 * reach, and a rehearsal that silently ran every migration would assert against a database it never
 * staged.
 *
 * The per-migration timings are returned rather than logged: the rehearsal reports them, and the
 * bootstrap callers ignore them.
 */
export async function applyMigrations(
  db: Database,
  options: { stopBefore?: string; startAt?: string } = {}
): Promise<AppliedMigration[]> {
  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_DIR, "meta", "_journal.json"), "utf8")
  ) as { entries: { tag: string }[] }

  for (const [option, tag] of [
    ["stopBefore", options.stopBefore],
    ["startAt", options.startAt],
  ] as const) {
    if (tag && !journal.entries.some((entry) => entry.tag === tag)) {
      throw new Error(
        `${option} tag "${tag}" is not in ${join(MIGRATIONS_DIR, "meta", "_journal.json")}. ` +
          `Refusing to apply every migration instead.`
      )
    }
  }

  const applied: AppliedMigration[] = []
  let started = options.startAt === undefined
  for (const { tag } of journal.entries) {
    if (!started) {
      if (tag !== options.startAt) continue
      started = true
    }
    if (options.stopBefore && tag === options.stopBefore) break
    const startedAt = Date.now()
    const file = readFileSync(join(MIGRATIONS_DIR, `${tag}.sql`), "utf8")
    for (const chunk of file.split("--> statement-breakpoint")) {
      const statement = chunk.trim()
      if (statement) await db.execute(sql.raw(statement))
    }
    applied.push({ tag, ms: Date.now() - startedAt })
  }
  return applied
}

/**
 * The plan the browser suite's organizations resolve to: the highest-tier plan that carries every
 * switchable module. Two plans carry all of them today, Max and Legacy, and Legacy is the one the
 * catalog describes as every module on, so the tier decides and a tie at the top is an error
 * rather than a coin flip.
 *
 * A fresh organization resolves to the plan flagged `metadata.defaultForNewOrgs`, which the
 * catalog puts on Free (inventory and tax only). The browser suite arranges data through many
 * modules on a fresh organization, and the API module gate is off for that run
 * (apps/web/playwright.config.ts), so the suite used to write to modules its organizations were
 * not entitled to, and the locked-module guard (#1080) then refused those screens. The e2e
 * database puts its default plan on the plan that includes every module instead, so the
 * organizations `createOrganization` makes are entitled to what the suite uses. A spec that
 * needs a module off states that itself (`switchModuleOff` in apps/web/e2e/support/api.ts).
 *
 * Test-database only: `cli.ts` asks for it and the integration-test bootstrap does not, so the
 * API integration tests keep the real Free-plan default (module-gate.int.test.ts).
 */
async function pointDefaultPlanAtTopPlan(db: Database): Promise<void> {
  const covered = new Set(SYSTEM_PLANS.flatMap((plan) => plan.modules))
  const candidates = SYSTEM_PLANS.filter((plan) =>
    [...covered].every((module) => plan.modules.includes(module))
  ).sort((a, b) => b.tier - a.tier)
  const top = candidates[0]
  if (!top || (candidates[1] && candidates[1].tier === top.tier)) {
    throw new Error(
      `expected one highest-tier plan that carries every product module, found ${candidates.map((plan) => `${plan.code} (tier ${plan.tier})`).join(", ") || "none"}`
    )
  }
  await db.execute(
    sql`UPDATE plans SET metadata = coalesce(metadata, '{}'::jsonb) - 'defaultForNewOrgs' WHERE metadata ->> 'defaultForNewOrgs' = 'true'`
  )
  await db.execute(
    sql`UPDATE plans SET metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('defaultForNewOrgs', true) WHERE code = ${top.code}`
  )
  const flagged = await db
    .select({ code: plans.code })
    .from(plans)
    .where(sql`${plans.metadata} ->> 'defaultForNewOrgs' = 'true'`)
  if (flagged.length !== 1 || flagged[0]?.code !== top.code) {
    throw new Error(
      `the test database's default plan should be "${top.code}", but ${JSON.stringify(flagged.map((row) => row.code))} carry the flag`
    )
  }
  // Loud on purpose: a run whose default plan moved should be datable from the job log alone.
  console.log(
    `e2e default plan: "${top.code}" carries defaultForNewOrgs in the test database, so every organization the browser suite creates is entitled to every module`
  )
}

/**
 * What a fresh production database has after `pnpm seed`: the same idempotent syncs the
 * deploy runs, plus the few geo rows an organization needs (the full geo dataset is a
 * download and tests do not need it).
 */
export async function seedReferenceData(
  db: Database,
  options: { e2eTopPlan?: boolean } = {}
): Promise<void> {
  await db
    .insert(currencies)
    .values([
      { code: "USD", name: "US Dollar", symbol: "$" },
      { code: "EGP", name: "Egyptian Pound", symbol: "E£" },
    ])
    .onConflictDoNothing()
  await db
    .insert(timezones)
    .values([{ name: "UTC" }, { name: "Africa/Cairo" }])
    .onConflictDoNothing()

  await syncSystemRoles(db)
  await syncSystemUnits(db)
  await seedSidebar({ db })
  await syncCatalog(db, {
    modules: ENTITLEMENT_MODULE_CATALOG,
    features: ENTITLEMENT_FEATURE_CATALOG,
    limits: ENTITLEMENT_LIMIT_CATALOG,
  })
  await syncSystemPlans(db)
  // Same repair the deploy seed runs: a plan seeded before the default flag existed (#1039).
  await backfillDefaultPlan(db)
  // Same as the deploy seed: every plan carries the starter document quota limits.
  await backfillStarterLimits(db)
  await syncAccountingDefaults(db)
  await seedInventoryAdjustmentReasons({ db })
  if (options.e2eTopPlan) await pointDefaultPlanAtTopPlan(db)
}

/** Empty schema -> migrated -> seeded. */
export async function bootstrapDatabase(
  db: Database,
  options: { e2eTopPlan?: boolean } = {}
): Promise<void> {
  await resetSchema(db)
  await applyMigrations(db)
  await seedReferenceData(db, options)
}
