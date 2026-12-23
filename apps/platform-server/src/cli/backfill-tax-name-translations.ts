import "dotenv/config"
import {
  createDbClient,
  eq,
  platformAdmins,
  type PlatformAdmin,
} from "@avuny/db"
import type { TaxNameTranslationsBackfillReport } from "@avuny/contracts/platform-admin"
import type { Result } from "@avuny/utils"
import { databaseIdentityLine } from "./backfill-general-business.js"
import { backfillTaxNameTranslations } from "../api/modules/platform-organization/tax-name-translations-backfill.service.js"

/**
 * Tax `name_translations` backfill entry point (#2075).
 *
 * A thin, guarded adapter over
 * `tax-name-translations-backfill.service.ts`, modelled on
 * `backfill-organization-types.ts`. The service logic, the per-organisation
 * transactions, the audit writes and the report live there.
 *
 * There is deliberately no route, cron, seed or deploy call, for the same
 * reason the other backfills have none: this must never run as a side effect
 * of a deploy, and a real-environment run needs the owner's explicit go for
 * that named run.
 *
 *   pnpm --filter @avuny/platform-server backfill:tax-name-translations
 *     Dry run (the default): computes the report, writes nothing.
 *   ... backfill:tax-name-translations --apply --confirm-eligible <n> --admin-email <email>
 *     The run itself. <n> is the eligible tax row count across tax_classes, tax_groups and tax_codes and must equal the
 *     count this invocation computes, which is what forces the operator to
 *     have seen a dry run of the same command.
 *
 * `--organization <uuid>` (repeatable) limits the run to those organisations.
 * `--json` prints exactly the object the service returns, one JSON document,
 * nothing else on stdout. The connection string, host and any secret are
 * never printed: the identity line names the database name only (#1926), and
 * goes to stderr under `--json`.
 *
 * Exit codes: 0 success (including nothing to do); 2 refused by the CLI's own
 * guard; 3 the service returned an error (code and message printed, nothing
 * written by that call).
 */

export interface TaxBackfillCliOptions {
  apply: boolean
  json: boolean
  confirmEligible: number | null
  adminEmail: string | null
  organizationIds: string[]
}

export interface TaxBackfillCliDeps {
  databaseUrl: string
  findAdmin: (email: string) => Promise<PlatformAdmin | null>
  backfill: (
    admin: PlatformAdmin,
    input: { dryRun: boolean; organizationIds?: string[] }
  ) => Promise<Result<TaxNameTranslationsBackfillReport, never>>
  log: (line: string) => void
  errorLog: (line: string) => void
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The service signature requires an admin even for a dry run, though it only
 * reads `admin.id` on the write path. A no-flags dry run names no admin by
 * design, so it passes this sentinel: if a dry run ever reached a write, the
 * audit foreign key would fail closed on the zero UUID rather than attribute
 * a write to nobody. `--apply` always resolves a real active admin first.
 */
const DRY_RUN_ADMIN = {
  id: "00000000-0000-0000-0000-000000000000",
  email: "",
  name: "dry run (no admin named)",
  status: "disabled",
} as unknown as PlatformAdmin

type ParseResult =
  | { ok: true; options: TaxBackfillCliOptions }
  | { ok: false; message: string }

export function parseTaxBackfillArgs(argv: string[]): ParseResult {
  const options: TaxBackfillCliOptions = {
    apply: false,
    json: false,
    confirmEligible: null,
    adminEmail: null,
    organizationIds: [],
  }
  const seen = new Set<string>()
  const valueFlags = new Set([
    "--confirm-eligible",
    "--admin-email",
    "--organization",
  ])
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]!
    if (flag === "--apply" || flag === "--json") {
      if (seen.has(flag))
        return { ok: false, message: `Duplicate flag: ${flag}` }
      seen.add(flag)
      if (flag === "--apply") options.apply = true
      if (flag === "--json") options.json = true
      continue
    }
    if (!valueFlags.has(flag)) {
      return { ok: false, message: `Unknown flag: ${flag}` }
    }
    const value = argv[i + 1]
    if (value === undefined || value.startsWith("--")) {
      return { ok: false, message: `Missing value for ${flag}` }
    }
    i += 1
    if (flag !== "--organization") {
      if (seen.has(flag))
        return { ok: false, message: `Duplicate flag: ${flag}` }
      seen.add(flag)
    }
    if (flag === "--confirm-eligible") {
      if (!/^\d+$/.test(value)) {
        return {
          ok: false,
          message: `--confirm-eligible must be a non-negative whole number, got: ${value}`,
        }
      }
      options.confirmEligible = Number(value)
    } else if (flag === "--admin-email") {
      options.adminEmail = value.trim().toLowerCase()
      if (!options.adminEmail) {
        return { ok: false, message: "--admin-email must not be empty" }
      }
    } else {
      if (!UUID.test(value)) {
        return {
          ok: false,
          message: `--organization must be a UUID, got: ${value}`,
        }
      }
      options.organizationIds.push(value)
    }
  }
  return { ok: true, options }
}

/** Missing-guard refusals; null means the guards pass. */
function guardRefusal(options: TaxBackfillCliOptions): string | null {
  if (!options.apply && options.confirmEligible !== null) {
    return "--confirm-eligible only applies with --apply; a dry run needs no confirmation"
  }
  if (options.apply && options.confirmEligible === null) {
    return "--apply requires --confirm-eligible <n> from a dry run of this same command"
  }
  if (options.apply && !options.adminEmail) {
    return "--apply requires --admin-email <email> (an active platform admin)"
  }
  return null
}

