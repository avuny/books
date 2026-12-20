import "dotenv/config"
import { createDbClient, eq, platformAdmins, type PlatformAdmin } from "@avuny/db"
import type {
  BaBackfillReport,
  BaBackfillRollbackReport,
} from "@avuny/contracts/platform-admin"
import type { Result } from "@avuny/utils"
import {
  backfillGeneralBusiness,
  rollbackGeneralBusinessBackfill,
} from "../api/modules/platform-business-application/organization-backfill.service.js"

/**
 * General Business backfill entry point (#1867, #734 criterion 6, BA-OPEN-4).
 *
 * A thin, guarded adapter over `organization-backfill.service.ts`; the service
 * logic, per-organisation transactions, audit writes, error codes and return
 * types are unchanged. There is deliberately no route, cron, seed or deploy
 * call: the backfill must never run as a side effect of a deploy, and a
 * production run (dry run first, then apply) needs the owner's explicit go
 * for that named run.
 *
 *   pnpm --filter @avuny/platform-server backfill:general-business
 *     Dry run (the default): computes the report, writes nothing.
 *   ... backfill:general-business --apply --confirm-eligible <n> --admin-email <email>
 *     The run itself. <n> must equal the eligible count this invocation
 *     computes, which is what forces the operator to have seen a dry run.
 *   ... backfill:general-business --rollback
 *     Rollback dry run: reports what would be removed, removes nothing.
 *   ... backfill:general-business --rollback --apply --confirm-removable <n> --admin-email <email>
 *     The rollback, with the same count guard.
 *
 * `--organization <uuid>` (repeatable) limits the run to those organisations.
 * `--application-key <key>` defaults to `general-business` (backfill only;
 * the rollback removes backfill rows regardless of key, so combining it with
 * `--rollback` is refused rather than silently ignored). `--json` prints
 * exactly the object the service returns, one JSON document, nothing else on
 * stdout. The connection string, host and any secret are never printed.
 *
 * Before anything runs, in dry run, apply and rollback alike, the CLI prints
 * one non-secret identity line naming the target database (`database: avuny`,
 * the database name only, parsed from `DATABASE_URL` — no host, user,
 * password or port), so an operator can catch a `DATABASE_URL` pointed at
 * the wrong database at a glance (#1926). If no database name can be parsed
 * the line says so explicitly rather than printing nothing. Under `--json`
 * the line goes to stderr, keeping stdout to the single JSON document.
 *
 * Exit codes: 0 success (including nothing to do); 2 refused by the CLI's own
 * guard (missing or mismatched confirmation, missing admin, admin not found
 * or not active, contradictory or unknown flags); 3 the service returned an
 * error (code and message printed, nothing written by that call).
 *
 * Needs only DATABASE_URL: the audit writer the service reaches imports only
 * `@avuny/db`.
 */

export interface BackfillCliOptions {
  apply: boolean
  rollback: boolean
  json: boolean
  confirmEligible: number | null
  confirmRemovable: number | null
  adminEmail: string | null
  organizationIds: string[]
  applicationKey: string | null
}

