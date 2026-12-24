import "dotenv/config"
import { createDbClient, eq, platformAdmins, type PlatformAdmin } from "@avuny/db"
import type { BaTypeFillReport } from "@avuny/contracts/platform-admin"
import type { Result } from "@avuny/utils"
import { databaseIdentityLine } from "./backfill-general-business.js"
import { fillOrganizationTypes } from "../api/modules/platform-business-application/organization-type-fill.service.js"

/**
 * Organization type fill entry point (#2022).
 *
 * A thin, guarded adapter over `organization-type-fill.service.ts`. The service logic, the
 * per-organisation transactions, the audit writes and the report are unchanged here.
 *
 * There is deliberately no route, cron, seed or deploy call, for the same reason the assignment
 * backfill has none: this must never run as a side effect of a deploy, and a production run needs
 * the owner's explicit go for that named run (BA-OPEN-4).
 *
 *   pnpm --filter @avuny/platform-server backfill:organization-types
 *     Dry run (the default): computes the report, writes nothing.
 *   ... backfill:organization-types --apply --confirm-eligible <n> --admin-email <email>
 *     The run itself. <n> must equal the eligible count this invocation computes, which is what
 *     forces the operator to have seen a dry run of the same command.
 *
 * `--organization <uuid>` (repeatable) limits the run to those organisations. `--json` prints
 * exactly the object the service returns, one JSON document, nothing else on stdout. The
 * connection string, host and any secret are never printed: the identity line names the database
 * name only (#1926), and goes to stderr under `--json`.
 *
 * Exit codes: 0 success (including nothing to do); 2 refused by the CLI's own guard; 3 the service
 * returned an error (code and message printed, nothing written by that call).
 */

export interface TypeFillCliOptions {
  apply: boolean
  json: boolean
  confirmEligible: number | null
  adminEmail: string | null
  organizationIds: string[]
}

export interface TypeFillCliDeps {
  databaseUrl: string
  findAdmin: (email: string) => Promise<PlatformAdmin | null>
  fill: (
    admin: PlatformAdmin,
    input: { dryRun: boolean; organizationIds?: string[] }
  ) => Promise<Result<BaTypeFillReport>>
  log: (line: string) => void
  errorLog: (line: string) => void
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The service signature requires an admin even for a dry run, though it only reads `admin.id` on
 * the write path. A no-flags dry run names no admin by design, so it passes this sentinel: if a dry
 * run ever reached a write, the audit foreign key would fail closed on the zero UUID rather than
 * attribute a write to nobody. `--apply` always resolves a real active admin first.
 */
const DRY_RUN_ADMIN = {
  id: "00000000-0000-0000-0000-000000000000",
  email: "",
  name: "dry run (no admin named)",
  status: "disabled",
} as unknown as PlatformAdmin

type ParseResult =
  | { ok: true; options: TypeFillCliOptions }
  | { ok: false; message: string }

export function parseTypeFillArgs(argv: string[]): ParseResult {
  const options: TypeFillCliOptions = {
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
      if (seen.has(flag)) return { ok: false, message: `Duplicate flag: ${flag}` }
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
      if (seen.has(flag)) return { ok: false, message: `Duplicate flag: ${flag}` }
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
function guardRefusal(options: TypeFillCliOptions): string | null {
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
  report: BaTypeFillReport,
  options: TypeFillCliOptions,
  log: (line: string) => void
) {
  if (options.json) {
    log(JSON.stringify(report))
    return
  }
  log(`mode: ${report.dryRun ? "dry run (nothing written)" : "apply"}`)
  log("operation: fill organization types")
  log(`eligible organisations: ${report.eligibleOrganizationIds.length}`)
  log(`filled: ${report.filled}`)
  log(`skipped (no active assignment): ${report.skippedNoAssignment}`)
  log(
    `skipped (assigned application is unclassified): ${report.skippedApplicationUntyped}`
  )
  log(
    `skipped (assignments carry more than one type): ${report.skippedAmbiguous}`
  )
}

/**
 * The argument and guard layer, with the service behind injected deps so the unit tests need no
 * database. Returns the process exit code; never throws for a guard refusal or a service error.
 */
export async function runTypeFillCli(
  argv: string[],
  deps: TypeFillCliDeps
): Promise<number> {
  const parsed = parseTypeFillArgs(argv)
  // Name the target database before anything runs, before the guards and the first service call,
  // and on a refusal too (#1926). Under `--json` it goes to stderr: stdout stays the JSON document.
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
      deps.errorLog(`Refused: no platform admin with email ${options.adminEmail}`)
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
    const result = await deps.fill(admin, { dryRun: true, organizationIds })
    if (!result.success) {
      deps.errorLog(`Error: ${result.error}: ${result.msg}`)
      return 3
    }
    printReport(result.data, options, deps.log)
    return 0
  }

  // The count guard: compute this invocation's eligible set first, and only reach `dryRun: false`
  // when it is exactly the set the operator reviewed.
  const preview = await deps.fill(admin, { dryRun: true, organizationIds })
  if (!preview.success) {
    deps.errorLog(`Error: ${preview.error}: ${preview.msg}`)
    return 3
  }
  const eligible = preview.data.eligibleOrganizationIds.length
  if (eligible !== options.confirmEligible) {
    deps.errorLog(
      `Refused: --confirm-eligible ${options.confirmEligible} does not match the ${eligible} eligible organisations this invocation computes; re-run the dry run and review the new report`
    )
    return 2
  }
  const result = await deps.fill(admin, { dryRun: false, organizationIds })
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
  return runTypeFillCli(process.argv.slice(2), {
    databaseUrl: url,
    findAdmin: async (email) => {
      const [admin] = await db
        .select()
        .from(platformAdmins)
        .where(eq(platformAdmins.email, email))
      return admin ?? null
    },
    fill: (admin, input) => fillOrganizationTypes(db, admin, input, ctx),
    log: (line) => console.log(line),
    errorLog: (line) => console.error(line),
  })
}

// Entry point only when invoked directly, so the unit tests can import the guard layer without
// running anything. Nothing under `src/index.ts` imports this file: the CLI stays out of the
// Worker bundle.
const invokedDirectly =
  process.argv[1] !== undefined &&
  /(^|[/\\])backfill-organization-types\.(ts|js|mjs)$/.test(process.argv[1])
if (invokedDirectly) {
  process.exitCode = await main()
}