function printReport(
  report: TaxNameTranslationsBackfillReport,
  options: TaxBackfillCliOptions,
  log: (line: string) => void
) {
  if (options.json) {
    log(JSON.stringify(report))
    return
  }
  log(`mode: ${report.dryRun ? "dry run (nothing written)" : "apply"}`)
  log("operation: backfill tax class/group/code name_translations from name_ar")
  log(`considered: ${report.considered}`)
  log(`eligible tax rows: ${report.eligibleCount}`)
  log(`filled: ${report.filledCount}`)
  const tables = [
    ["tax classes", "tax class", report.taxClasses],
    ["tax groups", "tax group", report.taxGroups],
    ["tax codes", "tax code", report.taxCodes],
  ] as const
  for (const [plural, singular, table] of tables) {
    log(
      `${plural}: considered ${table.considered}, eligible ${table.eligibleIds.length}, ` +
        `filled ${table.filledIds.length}, ` +
        `skipped already-ar ${table.skippedAlreadyHasArabic}, ` +
        `skipped populated ${table.skippedTranslationsPopulated}, ` +
        `skipped no-arabic-name ${table.skippedNoArabicName}`
    )
    for (const id of table.filledIds) log(`filled ${singular}: ${id}`)
  }
  log(`skipped (already has an ar translation): ${report.skippedAlreadyHasArabic}`)
  log(
    `skipped (name_translations populated without ar): ${report.skippedTranslationsPopulated}`
  )
  log(`skipped (no legacy Arabic name): ${report.skippedNoArabicName}`)
}

/**
 * The argument and guard layer, with the service behind injected deps so the
 * unit tests need no database. Returns the process exit code; never throws
 * for a guard refusal or a service error.
 */
export async function runTaxBackfillCli(
  argv: string[],
  deps: TaxBackfillCliDeps
): Promise<number> {
  const parsed = parseTaxBackfillArgs(argv)
  // Name the target database before anything runs, before the guards and the
  // first service call, and on a refusal too (#1926). Under `--json` it goes
  // to stderr: stdout stays the JSON document.
  const identity = databaseIdentityLine(deps.databaseUrl)
  const refusal = parsed.ok ? guardRefusal(parsed.options) : null
  if (parsed.ok && !parsed.options.json && !refusal) deps.log(identity)
  else deps.errorLog(identity)
  if (!parsed.ok) {
    deps.errorLog(`Refused: ${parsed.message}`)
    return 2
  }
  const options = parsed.options
  if (refusal) {
    deps.errorLog(`Refused: ${refusal}`)
    return 2
  }

  let admin = DRY_RUN_ADMIN
  if (options.adminEmail) {
    const found = await deps.findAdmin(options.adminEmail)
    if (!found) {
      deps.errorLog(
        `Refused: no platform admin with email ${options.adminEmail}`
      )
      return 2
    }
    if (found.status !== "active") {
      deps.errorLog(
        `Refused: platform admin ${options.adminEmail} is ${found.status}, not active`
      )
      return 2
    }
    admin = found
  }

  const organizationIds =
    options.organizationIds.length > 0 ? options.organizationIds : undefined

  if (!options.apply) {
    const result = await deps.backfill(admin, { dryRun: true, organizationIds })
    if (!result.success) {
      deps.errorLog(`Error: ${result.error}: ${result.msg}`)
      return 3
    }
    printReport(result.data, options, deps.log)
    return 0
  }

  // The count guard: compute this invocation's eligible set first, and only
  // reach `dryRun: false` when it is exactly the set the operator reviewed.
  const preview = await deps.backfill(admin, { dryRun: true, organizationIds })
  if (!preview.success) {
    deps.errorLog(`Error: ${preview.error}: ${preview.msg}`)
    return 3
  }
  const eligible = preview.data.eligibleCount
  if (eligible !== options.confirmEligible) {
    deps.errorLog(
      `Refused: --confirm-eligible ${options.confirmEligible} does not match the ${eligible} eligible tax rows this invocation computes; re-run the dry run and review the new report`
    )
    return 2
  }
  const result = await deps.backfill(admin, { dryRun: false, organizationIds })
  if (!result.success) {
    deps.errorLog(`Error: ${result.error}: ${result.msg}`)
    return 3
  }
  printReport(result.data, options, deps.log)
  return 0
}

async function main(): Promise<number> {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error("Refused: DATABASE_URL is not set")
    return 2
  }
  const db = createDbClient(url)
  // A CLI run has no request; the audit rows record a null IP, honestly.
  const ctx = { ipAddress: null, userAgent: null }
  return runTaxBackfillCli(process.argv.slice(2), {
    databaseUrl: url,
    findAdmin: async (email) => {
      const [admin] = await db
        .select()
        .from(platformAdmins)
        .where(eq(platformAdmins.email, email))
      return admin ?? null
    },
    backfill: (admin, input) =>
      backfillTaxNameTranslations(db, admin, input, ctx),
    log: (line) => console.log(line),
    errorLog: (line) => console.error(line),
  })
}

// Entry point only when invoked directly, so the unit tests can import the
// guard layer without running anything. Nothing under `src/index.ts` imports
// this file: the CLI stays out of the Worker bundle.
const invokedDirectly =
  process.argv[1] !== undefined &&
  /(^|[/\\])backfill-tax-name-translations\.(ts|js|mjs)$/.test(
    process.argv[1]
  )
if (invokedDirectly) {
  process.exitCode = await main()
}
