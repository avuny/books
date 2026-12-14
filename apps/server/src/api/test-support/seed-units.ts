import { loadTestEnv } from "./env.js"

// Test-only script: bulk-seed units for one e2e organization directly in the
// CI test database, so the large-export browser journey does not spend minutes
// on one POST per row.
//
//   pnpm --filter @avuny/books-server exec tsx src/api/test-support/seed-units.ts <orgId> <count> <prefix>
//
// Called by the Playwright helper `apps/web/e2e/support/seed-units.ts` (same
// pattern as enable-hr-modules.ts, Bot-001 decision, #479 comment 7379895270):
// no new HTTP endpoint, nothing in production code.
//
// Safety: loadTestEnv() refuses to run unless TEST_DATABASE_URL points at a
// local test database (localhost / db.localtest.me, database name containing
// test/e2e).
loadTestEnv()

const { db } = await import("../db.js")
const { units } = await import("@avuny/db")

const [orgId, countRaw, prefix] = process.argv.slice(2)
const count = Number(countRaw)
if (!orgId || !/^[0-9a-f-]{36}$/i.test(orgId) || !Number.isInteger(count) || count < 1 || !prefix) {
  console.error("usage: seed-units.ts <orgId> <count> <prefix>")
  process.exit(2)
}

const rows = Array.from({ length: count }, (_, i) => ({
  orgId,
  name: `${prefix} ${i + 1}`,
  symbol: `${prefix}${i + 1}`,
  type: "count" as const,
}))
for (let i = 0; i < rows.length; i += 1000) {
  await db.insert(units).values(rows.slice(i, i + 1000))
}
console.log(`seeded ${count} units for org ${orgId}`)
