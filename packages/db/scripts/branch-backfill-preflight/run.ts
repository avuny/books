/**
 * B2 preflight report for the operational-branch backfill (#659). Read-only, by construction:
 * this script has no apply mode, so there is nothing here that can write.
 *
 * Usage (from packages/db):
 *   DATABASE_URL=... pnpm tsx scripts/branch-backfill-preflight/run.ts
 *   DATABASE_URL=... pnpm tsx scripts/branch-backfill-preflight/run.ts --org <orgId>
 *
 * Why no apply mode: the schema half of B2 waits on the operational-branches table (B0 #657),
 * and the backfill itself is a migration. This report is the part that does not wait, because
 * knowing which warehouses already carry posted history is what decides whether the backfill is
 * a one-line UPDATE or an owner review.
 */
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import postgres from "postgres"

const dir = dirname(fileURLToPath(import.meta.url))
const url = process.env.DATABASE_URL
if (!url) throw new Error("DATABASE_URL is required (never printed)")

const orgIndex = process.argv.indexOf("--org")
const orgId = orgIndex > -1 ? process.argv[orgIndex + 1] : undefined

const report = readFileSync(join(dir, "report.sql"), "utf8")
const scoped = orgId
  ? report.replace("ORDER BY org_id", "WHERE org_id = $1::uuid\nORDER BY org_id")
  : report

const sql = postgres(url, { max: 1, onnotice: () => {} })
try {
  // One transaction, and it is rolled back: the guarantee that this cannot write is the
  // rollback, not the absence of an UPDATE in the text above.
  await sql.begin(async (tx) => {
    await tx.unsafe("SET TRANSACTION READ ONLY")
    const rows = orgId ? await tx.unsafe(scoped, [orgId]) : await tx.unsafe(scoped)
    console.table(rows)
    const blocked = rows.filter((r) => String(r.preflight).startsWith("blocked")).length
    console.log(
      `${rows.length} warehouse(s) read, ${blocked} blocked by posted history, ` +
        `${rows.length - blocked} assignable or branch-neutral`
    )
  })
} finally {
  await sql.end()
}