export interface BackfillCliDeps {
  /**
   * The connection string the run will use. Only the database name parsed
   * from it is ever printed (#1926); the string itself, its host and its
   * credentials never reach any output.
   */
  databaseUrl: string
  /** Resolve a platform admin by normalised email, or null. */
  findAdmin: (email: string) => Promise<PlatformAdmin | null>
  backfill: (
    admin: PlatformAdmin,
    input: {
      dryRun: boolean
      applicationKey?: string
      organizationIds?: string[]
    }
  ) => Promise<Result<BaBackfillReport>>
  rollback: (
    admin: PlatformAdmin,
    input: { dryRun: boolean; organizationIds?: string[] }
  ) => Promise<Result<BaBackfillRollbackReport>>
  log: (line: string) => void
  errorLog: (line: string) => void
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The one identity line printed before anything runs (#1926): the database
 * name only, parsed from the connection string, so an operator can catch a
 * `DATABASE_URL` pointed at the wrong database before a bulk write. The
 * host, user, password and port are never included. A name that cannot be
 * read is stated explicitly — silence would look like the line was never
 * meant to be there, and the warning is the point.
 */
export function databaseIdentityLine(databaseUrl: string): string {
  let name = ""
  try {
    name = decodeURIComponent(new URL(databaseUrl).pathname)
      .replace(/^\//, "")
      .trim()
  } catch {
    name = ""
  }
  if (!name) {
    return "database: could not read a database name from DATABASE_URL"
  }
  // A percent-encoded control character must not forge extra output lines.
  return `database: ${name.replace(/[\u0000-\u001f\u007f]/g, "?")}`
}

/**
 * The service signature requires an admin even for a dry run, though it only
 * reads `admin.id` on the write path. A no-flags dry run names no admin by
 * design, so it passes this sentinel: if a dry run ever reached a write, the
 * `assigned_by` / audit foreign keys would fail closed on the zero UUID
 * rather than attribute a write to nobody. `--apply` always resolves a real
 * active admin first, so the sentinel can never reach `dryRun: false`.
 */
const DRY_RUN_ADMIN = {
  id: "00000000-0000-0000-0000-000000000000",
  email: "",
  name: "dry run (no admin named)",
  status: "disabled",
} as unknown as PlatformAdmin

type ParseResult =
  | { ok: true; options: BackfillCliOptions }
  | { ok: false; message: string }

export function parseBackfillArgs(argv: string[]): ParseResult {
  const options: BackfillCliOptions = {
    apply: false,
    rollback: false,
    json: false,
    confirmEligible: null,
    confirmRemovable: null,
    adminEmail: null,
    organizationIds: [],
    applicationKey: null,
  }
  const seen = new Set<string>()
  const valueFlags = new Set([
    "--confirm-eligible",
    "--confirm-removable",
    "--admin-email",
    "--organization",
    "--application-key",
  ])
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]!
    if (flag === "--apply" || flag === "--rollback" || flag === "--json") {
      if (seen.has(flag)) return { ok: false, message: `Duplicate flag: ${flag}` }
      seen.add(flag)
      if (flag === "--apply") options.apply = true
      if (flag === "--rollback") options.rollback = true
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
    if (flag === "--confirm-eligible" || flag === "--confirm-removable") {
      if (!/^\d+$/.test(value)) {
        return {
          ok: false,
          message: `${flag} must be a non-negative whole number, got: ${value}`,
        }
      }
      const count = Number(value)
      if (flag === "--confirm-eligible") options.confirmEligible = count
      else options.confirmRemovable = count
    } else if (flag === "--admin-email") {
      options.adminEmail = value.trim().toLowerCase()
      if (!options.adminEmail) {
        return { ok: false, message: "--admin-email must not be empty" }
      }
    } else if (flag === "--organization") {
      if (!UUID.test(value)) {
        return {
          ok: false,
          message: `--organization must be a UUID, got: ${value}`,
        }
      }
      options.organizationIds.push(value)
    } else if (flag === "--application-key") {
      options.applicationKey = value
      if (!value) {
        return { ok: false, message: "--application-key must not be empty" }
      }
    }
  }
  return { ok: true, options }
}

/** Contradictory-flag and missing-guard refusals; null means the guards pass. */
function guardRefusal(options: BackfillCliOptions): string | null {
  if (options.rollback && options.confirmEligible !== null) {
    return "--confirm-eligible does not apply to --rollback; use --confirm-removable"
  }
  if (!options.rollback && options.confirmRemovable !== null) {
    return "--confirm-removable only applies with --rollback; use --confirm-eligible"
  }
  if (options.rollback && options.applicationKey !== null) {
    return "--application-key does not apply to --rollback (it removes backfill rows regardless of key)"
  }
  const confirm = options.rollback
    ? options.confirmRemovable
    : options.confirmEligible
  const confirmFlag = options.rollback
    ? "--confirm-removable"
    : "--confirm-eligible"
  if (!options.apply && confirm !== null) {
    return `${confirmFlag} only applies with --apply; a dry run needs no confirmation`
  }
  if (options.apply && confirm === null) {
    return `--apply requires ${confirmFlag} <n> from a dry run of this same command`
  }
  if (options.apply && !options.adminEmail) {
    return "--apply requires --admin-email <email> (an active platform admin)"
  }
  return null
}

function printBackfillReport(
  report: BaBackfillReport,
  options: BackfillCliOptions,
  log: (line: string) => void
) {
  if (options.json) {
    log(JSON.stringify(report))
    return
  }
  log(`mode: ${report.dryRun ? "dry run (nothing written)" : "apply"}`)
  log("operation: backfill")
  log(`application: ${report.applicationKey}`)
  log(`version: ${report.versionNumber ?? "none"} (${report.versionId})`)
  log(`eligible organisations: ${report.eligibleOrganizationIds.length}`)
  log(`assigned: ${report.assigned}`)
  log(
    `skipped (already have an assignment): ${report.skippedWithAssignments}`
  )
}

function printRollbackReport(
  report: BaBackfillRollbackReport,
  options: BackfillCliOptions,
  log: (line: string) => void
) {
  if (options.json) {
    log(JSON.stringify(report))
    return
  }
  log(`mode: ${report.dryRun ? "dry run (nothing written)" : "apply"}`)
  log("operation: rollback")
  log(`removable organisations: ${report.removableOrganizationIds.length}`)
  log(`removed: ${report.removed}`)
  log(`kept (modified since the backfill): ${report.keptModified}`)
}

/**
 * The argument and guard layer, with the service behind injected deps so the
 * unit tests need no database. Returns the process exit code; never throws
 * for a guard refusal or a service error.
 */
export async function runBackfillCli(
  argv: string[],
  deps: BackfillCliDeps
): Promise<number> {
  const parsed = parseBackfillArgs(argv)
  // Name the target database before anything runs — before the guards, the
  // admin lookup and the first service call, and on a refusal too, so the
  // operator always sees which database this invocation was pointed at.
  // Under `--json` it goes to stderr: stdout stays the single JSON document.
  const identity = databaseIdentityLine(deps.databaseUrl)
  const refusal = parsed.ok ? guardRefusal(parsed.options) : null
  // A refused run reports on stderr, so the identity line leads there too;
  // a run that proceeds keeps it at the head of the stdout report.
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

  if (!options.rollback) {
    const input = {
      applicationKey: options.applicationKey ?? undefined,
      organizationIds,
    }
    if (!options.apply) {
      const result = await deps.backfill(admin, { ...input, dryRun: true })
      if (!result.success) {
        deps.errorLog(`Error: ${result.error}: ${result.msg}`)
        return 3
      }
      printBackfillReport(result.data, options, deps.log)
      return 0
    }
    // The count guard: compute this invocation's eligible set first, and only
    // reach `dryRun: false` when it is exactly the set the operator reviewed.
    const preview = await deps.backfill(admin, { ...input, dryRun: true })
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
    const result = await deps.backfill(admin, { ...input, dryRun: false })
    if (!result.success) {
      deps.errorLog(`Error: ${result.error}: ${result.msg}`)
      return 3
    }
    printBackfillReport(result.data, options, deps.log)
    return 0
  }

  if (!options.apply) {
    const result = await deps.rollback(admin, {
      dryRun: true,
      organizationIds,
    })
    if (!result.success) {
      deps.errorLog(`Error: ${result.error}: ${result.msg}`)
      return 3
    }
    printRollbackReport(result.data, options, deps.log)
    return 0
  }
  const preview = await deps.rollback(admin, {
    dryRun: true,
    organizationIds,
  })
  if (!preview.success) {
    deps.errorLog(`Error: ${preview.error}: ${preview.msg}`)
    return 3
  }
  const removable = preview.data.removableOrganizationIds.length
  if (removable !== options.confirmRemovable) {
    deps.errorLog(
      `Refused: --confirm-removable ${options.confirmRemovable} does not match the ${removable} removable organisations this invocation computes; re-run the rollback dry run and review the new report`
    )
    return 2
  }
  const result = await deps.rollback(admin, {
    dryRun: false,
    organizationIds,
  })
  if (!result.success) {
    deps.errorLog(`Error: ${result.error}: ${result.msg}`)
    return 3
  }
  printRollbackReport(result.data, options, deps.log)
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
  return runBackfillCli(process.argv.slice(2), {
    databaseUrl: url,
    findAdmin: async (email) => {
      const [admin] = await db
        .select()
        .from(platformAdmins)
        .where(eq(platformAdmins.email, email))
      return admin ?? null
    },
    backfill: (admin, input) => backfillGeneralBusiness(db, admin, input, ctx),
    rollback: (admin, input) =>
      rollbackGeneralBusinessBackfill(db, admin, input, ctx),
    log: (line) => console.log(line),
    errorLog: (line) => console.error(line),
  })
}

// Entry point only when invoked directly (`tsx src/cli/backfill-general-business.ts`),
// so the unit tests can import the guard layer without running anything. Nothing
// under `src/index.ts` imports this file: the CLI stays out of the Worker bundle.
const invokedDirectly =
  process.argv[1] !== undefined &&
  /(^|[/\\])backfill-general-business\.(ts|js|mjs)$/.test(process.argv[1])
if (invokedDirectly) {
  process.exitCode = await main()
}
