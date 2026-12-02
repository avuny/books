import { describe, expect, it } from "vitest"
import { getTableConfig } from "drizzle-orm/pg-core"
import { syncAppliedMutations } from "@avuny/db"

/**
 * The idempotency ledger's primary key must be (org_id,
 * idempotency_key): keys are client-supplied, so two orgs may
 * legitimately use the same key. With idempotency_key alone as the
 * PK, org B's first mutation with a key org A already used would
 * collide (ON CONFLICT DO NOTHING) and be served org A's stored
 * result — or fail outright. This test reads the Drizzle schema
 * definition, so it fails on the old single-column PK and passes
 * only when the composite PK is in place; the migration
 * 0069_sync_applied_mutations_pk.sql carries the same change to
 * the database.
 */
describe("sync_applied_mutations primary key", () => {
  it("is (org_id, idempotency_key), in that order", () => {
    const config = getTableConfig(syncAppliedMutations)
    const pkColumns = config.primaryKeys.flatMap((pk) =>
      pk.columns.map((c) => c.name)
    )
    expect(pkColumns).toEqual(["org_id", "idempotency_key"])
  })
})
